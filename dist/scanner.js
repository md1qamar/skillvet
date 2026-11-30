import fs from 'node:fs';
import path from 'node:path';
import { lintFrontmatter, parseFrontmatter } from './frontmatter.js';
import { auditSkillReferences } from './refAuditor.js';
import { listSkillFiles, scanSkillSecurity } from './securityScanner.js';
import { profileSkillTokens } from './tokenProfiler.js';
const SKIP_DISCOVERY_DIRS = new Set(['.git', 'node_modules', 'dist', 'dist-test', '__pycache__', '.venv']);
const SEVERITY_WEIGHT = {
    critical: 35,
    high: 20,
    medium: 8,
    low: 3,
    info: 0,
};
/**
 * Recursively discovers directories containing a SKILL.md file.
 */
export function discoverSkillDirs(rootPath) {
    const resolved = path.resolve(rootPath);
    if (!fs.existsSync(resolved)) {
        throw new Error(`Target path does not exist: ${resolved}`);
    }
    if (fs.statSync(resolved).isFile()) {
        if (path.basename(resolved).toLowerCase() === 'skill.md') {
            return [path.dirname(resolved)];
        }
        throw new Error(`Expected directory or SKILL.md file, got: ${resolved}`);
    }
    const found = [];
    function walk(dir) {
        const skillMd = path.join(dir, 'SKILL.md');
        if (fs.existsSync(skillMd)) {
            found.push(dir);
        }
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!entry.isDirectory() || SKIP_DISCOVERY_DIRS.has(entry.name))
                continue;
            walk(path.join(dir, entry.name));
        }
    }
    walk(resolved);
    return found.sort();
}
function computeVerdict(findings, trustScore) {
    if (findings.some((f) => f.severity === 'critical' || f.severity === 'high') || trustScore < 60) {
        return 'FAIL';
    }
    if (findings.some((f) => f.severity === 'medium') || trustScore < 90) {
        return 'WARN';
    }
    return 'PASS';
}
/**
 * Runs all security, spec, reference, and token-budget checks on one skill folder.
 */
export function vetSkillDirectory(skillDir) {
    const resolvedDir = path.resolve(skillDir);
    const skillMdPath = path.join(resolvedDir, 'SKILL.md');
    if (!fs.existsSync(skillMdPath)) {
        throw new Error(`Missing SKILL.md in ${resolvedDir}`);
    }
    const markdown = fs.readFileSync(skillMdPath, 'utf8');
    const { data, findings: parseFindings } = parseFrontmatter(markdown);
    const specFindings = lintFrontmatter(data, resolvedDir);
    const refFindings = auditSkillReferences(resolvedDir, markdown);
    const { metrics, findings: budgetFindings } = profileSkillTokens(markdown);
    // Exclude self-scanner implementation files if vetting a linter repo itself, plus tests
    const files = listSkillFiles(resolvedDir).filter((filePath) => {
        const rel = path.relative(resolvedDir, filePath).replace(/\\/g, '/');
        return !/^(?:test|tests)\//i.test(rel) && !/^src\/securityScanner\.[tj]s$/i.test(rel);
    });
    const securityFindings = scanSkillSecurity(resolvedDir, files);
    const findings = [
        ...securityFindings,
        ...parseFindings,
        ...specFindings,
        ...refFindings,
        ...budgetFindings,
    ];
    const penalty = findings.reduce((acc, f) => acc + SEVERITY_WEIGHT[f.severity], 0);
    const trustScore = Math.max(0, 100 - penalty);
    const verdict = computeVerdict(findings, trustScore);
    return {
        skillDir: resolvedDir,
        skillName: data?.name || path.basename(resolvedDir),
        verdict,
        trustScore,
        frontmatter: data,
        tokenMetrics: metrics,
        findings,
    };
}
/**
 * Discovers and vets all skill bundles under a repository or skills root.
 */
export function vetSkillTree(rootPath) {
    const resolvedRoot = path.resolve(rootPath);
    const skillDirs = discoverSkillDirs(resolvedRoot);
    if (skillDirs.length === 0) {
        throw new Error(`No SKILL.md files found under ${resolvedRoot}`);
    }
    const skills = skillDirs.map((dir) => vetSkillDirectory(dir));
    const summary = {
        critical: 0,
        high: 0,
        medium: 0,
        low: 0,
        info: 0,
    };
    for (const skill of skills) {
        for (const f of skill.findings) {
            summary[f.severity]++;
        }
    }
    const overallVerdict = skills.some((s) => s.verdict === 'FAIL')
        ? 'FAIL'
        : skills.some((s) => s.verdict === 'WARN')
            ? 'WARN'
            : 'PASS';
    const lowestScore = Math.min(...skills.map((s) => s.trustScore));
    return {
        rootPath: resolvedRoot,
        scannedAt: new Date().toISOString(),
        skillsCount: skills.length,
        overallVerdict,
        lowestScore,
        summary,
        skills,
    };
}
/**
 * Evaluates whether any finding meets or exceeds the configured fail-on threshold.
 */
export function shouldFailExit(report, failOn) {
    if (failOn === 'none')
        return false;
    if (failOn === 'critical')
        return report.summary.critical > 0;
    if (failOn === 'high')
        return report.summary.critical > 0 || report.summary.high > 0;
    return report.summary.critical > 0 || report.summary.high > 0 || report.summary.medium > 0;
}
