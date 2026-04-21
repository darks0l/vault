// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title OracleManipulation — INTENTIONALLY VULNERABLE
/// @notice Vulnerable lending pool that reads price from Uniswap V2 TWAP without sanity checks.
///         DO NOT USE IN PRODUCTION. FOR RESEARCH ONLY.
/// @dev An attacker can flash-loan a large swap to manipulate the TWAP price within a single block,
///      then borrow against the inflated collateral value before the price self-corrects.
interface IUniswapV2Pair {
    function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast);
    function swap(uint256 amount0Out, uint256 amount1Out, address to, bytes calldata data) external;
}

/// @title SimplePools — INTENTIONALLY VULNERABLE
/// @notice A simplified lending pool using Uniswap V2 TWAP for collateral valuation.
///         VULNERABLE: no TWAP sanity check, no price deviation guard, no circuit breaker.
contract SimplePools {
    // ─────────────────────────────────────────────────────────────────────────
    // Errors
    // ─────────────────────────────────────────────────────────────────────────
    error InsufficientCollateral();
    error RepayFailed();
    error HealthFactorTooLow();
    error ZeroAmount();

    // ─────────────────────────────────────────────────────────────────────────
    // State
    // ─────────────────────────────────────────────────────────────────────────
    IUniswapV2Pair public immutable pair;
    address public immutable collateral;
    address public immutable debt;

    uint256 public constant COLLATERAL_FACTOR = 75e16; // 75% LTV
    uint256 public constant HEALTH_FACTOR_MIN = 1.1e18;

    mapping(address => uint256) public collateralDeposited;
    mapping(address => uint256) public debtOwed;

    // ─────────────────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────────────────
    event Deposited(address indexed user, uint256 amount);
    event Borrowed(address indexed user, uint256 amount, uint256 collateralUsed);
    event Repaid(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event Liquidated(address indexed liquidator, address indexed user, uint256 debtCovered);

    // ─────────────────────────────────────────────────────────────────────────
    // Constructor
    // ─────────────────────────────────────────────────────────────────────────
    constructor(address _pair, address _collateral, address _debt) {
        pair = IUniswapV2Pair(_pair);
        collateral = _collateral;
        debt = _debt;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Public Functions
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Returns the current spot price from the pair's cached reserves.
    ///         VULNERABLE: This is a single-swap price, not a TWAP over a meaningful window.
    ///         An attacker can manipulate reserves within one transaction using a flash loan.
    /// @return price Price of collateral token in debt token terms (scaled to 18 decimals)
    function getPrice() public view returns (uint256 price) {
        (uint112 reserve0, uint112 reserve1, ) = pair.getReserves();
        // Assumes collateral = token0, debt = token1
        // price = reserve1 / reserve0 (no time-weighted average — spot only)
        if (reserve0 == 0) return 0;
        price = (uint256(reserve1) * 1e18) / uint256(reserve0);
    }

    /// @notice Deposit collateral into the pool.
    function deposit(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        collateralDeposited[msg.sender] += amount;
        emit Deposited(msg.sender, amount);
    }

    /// @notice Borrow debt tokens against deposited collateral.
    ///         VULNERABLE: Uses spot price from getReserves() which can be manipulated
    ///         in the same transaction via flash loan + direct pair swap.
    function borrow(uint256 borrowAmount) external {
        if (borrowAmount == 0) return;

        uint256 collateralBal = collateralDeposited[msg.sender];
        if (collateralBal == 0) revert InsufficientCollateral();

        // VULNERABLE: getPrice() returns spot price from reserves — can be manipulated
        uint256 price = getPrice();
        uint256 collateralValue = (collateralBal * price) / 1e18;

        // max borrow = 75% of collateral value
        uint256 maxBorrow = (collateralValue * COLLATERAL_FACTOR) / 1e18;
        if (borrowAmount > maxBorrow) revert InsufficientCollateral();

        debtOwed[msg.sender] += borrowAmount;
        emit Borrowed(msg.sender, borrowAmount, collateralBal);
    }

    /// @notice Repay debt to reduce health factor risk.
    function repay(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        uint256 debtBal = debtOwed[msg.sender];
        if (amount > debtBal) amount = debtBal;
        debtOwed[msg.sender] -= amount;
        emit Repaid(msg.sender, amount);
    }

    /// @notice Withdraw collateral. Checks health factor only if user has debt.
    function withdraw(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        uint256 collateralBal = collateralDeposited[msg.sender];
        if (amount > collateralBal) revert InsufficientCollateral();

        uint256 newCollateral = collateralBal - amount;
        uint256 debtBal = debtOwed[msg.sender];

        // Health check if there's outstanding debt
        if (debtBal > 0) {
            uint256 price = getPrice(); // spot price — manipulable
            uint256 collateralValue = (newCollateral * price) / 1e18;
            uint256 maxBorrow = (collateralValue * COLLATERAL_FACTOR) / 1e18;
            if (debtBal > maxBorrow) revert HealthFactorTooLow();
        }

        collateralDeposited[msg.sender] = newCollateral;
        emit Withdrawn(msg.sender, amount);
    }

    /// @notice Current health factor. >1.1 = healthy, <1 = liquidatable.
    function healthFactor(address user) external view returns (uint256) {
        uint256 debt = debtOwed[user];
        if (debt == 0) return type(uint256).max;

        uint256 collateralBal = collateralDeposited[user];
        if (collateralBal == 0) return 0;

        uint256 price = getPrice();
        uint256 collateralValue = (collateralBal * price) / 1e18;
        return (collateralValue * COLLATERAL_FACTOR) / debt;
    }
}
