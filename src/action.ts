import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { formatSarifReport, formatTextReport } from './formatters.js';
import { discoverSkillDirs, shouldFailExit, vetSkillTree } from './scanner.js';
import type { Finding, Severity, TreeReport, VetCliOptions } from './types.js';

type FailOnThreshold = VetCliOptions['failOn'];

const MAX_SUMMARY_FINDINGS = 50;

const ANNOTATION_LEVEL: Record<Severity, 'error' | 'warning' | 'notice'> = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'notice',
  info: 'notice',
};

const VERDICT_BADGE: Record<TreeReport['overallVerdict'], string> = {
  PASS: 'PASS',
  WARN: 'WARN',
  FAIL: 'FAIL',
};

function getActionInput(
  env: Record<string, string | undefined>,
  name: string,
  fallback = ''
): string {
  const upper = name.toUpperCase();
  const hyphenKey = `INPUT_${upper}`;
  const underscoreKey = `INPUT_${upper.replace(/-/g, '_')}`;
  const raw = env[hyphenKey] ?? env[underscoreKey];
  return raw !== undefined ? raw.trim() : fallback;
}

function parseBooleanInput(raw: string, defaultValue: boolean, name: string): boolean {
  if (!raw) return defaultValue;
  const normalized = raw.toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error(`Invalid boolean input "${name}": "${raw}". Expected "true" or "false".`);
}

function parseFailOnInput(raw: string): FailOnThreshold {
  const value = (raw || 'high').toLowerCase();
  if (value === 'critical' || value === 'high' || value === 'medium' || value === 'none') {
    return value;
  }
  throw new Error(`Invalid "fail-on" input "${raw}". Expected critical|high|medium|none.`);
}

function escapeWorkflowData(value: string): string {
  return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function escapeWorkflowProperty(value: string): string {
  return escapeWorkflowData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function toRepoRelativePath(workspaceRoot: string, skillDir: string, file: string): string {
  const absFile = path.join(skillDir, file);
  const rel = path.relative(workspaceRoot, absFile).replace(/\\/g, '/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return file.replace(/\\/g, '/');
  }
  return rel;
}

/**
 * Formats a finding as a GitHub Actions workflow annotation command.
 */
export function formatWorkflowAnnotation(
  finding: Finding,
  skillName: string,
  repoRelativeFile: string
): string {
  const level = ANNOTATION_LEVEL[finding.severity];
  const props = [
    `file=${escapeWorkflowProperty(repoRelativeFile)}`,
    `line=${finding.line ?? 1}`,
    `title=${escapeWorkflowProperty(`[${finding.severity.toUpperCase()}] ${finding.ruleId}`)}`,
  ].join(',');
  const msg = escapeWorkflowData(`[${skillName}] ${finding.message}`);
  return `::${level} ${props}::${msg}`;
}

/**
 * Formats a Markdown audit report for GITHUB_STEP_SUMMARY.
 */
export function formatStepSummary(
  report: TreeReport,
  failOn: FailOnThreshold,
  workspaceRoot: string
): string {
  const lines: string[] = [];
  const totalFindings =
    report.summary.critical +
    report.summary.high +
    report.summary.medium +
    report.summary.low +
    report.summary.info;

  lines.push('## SkillVet Audit Summary');
  lines.push('');
  lines.push(`- **Overall Verdict:** \`${VERDICT_BADGE[report.overallVerdict]}\``);
  lines.push(`- **Lowest Trust Score:** \`${report.lowestScore}/100\``);
  lines.push(`- **Skills Scanned:** \`${report.skillsCount}\``);
  lines.push(`- **Fail Threshold:** \`${failOn}\``);
  lines.push(
    `- **Findings:** critical=\`${report.summary.critical}\`, high=\`${report.summary.high}\`, medium=\`${report.summary.medium}\`, low=\`${report.summary.low}\`, info=\`${report.summary.info}\``
  );

  if (report.skills.length > 0) {
    lines.push('');
    lines.push('| Skill | Verdict | Trust Score | Lines | Est. Tokens | Findings |');
    lines.push('| --- | --- | ---: | ---: | ---: | ---: |');
    for (const skill of report.skills) {
      lines.push(
        `| ${escapeMarkdownCell(skill.skillName)} | \`${skill.verdict}\` | ${skill.trustScore}/100 | ${skill.tokenMetrics.totalLines} | ~${skill.tokenMetrics.estimatedTokens} | ${skill.findings.length} |`
      );
    }
  }

  if (totalFindings > 0) {
    lines.push('');
    lines.push('### Findings');
    lines.push('');
    lines.push('| Severity | Rule | Location | Message |');
    lines.push('| --- | --- | --- | --- |');
    let emitted = 0;
    for (const skill of report.skills) {
      for (const f of skill.findings) {
        if (emitted >= MAX_SUMMARY_FINDINGS) break;
        const relFile = toRepoRelativePath(workspaceRoot, skill.skillDir, f.file);
        const loc = f.line ? `${relFile}:${f.line}` : relFile;
        lines.push(
          `| \`${f.severity}\` | \`${escapeMarkdownCell(f.ruleId)}\` | \`${escapeMarkdownCell(loc)}\` | ${escapeMarkdownCell(f.message)} |`
        );
        emitted++;
      }
      if (emitted >= MAX_SUMMARY_FINDINGS) break;
    }
    if (totalFindings > MAX_SUMMARY_FINDINGS) {
      lines.push('');
      lines.push(`_Showing first ${MAX_SUMMARY_FINDINGS} of ${totalFindings} findings._`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

function writeGitHubOutputs(outputFile: string, values: Record<string, string>): void {
  const delimiter = `ghadelimiter_${crypto.randomBytes(8).toString('hex')}`;
  const chunks: string[] = [];
  for (const [key, val] of Object.entries(values)) {
    chunks.push(`${key}<<${delimiter}\n${val}\n${delimiter}\n`);
  }
  fs.appendFileSync(outputFile, chunks.join(''), 'utf8');
}

function writeArtifactFile(workspaceRoot: string, configuredPath: string, content: string): string {
  const resolved = path.resolve(workspaceRoot, configuredPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, content, 'utf8');
  return resolved;
}

function createEmptyReport(targetPath: string): TreeReport {
  return {
    rootPath: targetPath,
    scannedAt: new Date().toISOString(),
    skillsCount: 0,
    overallVerdict: 'PASS',
    lowestScore: 100,
    summary: {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
    },
    skills: [],
  };
}

/**
 * Executes SkillVet in GitHub Actions mode, writing outputs, annotations, and step summary.
 */
export function runAction(
  env: Record<string, string | undefined> = process.env,
  cwd: string = process.cwd(),
  log: (msg: string) => void = console.log,
  errLog: (msg: string) => void = console.error
): number {
  try {
    const workspaceRoot = path.resolve(env.GITHUB_WORKSPACE || cwd);
    const targetInput = getActionInput(env, 'path', '.');
    const failOn = parseFailOnInput(getActionInput(env, 'fail-on', 'high'));
    const sarifInput = getActionInput(env, 'sarif-file', '');
    const jsonInput = getActionInput(env, 'json-file', '');
    const quiet = parseBooleanInput(getActionInput(env, 'quiet', 'false'), false, 'quiet');
    const annotations = parseBooleanInput(
      getActionInput(env, 'annotations', 'true'),
      true,
      'annotations'
    );
    const summary = parseBooleanInput(getActionInput(env, 'summary', 'true'), true, 'summary');
    const allowEmpty = parseBooleanInput(
      getActionInput(env, 'allow-empty', 'false'),
      false,
      'allow-empty'
    );

    const scanPath = path.resolve(workspaceRoot, targetInput);
    const discovered = discoverSkillDirs(scanPath);
    const report =
      discovered.length === 0 && allowEmpty ? createEmptyReport(scanPath) : vetSkillTree(scanPath);

    log(formatTextReport(report, quiet));

    let sarifOutputValue = '';
    if (sarifInput) {
      const sarifPath = writeArtifactFile(
        workspaceRoot,
        sarifInput,
        formatSarifReport(report, workspaceRoot)
      );
      const rel = path.relative(workspaceRoot, sarifPath).replace(/\\/g, '/');
      sarifOutputValue = !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : sarifPath;
    }

    let jsonOutputValue = '';
    if (jsonInput) {
      const jsonPath = writeArtifactFile(
        workspaceRoot,
        jsonInput,
        JSON.stringify(report, null, 2)
      );
      const rel = path.relative(workspaceRoot, jsonPath).replace(/\\/g, '/');
      jsonOutputValue = !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : jsonPath;
    }

    if (annotations) {
      for (const skill of report.skills) {
        for (const finding of skill.findings) {
          if (quiet && finding.severity === 'info') continue;
          const relFile = toRepoRelativePath(workspaceRoot, skill.skillDir, finding.file);
          log(formatWorkflowAnnotation(finding, skill.skillName, relFile));
        }
      }
    }

    if (summary && env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(
        env.GITHUB_STEP_SUMMARY,
        formatStepSummary(report, failOn, workspaceRoot),
        'utf8'
      );
    }

    const findingsCount =
      report.summary.critical +
      report.summary.high +
      report.summary.medium +
      report.summary.low +
      report.summary.info;

    if (env.GITHUB_OUTPUT) {
      writeGitHubOutputs(env.GITHUB_OUTPUT, {
        verdict: report.overallVerdict,
        'trust-score': String(report.lowestScore),
        'skills-count': String(report.skillsCount),
        'critical-count': String(report.summary.critical),
        'high-count': String(report.summary.high),
        'medium-count': String(report.summary.medium),
        'low-count': String(report.summary.low),
        'info-count': String(report.summary.info),
        'findings-count': String(findingsCount),
        'sarif-file': sarifOutputValue,
        'json-file': jsonOutputValue,
      });
    }

    return shouldFailExit(report, failOn) ? 1 : 0;
  } catch (err) {
    const message = (err as Error).message || String(err);
    errLog(`::error::skillvet action error: ${escapeWorkflowData(message)}`);
    return 2;
  }
}

const isActionEntry = process.argv[1]?.replace(/\\/g, '/').endsWith('/action.js');
if (isActionEntry) {
  process.exit(runAction());
}
