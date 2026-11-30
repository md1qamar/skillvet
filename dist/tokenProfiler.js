const MAX_RECOMMENDED_LINES = 500;
const MAX_RECOMMENDED_TOKENS = 3500;
/**
 * Computes progressive-disclosure token and line metrics for SKILL.md.
 */
export function profileSkillTokens(markdown) {
    const lines = markdown.split(/\r?\n/);
    const nonEmptyLines = lines.filter((l) => l.trim().length > 0).length;
    const words = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;
    const characters = markdown.length;
    const estimatedTokens = Math.ceil(characters / 4);
    let inFence = false;
    let codeBlockLines = 0;
    for (const line of lines) {
        if (line.trim().startsWith('```')) {
            inFence = !inFence;
            continue;
        }
        if (inFence)
            codeBlockLines++;
    }
    const metrics = {
        totalLines: lines.length,
        nonEmptyLines,
        words,
        characters,
        estimatedTokens,
        codeBlockLines,
    };
    const findings = [];
    if (lines.length > MAX_RECOMMENDED_LINES) {
        findings.push({
            ruleId: 'budget/oversized-skill-lines',
            category: 'budget',
            severity: 'medium',
            file: 'SKILL.md',
            message: `SKILL.md is ${lines.length} lines (recommended <= ${MAX_RECOMMENDED_LINES}). Move deep docs to references/.`,
        });
    }
    if (estimatedTokens > MAX_RECOMMENDED_TOKENS) {
        findings.push({
            ruleId: 'budget/high-context-tokens',
            category: 'budget',
            severity: 'medium',
            file: 'SKILL.md',
            message: `SKILL.md uses ~${estimatedTokens} tokens (recommended <= ${MAX_RECOMMENDED_TOKENS}) to avoid context bloat.`,
        });
    }
    return { metrics, findings };
}
