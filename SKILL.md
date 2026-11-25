---
name: skillvet
description: Vet third-party SKILL.md agent skill bundles before installing or trusting them. Use when auditing Antigravity, Claude Code, Cursor, or Codex skills for prompt injection, pipe-to-shell RCE, credential harvesting, broken local links, or context-token bloat.
---

# SkillVet Workflow

Run `skillvet` before adding or activating any third-party skill repository so unsafe instructions, hidden Unicode payloads, and broken script references are caught upfront.

## 1. Audit Target Skill Folder or Monorepo

```bash
npx skillvet /path/to/skill-or-repo --fail-on high
```

For machine-readable results inside an agent session:

```bash
npx skillvet /path/to/skill-or-repo --json
```

## 2. Interpret Findings by Severity

- **Critical / High (`FAIL`)**: Prompt-injection overrides, invisible Unicode directional characters, remote pipe-to-shell RCE commands, OS credential store reads, unbounded wildcard agent permissions, missing frontmatter, or broken local references. Do **not** install without reviewing and removing the unsafe lines.
- **Medium (`WARN`)**: Oversized `SKILL.md` (> 500 lines or > 3,500 tokens) or non-standard naming/descriptions. Move deep reference material out of `SKILL.md` into `references/`.
- **Low / Info**: Orphaned scripts or missing trigger hints in `description`.

## 3. Generate CI SARIF Reports

```bash
npx skillvet . --sarif > skillvet.sarif
```

See [README.md](./README.md) for rule IDs, trust scoring, and programmatic TypeScript usage.
