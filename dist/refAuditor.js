import fs from 'node:fs';
import path from 'node:path';
const MD_LINK_RE = /\[[^\]]*\]\(([^)\s]+)\)/g;
const BACKTICK_PATH_RE = /`((?:\.\/)?(?:scripts|references|assets|hooks|examples)\/[A-Za-z0-9_.\-/]+)`/g;
const ASSET_SUBDIRS = ['scripts', 'references', 'assets'];
function isExternalRef(ref) {
    return /^(?:https?:|mailto:|data:|#)/i.test(ref);
}
/**
 * Audits local relative references in SKILL.md and checks for orphaned skill assets.
 */
export function auditSkillReferences(skillDir, markdown) {
    const findings = [];
    const resolvedRoot = path.resolve(skillDir);
    const referencedPaths = new Set();
    const lines = markdown.split(/\r?\n/);
    const verifyRef = (rawRef, lineNumber) => {
        const cleanRef = rawRef.split('#')[0].split('?')[0].trim();
        if (!cleanRef || isExternalRef(cleanRef))
            return;
        const target = path.resolve(resolvedRoot, cleanRef);
        const rel = path.relative(resolvedRoot, target);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
            findings.push({
                ruleId: 'ref/path-traversal',
                category: 'references',
                severity: 'critical',
                file: 'SKILL.md',
                line: lineNumber,
                message: `Local reference "${cleanRef}" escapes the skill directory boundary.`,
                evidence: cleanRef,
            });
            return;
        }
        referencedPaths.add(rel.replace(/\\/g, '/'));
        if (!fs.existsSync(target)) {
            findings.push({
                ruleId: 'ref/broken-local-path',
                category: 'references',
                severity: 'high',
                file: 'SKILL.md',
                line: lineNumber,
                message: `Referenced local file or directory "${cleanRef}" does not exist.`,
                evidence: cleanRef,
            });
        }
    };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const match of line.matchAll(MD_LINK_RE)) {
            verifyRef(match[1], i + 1);
        }
        for (const match of line.matchAll(BACKTICK_PATH_RE)) {
            verifyRef(match[1], i + 1);
        }
    }
    for (const subdir of ASSET_SUBDIRS) {
        const dirPath = path.join(resolvedRoot, subdir);
        if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory())
            continue;
        for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
            if (!entry.isFile())
                continue;
            const relPath = `${subdir}/${entry.name}`;
            if (!referencedPaths.has(relPath) && !referencedPaths.has(subdir)) {
                findings.push({
                    ruleId: 'ref/orphaned-asset',
                    category: 'references',
                    severity: 'info',
                    file: relPath,
                    message: `Asset "${relPath}" is present on disk but not referenced from SKILL.md.`,
                });
            }
        }
    }
    return findings;
}
