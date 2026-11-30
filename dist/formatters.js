import path from 'node:path';
const SARIF_LEVEL = {
    critical: 'error',
    high: 'error',
    medium: 'warning',
    low: 'note',
    info: 'note',
};
/**
 * Formats a TreeReport as human-readable terminal output.
 */
export function formatTextReport(report, quiet = false) {
    const lines = [];
    lines.push(`skillvet audit: ${report.rootPath}`);
    lines.push(`Scanned ${report.skillsCount} skill(s) | Overall: ${report.overallVerdict} | Lowest Trust Score: ${report.lowestScore}/100`);
    lines.push(`Findings: critical=${report.summary.critical}, high=${report.summary.high}, medium=${report.summary.medium}, low=${report.summary.low}, info=${report.summary.info}`);
    for (const skill of report.skills) {
        lines.push('');
        lines.push(`[${skill.verdict}] ${skill.skillName} (score ${skill.trustScore}/100, ~${skill.tokenMetrics.estimatedTokens} tokens, ${skill.tokenMetrics.totalLines} lines)`);
        if (skill.findings.length === 0) {
            lines.push('  No issues found.');
            continue;
        }
        for (const f of skill.findings) {
            if (quiet && f.severity === 'info')
                continue;
            const loc = f.line ? `${f.file}:${f.line}` : f.file;
            lines.push(`  - [${f.severity.toUpperCase()}] ${f.ruleId} (${loc}): ${f.message}`);
        }
    }
    return lines.join('\n');
}
/**
 * Formats a TreeReport as SARIF v2.1.0 for GitHub Code Scanning CI.
 */
export function formatSarifReport(report, basePath) {
    const rulesMap = new Map();
    const results = [];
    const relativeRoot = basePath ? path.resolve(basePath) : report.rootPath;
    for (const skill of report.skills) {
        for (const f of skill.findings) {
            if (!rulesMap.has(f.ruleId)) {
                rulesMap.set(f.ruleId, {
                    id: f.ruleId,
                    shortDescription: { text: f.message },
                });
            }
            const absFile = path.join(skill.skillDir, f.file);
            const uri = path.relative(relativeRoot, absFile).replace(/\\/g, '/') || f.file;
            results.push({
                ruleId: f.ruleId,
                level: SARIF_LEVEL[f.severity],
                message: { text: `[${skill.skillName}] ${f.message}` },
                locations: [
                    {
                        physicalLocation: {
                            artifactLocation: { uri },
                            region: { startLine: f.line || 1 },
                        },
                    },
                ],
            });
        }
    }
    const sarif = {
        $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json',
        version: '2.1.0',
        runs: [
            {
                tool: {
                    driver: {
                        name: 'skillvet',
                        version: '0.2.0',
                        rules: [...rulesMap.values()],
                    },
                },
                results,
            },
        ],
    };
    return JSON.stringify(sarif, null, 2);
}
