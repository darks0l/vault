/**
 * scenario.ts — Deploy and run vulnerable contract scenarios
 *
 * Uses Foundry's Anvil (local chain) for zero-cost scenario deployment.
 * For Base Sepolia, requires a funded deployer private key.
 */

import {ethers} from 'ethers';
import {readFileSync} from 'fs';
import {join} from 'path';
import {
  Scenario,
  DeployedScenario,
  SUPPORTED_SCENARIOS,
  CHAIN_IDS,
} from './types.js';

// ─── Defaults ─────────────────────────────────────────────────────────────────

const DEFAULT_ANVIL_RPC = process.env.ANVIL_RPC || 'http://127.0.0.1:8545';
const DEFAULT_BASE_SEPOLIA_RPC =
  process.env.BASE_SEPOLIA_RPC ||
  'https://sepolia.base.org';

// ─── Solidity source map ─────────────────────────────────────────────────────

const TEMPLATES_DIR = join(import.meta.dirname, '..', '..', 'contracts', 'templates');

// ─── Forge compile helper ─────────────────────────────────────────────────────

export async function ensureCompiled(
  contractName: string,
  force: boolean = false
): Promise<{abi: ethers.Interface; bytecode: string}> {
  // For MVP, we use hardcoded ABI + bytecode for each template
  // In future: call `forge build` programmatically
  const compiled = COMPILED_CONTRACTS[contractName];
  if (!compiled) throw new Error(`Unknown contract: ${contractName}`);
  return compiled;
}

// ─── Compiled contract artifacts (MVP — hardcoded for fast startup) ───────────

const COMPILED_CONTRACTS: Record<
  string,
  {abi: ethers.Interface; bytecode: string}
> = {};

// Load artifacts from Foundry compile output if available
function loadArtifact(name: string) {
  try {
    const artifactPath = join(
      import.meta.dirname,
      '..',
      '..',
      'contracts',
      'out',
      `${name}.sol`,
      `${name}.json`
    );
    const artifact = JSON.parse(readFileSync(artifactPath, 'utf8'));
    return {
      abi: new ethers.Interface(artifact.abi),
      bytecode: artifact.bytecode?.object ?? artifact.bytecode,
    };
  } catch {
    return null;
  }
}

// ─── Deploy ─────────────────────────────────────────────────────────────────

export async function deployScenario(
  scenarioId: string,
  options: {
    rpcUrl?: string;
    privateKey?: string;
    chain?: 'anvil' | 'base-sepolia';
  } = {}
): Promise<DeployedScenario> {
  const scenario = SUPPORTED_SCENARIOS.find(s => s.id === scenarioId);
  if (!scenario) {
    throw new Error(
      `Unknown scenario: ${scenarioId}\nAvailable: ${SUPPORTED_SCENARIOS.map(s => s.id).join(', ')}`
    );
  }

  const chain = options.chain ?? scenario.chain;
  const rpcUrl =
    options.rpcUrl ?? (chain === 'anvil' ? DEFAULT_ANVIL_RPC : DEFAULT_BASE_SEPOLIA_RPC);

  // Load artifact
  const artifact = loadArtifact(scenario.contractName);
  if (!artifact) {
    throw new Error(
      `Contract artifact not found: ${scenario.contractName}. ` +
        `Run 'forge build' in the contracts directory first.`
    );
  }

  // Provider
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const chainId = (await provider.getNetwork()).chainId;

  // Wallet
  let signer: ethers.Signer;
  if (chain === 'anvil') {
    // Anvil default accounts: first 10 accounts have private keys like '0xac0974...' (mnemonic "test test test test ...")
    signer = new ethers.Wallet(
      '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
      provider
    );
  } else {
    if (!options.privateKey) {
      throw new Error('Base Sepolia deployment requires a private key. Set PRIVATE_KEY env var.');
    }
    signer = new ethers.Wallet(options.privateKey, provider);
  }

  // Deploy
  const Factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, signer);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let contract: any;

  if (scenario.contractName === 'ReentrancyVault') {
    contract = await Factory.deploy({value: ethers.parseEther('10')});
  } else if (scenario.contractName === 'SimplePools') {
    // SimplePools requires pair, collateral, debt addresses
    // For MVP, deploy a mock pair or use existing addresses
    throw new Error(
      'OracleManipulation scenario requires additional setup. ' +
        'Use --setup-manual flag or deploy manually via script.'
    );
  } else {
    contract = await Factory.deploy();
  }

  await contract.waitForDeployment();
  const address = await contract.getAddress();

  return {
    scenario,
    victimAddress: address,
    deployedAt: new Date().toISOString(),
  };
}

// ─── List scenarios ───────────────────────────────────────────────────────────

export function listScenarios(): Scenario[] {
  return SUPPORTED_SCENARIOS;
}

// ─── Anvil lifecycle helpers ─────────────────────────────────────────────────

export async function isAnvilRunning(rpcUrl: string = DEFAULT_ANVIL_RPC): Promise<boolean> {
  try {
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const blockNumber = await provider.getBlockNumber();
    return blockNumber >= 0;
  } catch {
    return false;
  }
}

export async function startAnvil(): Promise<{pid: number }> {
  const {exec} = await import('child_process');
  return new Promise((resolve, reject) => {
    const child = exec('anvil', (error, stdout, stderr) => {
      if (error && !child.killed) reject(error);
    });
    child.stdout?.on('data', (chunk: string) => {
      if (chunk.includes('Listening on')) {
        resolve({pid: child.pid!});
      }
    });
    child.stderr?.on('data', (chunk: string) => {
      if (chunk.includes('Listening on')) {
        resolve({pid: child.pid!});
      }
    });
    // Timeout after 10s
    setTimeout(() => reject(new Error('Anvil failed to start within 10s')), 10_000);
  });
}
