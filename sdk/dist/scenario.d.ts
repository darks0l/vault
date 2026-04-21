/**
 * scenario.ts — Deploy and run vulnerable contract scenarios
 *
 * Uses Foundry's Anvil (local chain) for zero-cost scenario deployment.
 * For Base Sepolia, requires a funded deployer private key.
 */
import { ethers } from 'ethers';
import { Scenario, DeployedScenario } from './types.js';
export declare function ensureCompiled(contractName: string, force?: boolean): Promise<{
    abi: ethers.Interface;
    bytecode: string;
}>;
export declare function deployScenario(scenarioId: string, options?: {
    rpcUrl?: string;
    privateKey?: string;
    chain?: 'anvil' | 'base-sepolia';
}): Promise<DeployedScenario>;
export declare function listScenarios(): Scenario[];
export declare function isAnvilRunning(rpcUrl?: string): Promise<boolean>;
export declare function startAnvil(): Promise<{
    pid: number;
}>;
//# sourceMappingURL=scenario.d.ts.map