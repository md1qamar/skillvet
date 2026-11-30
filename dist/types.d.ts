export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type Verdict = 'PASS' | 'WARN' | 'FAIL';
export interface Finding {
    ruleId: string;
    category: 'security' | 'spec' | 'references' | 'budget';
    severity: Severity;
    file: string;
    line?: number;
    message: string;
    evidence?: string;
}
export interface FrontmatterData {
    name?: string;
    description?: string;
    license?: string;
    allowedTools?: string[];
    rawKeys: string[];
    bodyStartLine: number;
}
export interface TokenMetrics {
    totalLines: number;
    nonEmptyLines: number;
    words: number;
    characters: number;
    estimatedTokens: number;
    codeBlockLines: number;
}
export interface SkillReport {
    skillDir: string;
    skillName: string;
    verdict: Verdict;
    trustScore: number;
    frontmatter: FrontmatterData | null;
    tokenMetrics: TokenMetrics;
    findings: Finding[];
}
export interface TreeReport {
    rootPath: string;
    scannedAt: string;
    skillsCount: number;
    overallVerdict: Verdict;
    lowestScore: number;
    summary: Record<Severity, number>;
    skills: SkillReport[];
}
export type OutputFormat = 'text' | 'json' | 'sarif';
export interface VetCliOptions {
    targetPath: string;
    format: OutputFormat;
    failOn: Exclude<Severity, 'low' | 'info'> | 'none';
    quiet: boolean;
}
