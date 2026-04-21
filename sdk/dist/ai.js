/**
 * ai.ts — AI analysis via Bankr LLM Gateway
 *
 * Takes a transaction hash + scenario context, fetches the trace,
 * sends it to the Bankr LLM gateway, and returns a structured threat classification.
 */
import { SUPPORTED_SCENARIOS } from './types.js';
import { ethers } from 'ethers';
const BANKR_LLM_URL = process.env.BANKR_LLM_URL || 'https://llm.bankr.bot';
const BANKR_LLM_KEY = process.env.BANKR_LLM_KEY || '';
// ─── Trace Fetcher ────────────────────────────────────────────────────────────
async function getTransactionTrace(rpcUrl, txHash) {
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const tx = await provider.getTransaction(txHash);
    if (!tx)
        throw new Error(`Transaction not found: ${txHash}`);
    const receipt = await tx.wait();
    if (!receipt)
        throw new Error(`Transaction not mined: ${txHash}`);
    // Get decoded calls if possible, otherwise raw data
    const logs = receipt.logs.map(log => ({
        address: log.address,
        topics: log.topics,
        data: log.data,
        blockNumber: receipt.blockNumber,
    }));
    return {
        txHash,
        from: tx.from,
        to: tx.to,
        value: tx.value.toString(),
        data: tx.data,
        gasUsed: receipt.gasUsed.toString(),
        status: receipt.status,
        blockNumber: receipt.blockNumber,
        logs,
    };
}
// ─── AI Prompt Builder ────────────────────────────────────────────────────────
function buildAnalysisPrompt(scenarioId, trace) {
    const scenario = SUPPORTED_SCENARIOS.find(s => s.id === scenarioId);
    const scenarioDesc = scenario
        ? `${scenario.name} (severity ${scenario.severity}/10)\n${scenario.description}`
        : scenarioId;
    return `You are a smart contract security analyst. A user just exploited a vulnerable contract in a research environment.

## Scenario
${scenarioDesc}

## Transaction Trace
\`\`\`json
${JSON.stringify(trace, null, 2)}
\`\`\`

## Your Task
Analyze this exploit transaction and return a structured security assessment as valid JSON.

Respond ONLY with this exact JSON structure (no markdown, no explanation):
{
  "classification": "Attack type — severity N/10",
  "attackPattern": "Brief description of the attack technique used",
  "rootCause": "The specific vulnerability in the victim contract that was exploited",
  "remediation": "How to fix the vulnerability in the victim contract",
  "confidence": 0.0-1.0
}

Be precise. The classification should be a standard attack name (Reentrancy, Oracle Manipulation, Access Control, etc.). Confidence reflects how certain you are based on the trace data available.`;
}
// ─── Main Analyze Function ────────────────────────────────────────────────────
export async function analyzeTransaction(options) {
    const { txHash, scenarioId, rpcUrl } = options;
    if (!rpcUrl) {
        throw new Error('RPC URL required. Set ANVIL_RPC or BASE_SEPOLIA_RPC env var.');
    }
    // 1. Fetch trace
    const trace = await getTransactionTrace(rpcUrl, txHash);
    // 2. Build prompt
    const prompt = buildAnalysisPrompt(scenarioId, trace);
    // 3. Call Bankr LLM Gateway
    if (!BANKR_LLM_KEY) {
        throw new Error('BANKR_LLM_KEY not set. Get one at https://bankr.bot/llm or set BANKR_LLM_KEY env var.');
    }
    const response = await fetch(`${BANKR_LLM_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${BANKR_LLM_KEY}`,
        },
        body: JSON.stringify({
            model: 'claude-sonnet-4.6',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.1,
            max_tokens: 600,
        }),
    });
    if (!response.ok) {
        const text = await response.text();
        throw new Error(`Bankr LLM Gateway error ${response.status}: ${text}`);
    }
    const json = await response.json();
    const content = json.choices?.[0]?.message?.content?.trim() || '{}';
    // 4. Parse JSON response
    let parsed;
    try {
        // Strip markdown code fences if present
        const cleaned = content.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
        parsed = JSON.parse(cleaned);
    }
    catch {
        throw new Error(`Failed to parse AI response as JSON: ${content.slice(0, 200)}`);
    }
    return {
        classification: parsed.classification || 'Unknown',
        attackPattern: parsed.attackPattern || 'Undetermined',
        rootCause: parsed.rootCause || 'Unknown',
        remediation: parsed.remediation || 'N/A',
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
    };
}
//# sourceMappingURL=ai.js.map