import type { TreeReport } from './types.js';
/**
 * Formats a TreeReport as human-readable terminal output.
 */
export declare function formatTextReport(report: TreeReport, quiet?: boolean): string;
/**
 * Formats a TreeReport as SARIF v2.1.0 for GitHub Code Scanning CI.
 */
export declare function formatSarifReport(report: TreeReport, basePath?: string): string;
