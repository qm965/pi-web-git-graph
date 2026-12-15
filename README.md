# pi-web-git-graph

[English](./README.md) · [简体中文](./README.zh-CN.md)

A Git commit graph panel for Pi Web, laid out like the VS Code Git Graph: swim lanes, branch labels, dates, authors and short hashes.

## Features

- Commit graph with lanes and labels for local branches, remote branches and tags
- Multi-select branch filter for local and remote refs (`origin/…`), with an in-list name filter; select nothing to show all
- Search in loaded commits by subject, author, hash and branch name, with case sensitivity, regex, and previous / next match navigation
- Drag column edges (Description, Date, Author, Commit) to resize; widths are remembered. Scroll horizontally when the panel is too narrow
- Click the folder name in the header to switch repositories with the same directory picker Pi Web uses; starts at the current directory and shows the graph once a Git repo is selected
- Click a commit to see the changed files
- Checkout a branch or commit, or create a branch from a commit

If a checkout would overwrite uncommitted changes, Git refuses and the error is shown in the panel.

In the terminal, Pi shows a plain-text graph; the full UI is only available in Pi Web.

## Requirements

- Pi, with Pi Web
- Node.js >= 22
- `git` available on `PATH`

## Install

From GitHub:

```bash
pi install git:github.com/qm965/pi-web-git-graph
```

From npm:

```bash
pi install npm:pi-web-git-graph
```

From a local clone:

```bash
git clone https://github.com/qm965/pi-web-git-graph.git
pi install ./pi-web-git-graph
```

Try it without changing your settings:

```bash
pi -e git:github.com/qm965/pi-web-git-graph
```

Reload extensions (or restart Pi) after installing.

## Usage

Run inside a session:

```text
/git-graph
```

The panel opens on the right side of Pi Web. Opening the same folder twice is skipped — close the existing panel first.

## Development

```bash
git clone https://github.com/qm965/pi-web-git-graph.git
cd pi-web-git-graph
npm test
```

Tests build throwaway git repos in a temp directory, so they do not depend on any local project. For local development:

```bash
pi install ./pi-web-git-graph
```

Layout:

```text
extension.ts      command registration, panel state and message handling
lib/git.ts        git calls, commit graph data, panel props
lib/layout.ts     lane assignment
lib/dirs.ts       filesystem helpers for the directory picker
web/graph.js      panel UI
test/             unit tests
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidelines.

## License

[MIT](./LICENSE)
