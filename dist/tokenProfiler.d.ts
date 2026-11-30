import type { Finding, TokenMetrics } from './types.js';
/**
 * Computes progressive-disclosure token and line metrics for SKILL.md.
 */
export declare function profileSkillTokens(markdown: string): {
    metrics: TokenMetrics;
    findings: Finding[];
};
