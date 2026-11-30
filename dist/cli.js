#!/usr/bin/env node
import { formatSarifReport, formatTextReport } from './formatters.js';
import { shouldFailExit, vetSkillTree } from './scanner.js';
const HELP_TEXT = `skillvet v0.2.0 — Pre-install security, spec & reference auditor for SKILL.md agent skills

Usage:
  skillvet [path] [options]

Options:
  --json                 Output machine-readable JSON report
  --sarif                Output SARIF v2.1.0 report for CI/GitHub Code Scanning
  --fail-on <severity>   Exit non-zero on severity >= threshold (critical|high|medium|none, default: high)
  --quiet                Hide info-level findings in text output
  -h, --help             Show this help message
  -v, --version          Show version`;
export function parseArgs(argv) {
    if (argv.includes('--help') || argv.includes('-h'))
        return 'help';
    if (argv.includes('--version') || argv.includes('-v'))
        return 'version';
    let targetPath = '.';
    let format = 'text';
    let failOn = 'high';
    let quiet = false;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--json')
            format = 'json';
        else if (arg === '--sarif')
            format = 'sarif';
        else if (arg === '--quiet')
            quiet = true;
        else if (arg === '--fail-on') {
            const val = argv[++i];
            if (val === 'critical' || val === 'high' || val === 'medium' || val === 'none') {
                failOn = val;
            }
            else {
                throw new Error(`Invalid --fail-on value "${val}". Expected critical|high|medium|none.`);
            }
        }
        else if (!arg.startsWith('-')) {
            targetPath = arg;
        }
        else {
            throw new Error(`Unknown flag: ${arg}`);
        }
    }
    return { targetPath, format, failOn, quiet };
}
export function main(argv = process.argv.slice(2)) {
    let parsed;
    try {
        parsed = parseArgs(argv);
    }
    catch (err) {
        console.error(err.message);
        return 2;
    }
    if (parsed === 'help') {
        console.log(HELP_TEXT);
        return 0;
    }
    if (parsed === 'version') {
        console.log('0.2.0');
        return 0;
    }
    try {
        const report = vetSkillTree(parsed.targetPath);
        if (parsed.format === 'json') {
            console.log(JSON.stringify(report, null, 2));
        }
        else if (parsed.format === 'sarif') {
            console.log(formatSarifReport(report));
        }
        else {
            console.log(formatTextReport(report, parsed.quiet));
        }
        return shouldFailExit(report, parsed.failOn) ? 1 : 0;
    }
    catch (err) {
        console.error(`skillvet error: ${err.message}`);
        return 2;
    }
}
const isCliEntry = process.argv[1]?.replace(/\\/g, '/').endsWith('/cli.js');
if (isCliEntry) {
    process.exit(main());
}
