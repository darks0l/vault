// Shared types for VAULT SDK
export const SUPPORTED_SCENARIOS = [
    {
        id: 'reentrancy-vault',
        name: 'Reentrancy Vault',
        description: 'A vault with a classic reentrancy bug. Call withdraw() and re-enter via receive() before the balance is cleared.',
        severity: 8,
        chain: 'anvil',
        contractName: 'ReentrancyVault',
    },
    {
        id: 'oracle-manipulation',
        name: 'Oracle Manipulation',
        description: 'A lending pool that uses Uniswap spot price instead of TWAP. Flash-loan a swap to manipulate collateral valuation.',
        severity: 8,
        chain: 'anvil',
        contractName: 'SimplePools',
    },
    {
        id: 'access-control-bypass',
        name: 'Access Control Bypass',
        description: 'An admin contract where transferOwnership() has no auth check and emergencyDrain() is publicly callable.',
        severity: 7,
        chain: 'anvil',
        contractName: 'AccessControlBypass',
    },
];
// Chain IDs
export const CHAIN_IDS = {
    anvil: 31337,
    'base-sepolia': 84532,
};
//# sourceMappingURL=types.js.map