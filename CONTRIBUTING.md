# Contributing

Thanks for taking a look at pi-web-git-graph. Issues and pull requests are welcome.

## Getting started

```bash
git clone https://github.com/qm965/pi-web-git-graph.git
cd pi-web-git-graph
npm test
pi install ./pi-web-git-graph
```

The panel UI needs [Pi Web](https://github.com/agegr/pi-web) (`npx @agegr/pi-web@latest`); without it only the terminal text fallback is shown.

There are no runtime or dev dependencies to install — the extension uses only Node built-ins and the `git` CLI.

## Guidelines

- Keep the extension dependency-free unless there is a strong reason; Pi loads it directly as TypeScript/ESM.
- Run `npm test` before opening a PR. Add a test when fixing a bug or changing graph logic.
- Tests must not reference local machine paths; build fixtures in a temp directory instead.
- Use `execFile`/`execFileSync` with argument arrays when calling `git` — never build shell strings from user input.
- UI text is Chinese; keep wording short and consistent with the existing panel.

## Reporting bugs

Please include:

- Pi version and OS
- Steps to reproduce
- What you expected and what happened
- Any error text shown in the panel

## Commits and releases

- Commit messages follow `type: summary` (`feat:`, `fix:`, `docs:`, `chore:` …).
- Releases are cut by bumping `version` in `package.json`, updating `CHANGELOG.md`, then pushing a `vX.Y.Z` tag; the Publish workflow checks the tag against `package.json` and runs `npm publish`.
- Publishing needs either an `NPM_TOKEN` repository secret or npm trusted publishing configured for this repo on npmjs.com (the workflow already requests `id-token: write` for provenance).
