import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { listDirectory, resolveDirectory } from "../lib/dirs.ts";
import { loadGraph, toProps } from "../lib/git.ts";
import { assignLanes } from "../lib/layout.ts";

const repo = "/Users/qm965/Desktop/yimu/trace-frontend-pc";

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

test("trace-frontend-pc graph matches the current branch", () => {
  const view = loadGraph(repo, { branches: [], query: "" });
  assert.equal(view.error, "");
  assert.equal(view.repoName, "trace-frontend-pc");
  assert.equal(view.headBranch, "develop");
  assert.ok(view.rows.length >= 10);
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
  execFileSync("mkdir", ["-p", "src", ".git"], { cwd: dir });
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
  execFileSync("git", ["init"], { cwd: dir });
  const view = loadGraph(dir, { branches: [], query: "" });
  assert.equal(view.error, "");
  assert.equal(view.rows.length, 0);
});
