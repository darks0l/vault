#!/usr/bin/env node
/**
 * VAULT CLI — Threat Research Playground
 *
 * npx vault scenarios          — List available exploit scenarios
 * npx vault run <scenario>    — Deploy victim + attacker to Anvil
 * npx vault analyze <txHash>  — Send trace to AI for classification
 * npx vault submit <file>     — Package findings + submit to API
 * npx vault register          — Register submission hash onchain
 * npx vault anvil:start      — Start local Anvil chain
 * npx vault anvil:stop       — Stop Anvil
 */

import {analyzeTransaction, listScenarios, submit, buildSubmission} from '../sdk/src/index.js';
import {readFileSync} from 'fs';
import {join} from 'path';

const [, , command, ...args] = process.argv;

async function main() {
  switch (command) {
    case 'scenarios': {
      const scenarios = listScenarios();
      console.log('\n🔓 Available VAULT Scenarios\n');
      console.log(`   ID                  SEVERITY  CHAIN      DESCRIPTION`);
      console.log(`   ─────────────────────────────────────────────────────────────────`);
      for (const s of scenarios) {
        const severity = `${s.severity}/10`.padEnd(8);
        const chain = s.chain.padEnd(11);
        console.log(`   ${s.id.padEnd(20)} ${severity} ${chain} ${s.description.slice(0, 50)}`);
      }
      console.log(`\n   Run: npx vault run <scenario-id>\n`);
      break;
    }

    case 'run': {
      const [scenarioId] = args;
      if (!scenarioId) {
        console.error('Usage: vault run <scenario-id>');
        console.error('Run `vault scenarios` to see available scenarios.');
        process.exit(1);
      }
      console.log(`\n🌑 VAULT — Deploying ${scenarioId}...\n`);
      console.log('   [i] Starting Anvil...');

      // Note: full deploy requires forge build first
      // For MVP: just print instructions
      console.log(`
   [!] MVP NOTE: Contract deployment requires compiled artifacts.
       Run the following first:

       cd contracts
       forge build
       cd ..

       Then re-run: vault run ${scenarioId}
      `);
      break;
    }

    case 'analyze': {
      const [txHash, scenarioArg] = args;
      if (!txHash) {
        console.error('Usage: vault analyze <txHash> [--scenario <id>]');
        process.exit(1);
      }
      const scenarioId = scenarioArg?.replace('--scenario', '').trim() || 'unknown';

      const rpcUrl =
        process.env.ANVIL_RPC ||
        process.env.BASE_SEPOLIA_RPC ||
        'http://127.0.0.1:8545';

      console.log(`\n🌑 VAULT — Analyzing transaction...\n`);
      console.log(`   txHash: ${txHash}`);
      console.log(`   scenario: ${scenarioId}`);
      console.log(`   rpc: ${rpcUrl}\n`);

      try {
        const analysis = await analyzeTransaction({txHash, scenarioId, rpcUrl});
        console.log('   ✅ AI Analysis Complete\n');
        console.log(`   Classification: ${analysis.classification}`);
        console.log(`   Pattern:        ${analysis.attackPattern}`);
        console.log(`   Root Cause:     ${analysis.rootCause}`);
        console.log(`   Remediation:    ${analysis.remediation}`);
        console.log(`   Confidence:     ${(analysis.confidence * 100).toFixed(0)}%\n`);
      } catch (err) {
        console.error(`\n   ❌ Analysis failed: ${(err as Error).message}\n`);
        process.exit(1);
      }
      break;
    }

    case 'submit': {
      const [filePath] = args;
      if (!filePath) {
        console.error('Usage: vault submit <findings.json>');
        process.exit(1);
      }

      let findings: object;
      try {
        const raw = readFileSync(filePath, 'utf8');
        findings = JSON.parse(raw);
      } catch {
        console.error(`Failed to read or parse: ${filePath}`);
        process.exit(1);
      }

      console.log(`\n🌑 VAULT — Submitting findings...\n`);

      const result = await submit({
        ...(findings as Parameters<typeof submit>[0]),
        skipApi: false,
        skipOnchain: true,
      });

      if (result.received) {
        console.log(`   ✅ Submitted successfully`);
        console.log(`   ID: ${result.id}`);
        console.log(`   Stored: ${result.storedAt}\n`);
      } else {
        console.error('   ❌ Submission failed\n');
        process.exit(1);
      }
      break;
    }

    case 'anvil:start': {
      console.log('\n🌑 VAULT — Starting Anvil...\n');
      const {exec} = await import('child_process');
      const child = exec('anvil', (error) => {
        if (error && !child.killed) {
          console.error('   ❌ Anvil failed to start:', error.message);
          process.exit(1);
        }
      });
      child.stdout?.on('data', (chunk: string) => process.stdout.write(`   ${chunk}`));
      child.stderr?.on('data', (chunk: string) => process.stderr.write(`   ${chunk}`));
      console.log('   ✅ Anvil started. PID:', child.pid);
      console.log('   RPC: http://127.0.0.1:8545\n');
      break;
    }

    case 'anvil:stop': {
      const {exec} = await import('child_process');
      exec('pkill anvil', (error) => {
        if (error) {
          console.log('   [!] No Anvil process found (or already stopped)');
        } else {
          console.log('   ✅ Anvil stopped');
        }
      });
      break;
    }

    default: {
      console.log(`
🌑 VAULT — Threat Research Playground

   npx vault scenarios         List available exploit scenarios
   npx vault run <id>         Deploy a scenario to Anvil
   npx vault analyze <txHash> Send exploit trace to AI for classification
   npx vault submit <file>    Package and submit findings JSON
   npx vault register         Register submission hash onchain (Base Sepolia)
   npx vault anvil:start      Start local Anvil chain
   npx vault anvil:stop       Stop Anvil

   Environment:
   ANVIL_RPC           Local Anvil RPC (default: http://127.0.0.1:8545)
   BASE_SEPOLIA_RPC    Base Sepolia RPC
   BANKR_LLM_KEY       AI analysis API key (get at https://bankr.bot/llm)
   VAULT_API_URL       Submission API URL (default: https://api.vault.darksol.net)

`);
    }
  }
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
