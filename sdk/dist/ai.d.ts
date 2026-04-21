/**
 * ai.ts — AI analysis via Bankr LLM Gateway
 *
 * Takes a transaction hash + scenario context, fetches the trace,
 * sends it to the Bankr LLM gateway, and returns a structured threat classification.
 */
import { AIAnalysis, AnalyzeOptions } from './types.js';
export declare function analyzeTransaction(options: AnalyzeOptions): Promise<AIAnalysis>;
//# sourceMappingURL=ai.d.ts.map