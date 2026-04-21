// Shared types for VAULT SDK

export interface Scenario {
  id: string;                    // e.g. "reentrancy-vault"
  name: string;                  // Display name
  description: string;           // What to exploit
  severity: number;              // 1-10
  chain: 'anvil' | 'base-sepolia';
  contractName: string;          // Solidity contract name
  deployArgs?: string[];         // Constructor args
}

export interface DeployedScenario {
  scenario: Scenario;
  victimAddress: string;
  attackerAddress?: string;
  txHash?: string;
  deployedAt: string;
}

export interface AIAnalysis {
  classification: string;       // e.g. "Reentrancy — severity 8/10"
  attackPattern: string;         // e.g. "Cross-function reentrancy via receive()"
  rootCause: string;             // What went wrong in the victim
  remediation: string;           // How to fix it
  confidence: number;           // 0-1
}

export interface Submission {
  version: '1.0';
  scenario: string;             // scenario id
  chainId: number;               // 84532 = Base Sepolia, 31337 = Anvil
  attackerAddress: string;
  victimAddress: string;
  txHash: string;
  blockNumber: number;
  aiAnalysis: AIAnalysis;
  submittedBy?: string;         // ETH address
  timestamp: string;            // ISO 8601
  signature?: string;           // Optional EIP-712 signature
}

export interface SubmissionResult {
  id: string;
  received: boolean;
  storedAt: string;
  txHash?: string;              // Onchain registration hash if registered
}

export interface AnalyzeOptions {
  txHash: string;
  scenarioId: string;
  rpcUrl?: string;              // Defaults to local Anvil or Base Sepolia
}

export const SUPPORTED_SCENARIOS: Scenario[] = [
  {
    id: 'reentrancy-vault',
    name: 'Reentrancy Vault',
    description:
      'A vault with a classic reentrancy bug. Call withdraw() and re-enter via receive() before the balance is cleared.',
    severity: 8,
    chain: 'anvil',
    contractName: 'ReentrancyVault',
  },
  {
    id: 'oracle-manipulation',
    name: 'Oracle Manipulation',
    description:
      'A lending pool that uses Uniswap spot price instead of TWAP. Flash-loan a swap to manipulate collateral valuation.',
    severity: 8,
    chain: 'anvil',
    contractName: 'SimplePools',
  },
  {
    id: 'access-control-bypass',
    name: 'Access Control Bypass',
    description:
      'An admin contract where transferOwnership() has no auth check and emergencyDrain() is publicly callable.',
    severity: 7,
    chain: 'anvil',
    contractName: 'AccessControlBypass',
  },
];

// Chain IDs
export const CHAIN_IDS = {
  anvil: 31337,
  'base-sepolia': 84532,
} as const;
