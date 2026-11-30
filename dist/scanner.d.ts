import type { SkillReport, TreeReport } from './types.js';
/**
 * Recursively discovers directories containing a SKILL.md file.
 */
export declare function discoverSkillDirs(rootPath: string): string[];
/**
 * Runs all security, spec, reference, and token-budget checks on one skill folder.
 */
export declare function vetSkillDirectory(skillDir: string): SkillReport;
/**
 * Discovers and vets all skill bundles under a repository or skills root.
 */
export declare function vetSkillTree(rootPath: string): TreeReport;
/**
 * Evaluates whether any finding meets or exceeds the configured fail-on threshold.
 */
export declare function shouldFailExit(report: TreeReport, failOn: 'critical' | 'high' | 'medium' | 'none'): boolean;
