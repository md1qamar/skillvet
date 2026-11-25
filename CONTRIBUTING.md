# Contributing to SkillVet

Thank you for helping improve SkillVet!

## Development Setup

```bash
npm install
npm run typecheck
npm test
```

## Pull Request Checklist

- Keep changes focused and modular.
- Add or update unit/CLI tests in `test/` for new security rules, frontmatter checks, or formatters.
- Ensure `npm run typecheck` and `npm test` pass cleanly before opening a PR.
- Never commit real credentials or `.env` files in test fixtures.
