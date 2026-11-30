import type { Finding, TreeReport, VetCliOptions } from './types.js';
type FailOnThreshold = VetCliOptions['failOn'];
/**
 * Formats a finding as a GitHub Actions workflow annotation command.
 */
export declare function formatWorkflowAnnotation(finding: Finding, skillName: string, repoRelativeFile: string): string;
/**
 * Formats a Markdown audit report for GITHUB_STEP_SUMMARY.
 */
export declare function formatStepSummary(report: TreeReport, failOn: FailOnThreshold, workspaceRoot: string): string;
/**
 * Executes SkillVet in GitHub Actions mode, writing outputs, annotations, and step summary.
 */
export declare function runAction(env?: Record<string, string | undefined>, cwd?: string, log?: (msg: string) => void, errLog?: (msg: string) => void): number;
export {};
