import type { Finding } from './types.js';
/**
 * Audits local relative references in SKILL.md and checks for orphaned skill assets.
 */
export declare function auditSkillReferences(skillDir: string, markdown: string): Finding[];
