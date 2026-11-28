# CLAUDE.md — sepa-lastschrift

> Workspace-wide conventions (language, git, build, architecture, testing, collaboration):
> [`c:\skripte\private\general stuff\CLAUDE.md`](../../private/general%20stuff/CLAUDE.md)

Pure TypeScript library without runtime dependencies: pain.008 files, SEPA character set, TARGET bank days, run checks, IBAN/BIC/mandate reference/creditor id checks.

## Key rules

- **Public repo (AGPLv3 + commercial)**: only invented data; no real names, no private project names,
  in files and in git history.
- Nothing is published to npm or tagged without Tobias' OK.
- Consumers pin a commit; `prepare` builds `dist/`. Relative imports carry the `.ts` extension.

## Project Directory

| File/Folder                             | Purpose                                             |
| --------------------------------------- | --------------------------------------------------- |
| `src/index.ts`                          | Public entry                                        |
| `src/`                                  | Pure logic, no UI, no IO                            |
| `tests/`                                | Vitest                                              |
| `scripts/fix-declarations.mjs`          | Rewrites `.ts` imports in the emitted `.d.ts` files |
| `manual_tests/`, `FEATURES_REQUIRED.md` | Hand tests, critical paths                          |
| `README.md`                             | Usage and limits                                    |
| `docs/`                                 | Open work orders (German)                           |

## Tests

```bash
npm install
npm run typecheck
npm test
npm run format:check
npm run build
```

## Known Limitations

- Not reviewed. See also „Limits“ in the README.
- Names and messages are German.
