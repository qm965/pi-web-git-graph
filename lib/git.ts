import { execFileSync } from "node:child_process";
import path from "node:path";
import { pickerProps } from "./dirs.ts";
import { assignLanes } from "./layout.ts";

const LOG_LIMIT = 180;
const MAX_SELECTED_REFS = 100;

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 8 * 1024 * 1024,
    timeout: 20000,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GIT_OPTIONAL_LOCKS: "0",
    },
  });
}

function gitOk(cwd, args) {
  try {
    return git(cwd, args).trim();
  } catch (error) {
    const stderr = `${error.stderr || ""}\n${error.message || ""}`;
    const cleaned = stderr.replace(/^Command failed:.*\n?/m, "").trim();
    const failure = new Error(cleaned.split("\n").filter(Boolean).slice(-3).join("\n") || "git 命令失败");
    failure.code = error.status;
    throw failure;
  }
}

export function emptyFilters() {
  return { branches: [], query: "" };
}

export function emptyView(cwd) {
  return {
    cwd,
    repoName: path.basename(cwd),
    error: "",
    notice: "",
    filters: emptyFilters(),
    branches: [],
    remoteNames: [],
    headBranch: "",
    headHash: "",
    rows: [],
    truncated: false,
    selected: null,
  };
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function formatDate(unix) {
  const date = new Date(Number(unix) * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function parseDecorations(raw) {
  if (!raw) return [];
  const items = [];
  for (const part of raw.split(",")) {
    const text = part.trim();
    if (!text) continue;
    if (text.startsWith("HEAD -> ")) {
      items.push({ name: "HEAD", kind: "head" });
      const branch = text.slice("HEAD -> ".length).trim();
      if (branch) items.push({ name: branch, kind: "local" });
    } else if (text.startsWith("tag: ")) {
      items.push({ name: text.slice(5).trim(), kind: "tag" });
    } else {
      items.push({ name: text, kind: "ref" });
    }
  }
  return items;
}

function classify(items, remoteNames) {
  return items.map((item) => {
    if (item.kind !== "ref") return item;
    const remote = remoteNames.find((name) => item.name === name || item.name.startsWith(`${name}/`));
    return remote ? { ...item, kind: "remote" } : { ...item, kind: "local" };
  });
}

function compactLabels(items, remoteNames) {
  const locals = items.filter((item) => item.kind === "local" || item.kind === "head");
  const remotes = items.filter((item) => item.kind === "remote");
  const tags = items.filter((item) => item.kind === "tag");
  const used = new Set();
  const labels = [];

  for (const local of locals) {
    if (local.kind === "head") continue;
    labels.push({ text: local.name, kind: "local" });
    for (const remote of remoteNames) {
      const full = `${remote}/${local.name}`;
      if (remotes.some((item) => item.name === full)) {
        labels.push({ text: remote, kind: "remote", ref: full });
        used.add(full);
      }
    }
  }

  for (const remote of remotes) {
    if (!used.has(remote.name)) labels.push({ text: remote.name, kind: "remote", ref: remote.name });
  }
  for (const tag of tags) labels.push({ text: tag.name, kind: "tag" });
  return labels;
}

function isRepo(cwd) {
  try {
    return git(cwd, ["rev-parse", "--is-inside-work-tree"]).trim() === "true";
  } catch {
    return false;
  }
}

function readRefs(cwd) {
  const raw = gitOk(cwd, [
    "for-each-ref",
    "--format=%(refname)%09%(refname:short)%09%(objectname)%09%(HEAD)",
    "refs/heads",
    "refs/remotes",
  ]);
  if (!raw) return [];
  const refs = raw
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [full, name, hash, head] = line.split("\t");
      return {
        name,
        full,
        hash,
        local: String(full || "").startsWith("refs/heads/"),
        current: head === "*",
      };
    })
    .filter((ref) => ref.name);
  const locals = refs.filter((ref) => ref.local).sort((left, right) => left.name.localeCompare(right.name));
  const remotes = refs.filter((ref) => !ref.local).sort((left, right) => left.name.localeCompare(right.name));
  return locals.concat(remotes);
}

function readRemotes(cwd) {
  const raw = gitOk(cwd, ["remote"]);
  return raw ? raw.split("\n").filter(Boolean) : [];
}

export function loadGraph(cwd, filters) {
  const view = emptyView(cwd);
  view.filters = { ...emptyFilters(), ...filters, query: String(filters.query || "").slice(0, 200) };
  if (!isRepo(cwd)) {
    view.error = "当前目录不是 Git 仓库。";
    return view;
  }

  const top = gitOk(cwd, ["rev-parse", "--show-toplevel"]);
  view.repoName = path.basename(top);
  view.remoteNames = readRemotes(cwd);
  view.branches = readRefs(cwd);
  view.headBranch = view.branches.find((branch) => branch.local && branch.current)?.name || "";
  try {
    view.headHash = gitOk(cwd, ["rev-parse", "HEAD"]);
  } catch {
    view.headHash = "";
  }

  const args = [
    "log",
    "--date-order",
    "--decorate=short",
    `-n`,
    String(LOG_LIMIT),
    "--format=%H%x1f%P%x1f%an%x1f%at%x1f%D%x1f%s",
  ];
  const selectedRefs = (view.filters.branches || []).filter((name) =>
    view.branches.some((branch) => branch.name === name),
  );
  if (selectedRefs.length) args.push(...selectedRefs);
  else args.push("--branches", "--remotes");
  if (view.filters.query) {
    args.push("-i", "--fixed-strings", `--grep=${view.filters.query}`);
  }

  let raw = "";
  try {
    raw = git(cwd, args);
  } catch (error) {
    const stderr = `${error.stderr || ""}`;
    if (/does not have any commits yet|your current branch .* does not have any commits/i.test(stderr)) {
      return view;
    }
    if (error.status === 0 || raw) {
      raw = error.stdout || "";
    } else {
      view.error = String(stderr || error.message || "git log 失败").trim().split("\n").slice(-3).join("\n");
      return view;
    }
  }

  const commits = raw.split("\n").filter(Boolean).map((line) => {
    const [hash, parents, author, at, decorations, subject] = line.split("\x1f");
    return {
      hash,
      parents: parents ? parents.split(" ").filter(Boolean) : [],
      subject: subject || "",
      author: author || "",
      date: formatDate(at),
      decorations,
    };
  });

  const lanes = assignLanes(commits.map((commit) => ({ hash: commit.hash, parents: commit.parents })));
  const index = new Map(commits.map((commit, i) => [commit.hash, i]));
  view.rows = commits.map((commit, i) => ({
    hash: commit.hash,
    subject: commit.subject,
    author: commit.author,
    date: commit.date,
    head: commit.hash === view.headHash,
    col: lanes[i].col,
    parentCols: lanes[i].parentCols,
    parentRows: commit.parents.map((parent) => (index.has(parent) ? index.get(parent) : -1)),
    labels: compactLabels(classify(parseDecorations(commit.decorations), view.remoteNames), view.remoteNames),
  }));
  view.truncated = commits.length >= LOG_LIMIT;
  return view;
}

export function loadDetail(cwd, hash) {
  if (!/^[0-9a-f]{7,40}$/i.test(hash)) throw new Error("提交哈希不合法。");
  const meta = gitOk(cwd, ["show", "-s", `--format=%H%x1f%an%x1f%at%x1f%s%x1f%b`, hash]);
  const [full, author, at, subject, body = ""] = meta.split("\x1f");
  let files = [];
  try {
    const listed = git(cwd, ["diff-tree", "--no-commit-id", "--name-status", "-r", "-M", full]).trim();
    files = listed
      ? listed.split("\n").filter(Boolean).slice(0, 40).map((line) => {
          const [status, ...rest] = line.split("\t");
          return { status, path: rest.join("\t") };
        })
      : [];
  } catch {
    files = [];
  }
  return {
    hash: full,
    subject: subject || "",
    body: body.trim().slice(0, 800),
    author: author || "",
    date: formatDate(at),
    files,
  };
}

function assertRef(ref) {
  if (!ref || ref.startsWith("-") || /[\0\s]/.test(ref)) throw new Error("引用不合法。");
}

export function checkout(cwd, ref, kind) {
  assertRef(ref);
  if (kind === "hash") {
    gitOk(cwd, ["checkout", "--detach", ref]);
    return;
  }
  gitOk(cwd, ["checkout", ref]);
}

const BRANCH_NAME = /^(?!.*\.\.)(?!.*@\{)(?![-/])(?!.*[./]$)[A-Za-z0-9._/-]+$/;

function assertBranchName(name) {
  if (!BRANCH_NAME.test(name)) {
    throw new Error("分支名不合法。只能包含字母、数字、点、下划线、斜线和横线。");
  }
}

function summarizeGitError(cwd, error, markerRef, hint) {
  const lines = `${error.stdout || ""}\n${error.stderr || ""}`
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const important = lines.filter((line) => /^(CONFLICT|Auto-merging|error:|fatal:|hint:)/.test(line));
  const summary = (important.length ? important : lines.slice(-3)).slice(0, 6).join("\n");
  let inProgress = false;
  if (markerRef) {
    try {
      gitOk(cwd, ["rev-parse", "-q", "--verify", markerRef]);
      inProgress = true;
    } catch {
      inProgress = false;
    }
  }
  const suffix = inProgress && hint ? `\n${hint}` : "";
  throw new Error(`${summary || "git 命令失败"}${suffix}`);
}

export function splitRemoteRef(remoteRef, remoteNames) {
  assertRef(remoteRef);
  const remote = [...remoteNames]
    .filter(Boolean)
    .sort((left, right) => right.length - left.length)
    .find((name) => remoteRef.startsWith(`${name}/`) && remoteRef.length > name.length + 1);
  if (!remote) throw new Error("远程分支不合法。");
  return { remote, branch: remoteRef.slice(remote.length + 1) };
}

export function createBranch(cwd, name, hash) {
  assertBranchName(name);
  assertRef(hash);
  gitOk(cwd, ["branch", name, hash]);
}

export function checkoutRemote(cwd, name, remoteRef, remoteNames, pull) {
  assertBranchName(name);
  const { remote, branch } = splitRemoteRef(remoteRef, remoteNames);
  if (pull) {
    gitOk(cwd, ["checkout", name]);
    let output = "";
    try {
      output = git(cwd, ["pull", remote, branch]);
    } catch (error) {
      summarizeGitError(cwd, error, "MERGE_HEAD", "拉取存在冲突，请手工解决后提交，或执行 git merge --abort 放弃。");
    }
    return output.trim();
  }
  gitOk(cwd, ["checkout", "-b", name, "--track", remoteRef]);
  return "";
}

export function mergeBranch(cwd, ref) {
  assertRef(ref);
  let output = "";
  try {
    output = git(cwd, ["merge", "--no-edit", ref]);
  } catch (error) {
    summarizeGitError(cwd, error, "MERGE_HEAD", "合并存在冲突，请手工解决后提交，或执行 git merge --abort 放弃合并。");
  }
  return output.trim();
}

export function toProps(view) {
  let count = view.rows.length;
  let props = project(view, count);
  while (JSON.stringify(props).length > 56000 && count > 30) {
    count = Math.floor(count * 0.75);
    props = project(view, count);
    props.truncated = true;
  }
  return props;
}

function project(view, count) {
  const rows = view.rows.slice(0, count).map((row) => ({
    hash: row.hash,
    subject: row.subject,
    author: row.author,
    date: row.date,
    head: row.head,
    col: row.col,
    parentCols: row.parentCols,
    parentRows: row.parentRows.map((index) => (index >= 0 && index < count ? index : -1)),
    labels: row.labels,
  }));
  return {
    repoName: view.repoName,
    query: view.filters.query,
    branches: view.branches.map((item) => ({ name: item.name, kind: item.local ? "local" : "remote", current: item.current })),
    selectedBranches: (view.filters.branches || []).slice(0, MAX_SELECTED_REFS),
    cwd: view.cwd,
    headBranch: view.headBranch,
    remoteNames: view.remoteNames,
    error: view.error,
    notice: view.notice,
    browser: pickerProps(view.picker || view.browser),
    truncated: view.truncated || count < view.rows.length,
    rows,
    selected: view.selected,
  };
}
