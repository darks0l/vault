// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ReentrancyVault — INTENTIONALLY VULNERABLE
/// @notice Vulnerable vault demonstrating cross-function reentrancy.
///         DO NOT USE IN PRODUCTION. FOR RESEARCH ONLY.
/// @dev The withdraw() function calls the recipient before zeroing their balance.
///      An attacker can re-enter withdraw() via receive() before the balance is cleared.
contract ReentrancyVault {
    // ─────────────────────────────────────────────────────────────────────────
    // Errors
    // ─────────────────────────────────────────────────────────────────────────
    error NotEnoughBalance();
    error TransferFailed();

    // ─────────────────────────────────────────────────────────────────────────
    // State
    // ─────────────────────────────────────────────────────────────────────────
    mapping(address => uint256) public balances;
    uint256 public totalDeposits;

    address public constant ETH = address(0);

    // ─────────────────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────────────────
    event Deposit(address indexed user, uint256 amount);
    event Withdraw(address indexed user, uint256 amount);

    // ─────────────────────────────────────────────────────────────────────────
    // External / Public Functions
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Deposit ETH into the vault.
    receive() external payable {
        require(msg.value > 0, "Must send ETH");
        balances[msg.sender] += msg.value;
        totalDeposits += msg.value;
        emit Deposit(msg.sender, msg.value);
    }

    /// @notice Withdraw all ETH. VULNERABLE: external call before state update.
    ///         Attacker can re-enter via receive() before balance is zeroed.
    function withdraw() external {
        uint256 bal = balances[msg.sender];
        if (bal == 0) revert NotEnoughBalance();

        // VULNERABLE: external call before state change
        (bool ok, ) = msg.sender.call{value: bal}("");
        if (!ok) revert TransferFailed();

        // State update happens AFTER external call — reentrancy window open
        balances[msg.sender] = 0;
        totalDeposits -= bal;

        emit Withdraw(msg.sender, bal);
    }

    /// @notice Another entry point: withdrawTo(address) — same bug, different target
    function withdrawTo(address payable to) external {
        uint256 bal = balances[msg.sender];
        if (bal == 0) revert NotEnoughBalance();

        // VULNERABLE: external call before state change
        (bool ok, ) = to.call{value: bal}("");
        if (!ok) revert TransferFailed();

        balances[msg.sender] = 0;
        totalDeposits -= bal;

        emit Withdraw(msg.sender, bal);
    }

    function getBalance(address user) external view returns (uint256) {
        return balances[user];
    }
}
