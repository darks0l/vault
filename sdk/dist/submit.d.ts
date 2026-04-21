/**
 * submit.ts — Package and submit research findings
 *
 * Submits a findings JSON to:
 * 1. The VAULT API server (for review)
 * 2. Optionally registers the hash onchain via SubmissionRegistry
 */
import { Submission, SubmissionResult, AIAnalysis } from './types.js';
export declare function submitToApi(submission: Submission): Promise<SubmissionResult>;
export declare function registerOnchain(submission: Submission, privateKey: string, rpcUrl: string): Promise<string>;
export declare function buildSubmission(params: {
    scenario: string;
    chainId: number;
    attackerAddress: string;
    victimAddress: string;
    txHash: string;
    blockNumber: number;
    aiAnalysis: AIAnalysis;
    submittedBy?: string;
}): Submission;
export declare function submit(params: {
    scenario: string;
    chainId: number;
    attackerAddress: string;
    victimAddress: string;
    txHash: string;
    blockNumber: number;
    aiAnalysis: AIAnalysis;
    submittedBy?: string;
    privateKey?: string;
    rpcUrl?: string;
    skipApi?: boolean;
    skipOnchain?: boolean;
}): Promise<SubmissionResult & {
    txHash?: string;
}>;
//# sourceMappingURL=submit.d.ts.map