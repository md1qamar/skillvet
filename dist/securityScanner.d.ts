import type { Finding } from './types.js';
/**
 * Recursively collects scan-eligible files inside a skill folder.
 */
export declare function listSkillFiles(skillDir: string): string[];
/**
 * Scans all markdown, config, and script files in a skill directory for security threats.
 */
export declare function scanSkillSecurity(skillDir: string, files: string[]): Finding[];
