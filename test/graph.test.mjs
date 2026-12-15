import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { listDirectory, resolveDirectory } from "../lib/dirs.ts";
import { checkout, checkoutRemote, createBranch, loadGraph, mergeBranch, toProps } from "../lib/git.ts";
import { assignLanes } from "../lib/layout.ts";

function run(cwd, args, env = {}) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      GIT_TERMINAL_PROMPT: "0",
      ...env,
    },
  }).trim();
}

function commit(repo, message, date) {
  run(repo, ["commit", "--allow-empty", "-m", message], {
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
  });
}

// 临时仓库：develop 上有一个合并提交，另有 feature 分支和 origin/release/1.0.5 远程引用。
function fixtureRepo() {
  const repo = mkdtempSync(path.join(tmpdir(), "pi-git-graph-repo-"));
  run(repo, ["init", "-q", "-b", "develop"]);
  commit(repo, "chore: init", "2024-01-01T10:00:00Z");
  run(repo, ["checkout", "-q", "-b", "feature"]);
  commit(repo, "fix: timestamp parse", "2024-01-02T10:00:00Z");
  run(repo, ["checkout", "-q", "develop"]);
  commit(repo, "docs: readme", "2024-01-03T10:00:00Z");
  run(repo, ["merge", "--no-ff", "-q", "feature", "-m", "merge: feature"], {
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
    GIT_AUTHOR_DATE: "2024-01-04T10:00:00Z",
    GIT_COMMITTER_DATE: "2024-01-04T10:00:00Z",
  });
  run(repo, ["update-ref", "refs/remotes/origin/release/1.0.5", "HEAD"]);
  run(repo, ["config", "remote.origin.url", "https://example.com/pi-git-graph-fixture.git"]);
  return repo;
}

const repo = fixtureRepo();

test("a merge keeps the first parent in the same column", () => {
  const lanes = assignLanes([
    { hash: "A", parents: ["B", "C"] },
    { hash: "B", parents: ["D"] },
    { hash: "C", parents: ["D"] },
    { hash: "D", parents: [] },
  ]);
  assert.equal(lanes[0].col, 0);
  assert.deepEqual(lanes[0].parentCols, [0, 1]);
  assert.equal(lanes[1].col, 0);
  assert.equal(lanes[2].col, 1);
  assert.equal(lanes[3].col, 0);
});

test("linear history stays on one column", () => {
  const lanes = assignLanes([
    { hash: "A", parents: ["B"] },
    { hash: "B", parents: ["C"] },
    { hash: "C", parents: [] },
  ]);
  assert.deepEqual(lanes.map((lane) => lane.col), [0, 0, 0]);
});

test("fixture graph matches the current branch", () => {
  const view = loadGraph(repo, { branches: [], query: "" });
  assert.equal(view.error, "");
  assert.equal(view.repoName, path.basename(repo));
  assert.equal(view.headBranch, "develop");
  assert.equal(view.rows.length, 4);
  const head = view.rows.find((row) => row.head);
  assert.ok(head);
  assert.ok(head.labels.some((label) => label.text === "develop" && label.kind === "local"));
  assert.equal(head.col, 0);
  const props = toProps(view);
  assert.ok(JSON.stringify(props).length < 56000);
  assert.equal(props.rows[0].hash, head.hash);
});

test("search and a missing folder do not throw", () => {
  const found = loadGraph(repo, { branches: [], query: "timestamp" });
  assert.equal(found.error, "");
  assert.ok(found.rows.some((row) => /timestamp/i.test(row.subject)));

  const missing = loadGraph(path.join(repo, "does-not-exist-git-graph"), { branches: [], query: "" });
  assert.match(missing.error, /不是 Git 仓库/);
});

test("directory listing starts at the current folder", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pi-git-graph-"));
  mkdirSync(path.join(dir, "src"));
  mkdirSync(path.join(dir, ".git"));
  const listed = await listDirectory(dir);
  assert.equal(await resolveDirectory(dir), listed.path);
  assert.deepEqual(listed.directories.map((item) => item.name), [".git", "src"]);
  const props = toProps({ ...loadGraph(dir, { branches: [], query: "" }), browser: listed });
  assert.equal(props.cwd, dir);
  assert.equal(props.browser.path, listed.path);
  assert.equal(props.browser.directories.length, 2);
});

test("branches list local and remote refs and can be multi-selected", () => {
  const all = loadGraph(repo, { branches: [], query: "" });
  assert.equal(all.error, "");
  const names = all.branches.map((item) => item.name);
  assert.ok(all.branches.some((item) => item.local));
  assert.ok(all.branches.some((item) => !item.local));
  assert.ok(names.includes("develop"));

  const picked = loadGraph(repo, { branches: ["develop", "origin/release/1.0.5"], query: "" });
  assert.equal(picked.error, "");
  assert.ok(picked.rows.length > 0);
  assert.ok(picked.rows.some((row) => row.head));

  const onlyRemote = loadGraph(repo, { branches: ["origin/release/1.0.5"], query: "" });
  assert.equal(onlyRemote.error, "");
  assert.ok(onlyRemote.rows.length > 0);
  assert.ok(onlyRemote.rows.length <= all.rows.length);

  const props = toProps(picked);
  assert.deepEqual(props.selectedBranches, ["develop", "origin/release/1.0.5"]);
});

test("dates use YYYY/MM/DD HH:mm:ss", () => {
  const view = loadGraph(repo, { branches: [], query: "" });
  assert.ok(view.rows.length > 0);
  for (const row of view.rows.slice(0, 5)) {
    assert.match(row.date, /^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}$/);
  }
});

test("an empty repository has no rows", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pi-git-graph-"));
  run(dir, ["init", "-q"]);
  const view = loadGraph(dir, { branches: [], query: "" });
  assert.equal(view.error, "");
  assert.equal(view.rows.length, 0);
});

test("switching branches and merging them updates the graph", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pi-git-graph-"));
  run(dir, ["init", "-q", "-b", "main"]);
  commit(dir, "chore: init", "2024-01-01T10:00:00Z");
  createBranch(dir, "feature", "HEAD");
  checkout(dir, "feature", "branch");
  commit(dir, "feat: work", "2024-01-02T10:00:00Z");
  assert.equal(loadGraph(dir, { branches: [], query: "" }).headBranch, "feature");

  checkout(dir, "main", "branch");
  assert.equal(loadGraph(dir, { branches: [], query: "" }).headBranch, "main");

  const output = mergeBranch(dir, "feature");
  assert.ok(!/already up[ -]to[ -]date/i.test(output));
  const merged = loadGraph(dir, { branches: [], query: "" });
  assert.equal(merged.headBranch, "main");
  const head = merged.rows.find((row) => row.head);
  assert.ok(head);
  assert.ok(head.parents === undefined || head.parentCols.length === 2);
  assert.ok(merged.rows.some((row) => /feat: work/.test(row.subject)));

  assert.match(mergeBranch(dir, "feature"), /Already up[ -]to[ -]date/i);
});

test("a conflicting merge reports the conflict and leaves MERGE_HEAD", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pi-git-graph-"));
  run(dir, ["init", "-q", "-b", "main"]);
  writeFileSync(path.join(dir, "a.txt"), "base\n");
  run(dir, ["add", "a.txt"]);
  commit(dir, "chore: base", "2024-01-01T10:00:00Z");
  createBranch(dir, "feature", "HEAD");
  checkout(dir, "feature", "branch");
  writeFileSync(path.join(dir, "a.txt"), "feature\n");
  run(dir, ["add", "a.txt"]);
  commit(dir, "feat: change", "2024-01-02T10:00:00Z");
  checkout(dir, "main", "branch");
  writeFileSync(path.join(dir, "a.txt"), "main\n");
  run(dir, ["add", "a.txt"]);
  commit(dir, "fix: change", "2024-01-03T10:00:00Z");

  assert.throws(() => mergeBranch(dir, "feature"), (error) => {
    assert.match(error.message, /CONFLICT/);
    assert.match(error.message, /git merge --abort/);
    return true;
  });
  assert.ok(run(dir, ["rev-parse", "-q", "--verify", "MERGE_HEAD"]));
});

test("a remote branch checks out as a new local branch, or pulls into an existing one", () => {
  const origin = mkdtempSync(path.join(tmpdir(), "pi-git-graph-"));
  run(origin, ["init", "-q", "-b", "main"]);
  commit(origin, "base", "2024-01-01T10:00:00Z");
  const local = mkdtempSync(path.join(tmpdir(), "pi-git-graph-"));
  run(local, ["clone", "-q", origin, "."]);
  run(origin, ["checkout", "-q", "-b", "release/1.0.5"]);
  commit(origin, "feat: remote", "2024-01-02T10:00:00Z");
  run(local, ["fetch", "-q", "origin"]);

  const names = loadGraph(local, { branches: [], query: "" }).remoteNames;
  checkoutRemote(local, "release/1.0.5", "origin/release/1.0.5", names, false);
  const created = loadGraph(local, { branches: [], query: "" });
  assert.equal(created.headBranch, "release/1.0.5");
  assert.equal(run(local, ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]), "origin/release/1.0.5");
  const tracked = created.rows.find((row) => row.head)?.labels.find((label) => label.kind === "remote");
  assert.equal(tracked?.ref, "origin/release/1.0.5");

  checkout(local, "main", "branch");
  commit(origin, "feat: ahead", "2024-01-03T10:00:00Z");
  run(local, ["fetch", "-q", "origin"]);
  const pulled = checkoutRemote(local, "release/1.0.5", "origin/release/1.0.5", names, true);
  assert.match(pulled, /Fast-forward|Updating/);
  const synced = loadGraph(local, { branches: [], query: "" });
  assert.equal(synced.headBranch, "release/1.0.5");
  assert.ok(synced.rows.some((row) => /feat: ahead/.test(row.subject)));

  assert.throws(() => checkoutRemote(local, "main", "origin/main", names, false), /already exists/);
});
