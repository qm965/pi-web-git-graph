# pi-web-git-graph

[English](./README.md) · [简体中文](./README.zh-CN.md)

A Git commit graph panel for [Pi Web](https://github.com/agegr/pi-web), laid out like the VS Code Git Graph: swim lanes, branch labels, dates, authors and short hashes.

> **Dependency:** the full panel requires [Pi Web](https://github.com/agegr/pi-web) (`@agegr/pi-web`) running on top of [Pi](https://github.com/earendil-works/pi). Without Pi Web, `/git-graph` only prints a plain-text graph in the terminal.

## Features

- Commit graph with lanes and labels for local branches, remote branches and tags
- Multi-select branch filter for local and remote refs (`origin/…`), with an in-list name filter; select nothing to show all
- Search in loaded commits by subject, author, hash and branch name, with case sensitivity, regex, and previous / next match navigation
- Drag column edges (Description, Date, Author, Commit) to resize; widths are remembered. Scroll horizontally when the panel is too narrow
- Click the folder name in the header to switch repositories with the same directory picker Pi Web uses; starts at the current directory and shows the graph once a Git repo is selected
- Click a commit to see the changed files
- Click the current branch name in the header or a local branch label in the graph to switch branches (with confirmation). Click a remote branch label to check it out: if no local branch uses that name, create one that tracks the remote; if it already exists, choose another name, or check out the existing branch and pull. Use the merge button in the branch menu or the commit detail panel to merge a local branch into the current branch
- Checkout a branch or commit, or create a branch from a commit

If a checkout or merge runs into uncommitted changes or conflicts, Git refuses or leaves the merge in progress and the error is shown in the panel.

In the terminal, Pi shows a plain-text graph; the full UI is only available in [Pi Web](https://github.com/agegr/pi-web).

## Requirements

- [Pi](https://github.com/earendil-works/pi)
- [Pi Web](https://github.com/agegr/pi-web) (`@agegr/pi-web`) — required for the panel; tested with Pi Web 0.22.2
- Node.js >= 22
- `git` available on `PATH`

## Install

### 1. Install Pi Web

```bash
npx @agegr/pi-web@latest
```

Or install it globally:

```bash
npm install -g @agegr/pi-web@latest
pi-web
```

See the [Pi Web repo](https://github.com/agegr/pi-web) for options and configuration.

### 2. Install the extension

From GitHub:

```bash
pi install git:github.com/qm965/pi-web-git-graph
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

## How it works

`/git-graph` registers a terminal UI component and claims the Pi Web side panel through the `pi-web/v1/claim-ui` event with `entry: "./web/graph.js"`. All git access happens on the Pi side (`lib/git.ts`), and the panel talks back through message events (filter, refresh, select, checkout, branch, merge, directory picker). If no Pi Web client is attached, the terminal component renders a text fallback graph.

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
docs/             research notes and roadmap
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidelines.

## License

[MIT](./LICENSE)
