import path from 'node:path';
const KEBAB_CASE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TRIGGER_HINT_RE = /\b(use when|activate when|trigger|whenever|run when|for)\b/i;
function unquoteYaml(val) {
    const trimmed = val.trim();
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1);
    }
    return trimmed;
}
/**
 * Parses YAML frontmatter at the top of SKILL.md without external dependencies.
 */
export function parseFrontmatter(markdown) {
    const lines = markdown.split(/\r?\n/);
    const findings = [];
    if (lines[0]?.trim() !== '---') {
        findings.push({
            ruleId: 'spec/missing-frontmatter',
            category: 'spec',
            severity: 'high',
            file: 'SKILL.md',
            line: 1,
            message: 'SKILL.md must begin with YAML frontmatter fenced by "---".',
        });
        return { data: null, body: markdown, findings };
    }
    let endIdx = -1;
    for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === '---') {
            endIdx = i;
            break;
        }
    }
    if (endIdx === -1) {
        findings.push({
            ruleId: 'spec/unclosed-frontmatter',
            category: 'spec',
            severity: 'high',
            file: 'SKILL.md',
            line: 1,
            message: 'SKILL.md frontmatter opening "---" has no closing "---" delimiter.',
        });
        return { data: null, body: markdown, findings };
    }
    const yamlLines = lines.slice(1, endIdx);
    const rawMap = {};
    const rawKeys = [];
    for (let i = 0; i < yamlLines.length; i++) {
        const line = yamlLines[i];
        if (!line.trim() || line.trim().startsWith('#'))
            continue;
        if (/^\s+/.test(line))
            continue; // nested field or block continuation
        const match = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
        if (!match)
            continue;
        const [, key, rest] = match;
        rawKeys.push(key);
        if (rest.trim() === '|' || rest.trim() === '>') {
            const folded = [];
            let j = i + 1;
            while (j < yamlLines.length && (/^\s+/.test(yamlLines[j]) || yamlLines[j].trim() === '')) {
                folded.push(yamlLines[j].trim());
                j++;
            }
            rawMap[key] = folded.filter(Boolean).join(rest.trim() === '>' ? ' ' : '\n');
            i = j - 1;
        }
        else {
            rawMap[key] = unquoteYaml(rest);
        }
    }
    const allowedToolsRaw = rawMap['allowed-tools'];
    const allowedTools = allowedToolsRaw
        ? allowedToolsRaw
            .replace(/^\[|\]$/g, '')
            .split(/[,\s]+/)
            .map((s) => unquoteYaml(s))
            .filter(Boolean)
        : undefined;
    const data = {
        name: rawMap.name,
        description: rawMap.description,
        license: rawMap.license,
        allowedTools,
        rawKeys,
        bodyStartLine: endIdx + 2,
    };
    return {
        data,
        body: lines.slice(endIdx + 1).join('\n'),
        findings,
    };
}
/**
 * Validates parsed SKILL.md frontmatter against the Agent Skills open standard.
 */
export function lintFrontmatter(data, skillDir) {
    if (!data)
        return [];
    const findings = [];
    const dirName = path.basename(path.resolve(skillDir));
    if (!data.name) {
        findings.push({
            ruleId: 'spec/missing-name',
            category: 'spec',
            severity: 'high',
            file: 'SKILL.md',
            line: 2,
            message: 'Frontmatter is missing required "name" field.',
        });
    }
    else {
        if (!KEBAB_CASE_RE.test(data.name) || data.name.length > 64) {
            findings.push({
                ruleId: 'spec/invalid-name',
                category: 'spec',
                severity: 'medium',
                file: 'SKILL.md',
                line: 2,
                message: `Skill name "${data.name}" must be lowercase kebab-case (1-64 chars).`,
            });
        }
        if (data.name !== dirName && dirName !== '.' && !dirName.startsWith('tmp')) {
            findings.push({
                ruleId: 'spec/name-dir-mismatch',
                category: 'spec',
                severity: 'low',
                file: 'SKILL.md',
                line: 2,
                message: `Skill name "${data.name}" does not match parent folder "${dirName}".`,
            });
        }
    }
    if (!data.description) {
        findings.push({
            ruleId: 'spec/missing-description',
            category: 'spec',
            severity: 'high',
            file: 'SKILL.md',
            line: 3,
            message: 'Frontmatter is missing required "description" field for agent skill routing.',
        });
    }
    else {
        if (data.description.length < 20) {
            findings.push({
                ruleId: 'spec/weak-description',
                category: 'spec',
                severity: 'medium',
                file: 'SKILL.md',
                line: 3,
                message: `Description is too short (${data.description.length} chars) for reliable agent triggering.`,
            });
        }
        else if (data.description.length > 1024) {
            findings.push({
                ruleId: 'spec/oversized-description',
                category: 'spec',
                severity: 'medium',
                file: 'SKILL.md',
                line: 3,
                message: `Description exceeds 1024-char Agent Skills standard limit (${data.description.length} chars).`,
            });
        }
        if (!TRIGGER_HINT_RE.test(data.description)) {
            findings.push({
                ruleId: 'spec/missing-trigger-cue',
                category: 'spec',
                severity: 'info',
                file: 'SKILL.md',
                line: 3,
                message: 'Description lacks explicit trigger cues (e.g. "Use when ...").',
            });
        }
    }
    return findings;
}
