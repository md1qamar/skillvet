import type { Finding, FrontmatterData } from './types.js';
/**
 * Parses YAML frontmatter at the top of SKILL.md without external dependencies.
 */
export declare function parseFrontmatter(markdown: string): {
    data: FrontmatterData | null;
    body: string;
    findings: Finding[];
};
/**
 * Validates parsed SKILL.md frontmatter against the Agent Skills open standard.
 */
export declare function lintFrontmatter(data: FrontmatterData | null, skillDir: string): Finding[];
