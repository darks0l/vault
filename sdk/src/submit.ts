/**
 * submit.ts — Package and submit research findings
 *
 * Submits a findings JSON to:
 * 1. The VAULT API server (for review)
 * 2. Optionally registers the hash onchain via SubmissionRegistry
 */

import {ethers} from 'ethers';
import {Submission, SubmissionResult, AIAnalysis} from './types.js';
import {keccak256, toUtf8Bytes} from 'ethers';

// ─── Submission API ────────────────────────────────────────────────────────────

const VAULT_API_URL = process.env.VAULT_API_URL || 'https://api.vault.darksol.net';

// ─── Onchain Registry ──────────────────────────────────────────────────────────

const SUBMISSION_REGISTRY: Record<number, string> = {
  84532: '0x0000000000000000000000000000000000000000', // TODO: deploy and fill in
  31337: '0x0000000000000000000000000000000000000000', // Local Anvil — fill after deploy
};

export async function submitToApi(submission: Submission): Promise<SubmissionResult> {
  const response = await fetch(`${VAULT_API_URL}/submit`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(submission),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Submission API error ${response.status}: ${text}`);
  }

  const json = await response.json();
  return json as SubmissionResult;
}

export async function registerOnchain(
  submission: Submission,
  privateKey: string,
  rpcUrl: string
): Promise<string> {
  const registryAddress = SUBMISSION_REGISTRY[submission.chainId];
  if (!registryAddress || registryAddress === '0x' + '0'.repeat(40)) {
    throw new Error(
      `SubmissionRegistry not deployed on chain ${submission.chainId}. ` +
        `Deploy it first: forge script script/DeploySubmissionRegistry.s.sol`
    );
  }

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);

  // Load registry artifact
  const artifact = JSON.parse(
    await import('fs').then(fs => fs.promises.readFile(
      new URL('../../contracts/out/SubmissionRegistry.sol/SubmissionRegistry.json', import.meta.url),
      'utf8'
    ))
  );
  const registry = new ethers.Contract(registryAddress, artifact.abi, wallet);

  // Hash the scenario
  const scenarioHash = keccak256(
    toUtf8Bytes(`${submission.scenario}:${submission.chainId}`)
  );

  // Hash the findings JSON
  const findingsJson = JSON.stringify(submission);
  const findingsHash = keccak256(toUtf8Bytes(findingsJson));

  // Onchain registration — skip for MVP (requires deployed registry address)
  // TODO: Re-enable once SubmissionRegistry is deployed on Base Sepolia
  console.warn('[VAULT] Onchain registration skipped — SubmissionRegistry not yet deployed');
  return findingsHash;
}

// ─── Submission builder ────────────────────────────────────────────────────────

export function buildSubmission(params: {
  scenario: string;
  chainId: number;
  attackerAddress: string;
  victimAddress: string;
  txHash: string;
  blockNumber: number;
  aiAnalysis: AIAnalysis;
  submittedBy?: string;
}): Submission {
  return {
    version: '1.0',
    ...params,
    timestamp: new Date().toISOString(),
  };
}

// ─── Export + submit (combined) ────────────────────────────────────────────────

export async function submit(
  params: {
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
  }
): Promise<SubmissionResult & {txHash?: string}> {
  const submission = buildSubmission(params);

  const result: SubmissionResult & {txHash?: string} = {
    id: '',
    received: false,
    storedAt: new Date().toISOString(),
  };

  // 1. Submit to API
  if (!params.skipApi) {
    try {
      const apiResult = await submitToApi(submission);
      result.id = apiResult.id;
      result.received = apiResult.received;
    } catch (err) {
      console.error('[VAULT] API submit failed:', (err as Error).message);
      // Don't fail the whole operation — onchain registration still worth doing
    }
  }

  // 2. Register onchain
  if (!params.skipOnchain && params.privateKey && params.rpcUrl) {
    try {
      const txHash = await registerOnchain(submission, params.privateKey, params.rpcUrl);
      result.txHash = txHash;
    } catch (err) {
      console.error('[VAULT] Onchain registration failed:', (err as Error).message);
    }
  }

  return result;
}
