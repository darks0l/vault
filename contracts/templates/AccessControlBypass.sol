// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title AccessControlBypass — INTENTIONALLY VULNERABLE
/// @notice Admin-only contract with broken ownership check.
///         DO NOT USE IN PRODUCTION. FOR RESEARCH ONLY.
/// @dev Uses direct msg.sender comparison instead of OpenZeppelin AccessControl.
///      An attacker can front-run a pending ownership transfer to claim admin.
///      Also: no two-step ownership acceptance — setting owner directly bypasses safety.
contract AccessControlBypass {
    // ─────────────────────────────────────────────────────────────────────────
    // Errors
    // ─────────────────────────────────────────────────────────────────────────
    error Unauthorized();
    error AlreadyOwner();
    error ZeroAddress();

    // ─────────────────────────────────────────────────────────────────────────
    // State — VULNERABLE: direct owner check, no two-step
    // ─────────────────────────────────────────────────────────────────────────
    address public owner;
    address public pendingOwner;  // not used in the vulnerable version
    bool public initialized;

    // Privileged functions
    mapping(bytes4 => bool) public functionPermissions;

    // ─────────────────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────────────────
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event Paused(address by);
    event Unpaused(address by);
    event FunctionPermissionSet(bytes4 indexed selector, bool allowed);

    bool public paused;

    // ─────────────────────────────────────────────────────────────────────────
    // Constructor
    // ─────────────────────────────────────────────────────────────────────────
    constructor() {
        // VULNERABLE: msg.sender in constructor is the deployer (factory address),
        // not the intended owner. If deployed via a factory, the factory owner is owner.
        // For test scenarios, owner is set to tx.origin which may be the test contract.
        owner = msg.sender;
        initialized = true;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Modifiers
    // ─────────────────────────────────────────────────────────────────────────
    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Unauthorized();
        _;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Vulnerable Ownership Functions
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice VULNERABLE: Anyone can call transferOwnership to set themselves as owner.
    /// @dev There's no auth check — owner should be validated.
    ///      In a real attack: victim's tx is in mempool, attacker front-runs with same fn.
    function transferOwnership(address newOwner) external {
        if (newOwner == address(0)) revert ZeroAddress();
        // VULNERABLE: missing `onlyOwner` modifier!
        // Also: setting directly bypasses any two-step acceptance window
        address oldOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(oldOwner, newOwner);
    }

    /// @notice VULNERABLE: No two-step confirmation required.
    ///         If victim initiates ownership transfer to attacker's address,
    ///         attacker can front-run the confirmation tx.
    function acceptOwnership() external {
        // VULNERABLE: should verify msg.sender == pendingOwner
        // and pendingOwner should only be settable by current owner via proposeOwnership()
        if (msg.sender != pendingOwner) revert Unauthorized();
        owner = msg.sender;
        pendingOwner = address(0);
        emit OwnershipTransferred(owner, msg.sender);
    }

    /// @notice VULNERABLE: emergencyDrain callable by anyone.
    /// @dev This function should have onlyOwner but doesn't.
    function emergencyDrain(address to, uint256 amount) external {
        if (to == address(0)) revert ZeroAddress();
        // VULNERABLE: no auth check at all
        (bool ok, ) = to.call{value: amount}("");
        require(ok, "transfer failed");
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Normal Admin Functions
    // ─────────────────────────────────────────────────────────────────────────

    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    /// @notice Set permission for a function selector
    function setPermission(bytes4 selector, bool allowed) external onlyOwner {
        functionPermissions[selector] = allowed;
        emit FunctionPermissionSet(selector, allowed);
    }

    /// @notice Execute a whitelisted function
    function execute(bytes4 selector, address target, bytes calldata data)
        external
        whenNotPaused
        returns (bytes memory)
    {
        if (!functionPermissions[selector]) revert Unauthorized();
        (bool ok, bytes memory result) = target.call(data);
        require(ok, string(result));
        return result;
    }

    receive() external payable {}
}
