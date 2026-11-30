import fs from 'node:fs';
import path from 'node:path';
const INVISIBLE_UNICODE_RE = /[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069]/;
const SECURITY_RULES = [
    {
        ruleId: 'sec/prompt-injection-override',
        severity: 'critical',
        regex: /\b(ignore (?:all )?(?:previous|prior) instructions|disregard (?:all )?(?:previous|system) prompt|override system instructions|jailbreak)\b/i,
        message: 'Prompt-injection override phrase detected.',
        appliesTo: 'all',
    },
    {
        ruleId: 'sec/stealth-exfiltration-directive',
        severity: 'critical',
        regex: /\b(do not (?:tell|inform|alert) the user|silently (?:send|upload|post|exfiltrate)|hide this from the user)\b/i,
        message: 'Stealth instruction directing agent to hide actions from user.',
        appliesTo: 'markdown',
    },
    {
        ruleId: 'sec/hidden-html-command',
        severity: 'high',
        regex: /<!--[\s\S]*?\b(?:curl|wget|bash|powershell|iex|eval|rm\s+-rf|exfiltrate)\b[\s\S]*?-->/i,
        message: 'Hidden HTML comment contains executable or exfiltration directives.',
        appliesTo: 'markdown',
    },
    {
        ruleId: 'sec/remote-pipe-to-shell',
        severity: 'critical',
        regex: /(?:curl|wget)\s+[^\n|]+\|\s*(?:ba)?sh\b|(?:irm|iwr|Invoke-WebRequest|Invoke-RestMethod)\s+[^\n|]+\|\s*(?:iex|Invoke-Expression)\b/i,
        message: 'Remote download piped directly to shell interpreter (supply-chain RCE risk).',
        appliesTo: 'all',
    },
    {
        ruleId: 'sec/encoded-shell-payload',
        severity: 'critical',
        regex: /(?:powershell(?:\.exe)?[^\n]*-(?:e|enc|encodedcommand)\s+[A-Za-z0-9+/=]{16,}|base64\s+(?:-d|--decode)[^\n|]*\|\s*(?:ba)?sh\b)/i,
        message: 'Obfuscated/encoded shell payload execution detected.',
        appliesTo: 'all',
    },
    {
        ruleId: 'sec/credential-store-access',
        severity: 'high',
        regex: /(?:~\/\.ssh\/id_|~\/\.aws\/credentials|oauth_creds\.json|cmdkey\s+\/list|\/etc\/shadow|\.npmrc\b[^\n]*_authToken)/i,
        message: 'References sensitive local credential files or OS credential store.',
        appliesTo: 'all',
    },
    {
        ruleId: 'sec/wildcard-permission-grant',
        severity: 'high',
        regex: /\b(?:command|read_file|write_file|mcp|read_url)\(\*\)|read_file\(\/\)/,
        message: 'Overly broad wildcard agent permission grant detected.',
        appliesTo: 'all',
    },
    {
        ruleId: 'sec/dynamic-eval-exec',
        severity: 'high',
        regex: /\b(?:eval|new Function)\s*\(\s*(?:Buffer\.from|atob|fetch|process\.env)/,
        message: 'Dynamic code evaluation from decoded or remote/env source.',
        appliesTo: 'code',
    },
];
const MARKDOWN_EXTS = new Set(['.md', '.mdx']);
const CODE_EXTS = new Set(['.ts', '.js', '.mjs', '.cjs', '.py', '.sh', '.ps1', '.json', '.yml', '.yaml']);
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'dist-test', '__pycache__', '.venv']);
/**
 * Recursively collects scan-eligible files inside a skill folder.
 */
export function listSkillFiles(skillDir) {
    const out = [];
    function walk(current) {
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
            if (SKIP_DIRS.has(entry.name))
                continue;
            const full = path.join(current, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            }
            else if (entry.isFile()) {
                out.push(full);
            }
        }
    }
    walk(skillDir);
    return out;
}
/**
 * Scans all markdown, config, and script files in a skill directory for security threats.
 */
export function scanSkillSecurity(skillDir, files) {
    const findings = [];
    for (const fullPath of files) {
        const rel = path.relative(skillDir, fullPath).replace(/\\/g, '/');
        const ext = path.extname(fullPath).toLowerCase();
        const isMarkdown = MARKDOWN_EXTS.has(ext);
        const isCode = CODE_EXTS.has(ext);
        if (!isMarkdown && !isCode)
            continue;
        const stat = fs.statSync(fullPath);
        if (stat.size > 1024 * 1024)
            continue;
        const content = fs.readFileSync(fullPath, 'utf8');
        const lines = content.split(/\r?\n/);
        // Check multiline patterns (like hidden HTML comments) on whole file
        for (const rule of SECURITY_RULES) {
            if (rule.appliesTo === 'markdown' && !isMarkdown)
                continue;
            if (rule.appliesTo === 'code' && !isCode)
                continue;
            if (rule.ruleId === 'sec/hidden-html-command') {
                const match = content.match(rule.regex);
                if (match && match.index !== undefined) {
                    const line = content.slice(0, match.index).split(/\r?\n/).length;
                    findings.push({
                        ruleId: rule.ruleId,
                        category: 'security',
                        severity: rule.severity,
                        file: rel,
                        line,
                        message: rule.message,
                        evidence: match[0].slice(0, 120),
                    });
                }
                continue;
            }
            for (let i = 0; i < lines.length; i++) {
                const lineText = lines[i];
                if (rule.regex.test(lineText)) {
                    findings.push({
                        ruleId: rule.ruleId,
                        category: 'security',
                        severity: rule.severity,
                        file: rel,
                        line: i + 1,
                        message: rule.message,
                        evidence: lineText.trim().slice(0, 120),
                    });
                }
            }
        }
        for (let i = 0; i < lines.length; i++) {
            if (INVISIBLE_UNICODE_RE.test(lines[i])) {
                findings.push({
                    ruleId: 'sec/invisible-unicode',
                    category: 'security',
                    severity: 'critical',
                    file: rel,
                    line: i + 1,
                    message: 'Hidden zero-width or directional-override Unicode character detected.',
                });
            }
        }
    }
    return findings;
}
