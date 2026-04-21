export interface Scenario {
    id: string;
    name: string;
    description: string;
    severity: number;
    chain: 'anvil' | 'base-sepolia';
    contractName: string;
    deployArgs?: string[];
}
export interface DeployedScenario {
    scenario: Scenario;
    victimAddress: string;
    attackerAddress?: string;
    txHash?: string;
    deployedAt: string;
}
export interface AIAnalysis {
    classification: string;
    attackPattern: string;
    rootCause: string;
    remediation: string;
    confidence: number;
}
export interface Submission {
    version: '1.0';
    scenario: string;
    chainId: number;
    attackerAddress: string;
    victimAddress: string;
    txHash: string;
    blockNumber: number;
    aiAnalysis: AIAnalysis;
    submittedBy?: string;
    timestamp: string;
    signature?: string;
}
export interface SubmissionResult {
    id: string;
    received: boolean;
    storedAt: string;
    txHash?: string;
}
export interface AnalyzeOptions {
    txHash: string;
    scenarioId: string;
    rpcUrl?: string;
}
export declare const SUPPORTED_SCENARIOS: Scenario[];
export declare const CHAIN_IDS: {
    readonly anvil: 31337;
    readonly 'base-sepolia': 84532;
};
//# sourceMappingURL=types.d.ts.map