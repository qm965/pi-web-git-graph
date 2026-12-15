import { createDirectorySync, listDirectorySync, resolveDirectorySync } from "./lib/dirs.ts";
import { checkout, checkoutRemote, createBranch, emptyFilters, emptyView, loadDetail, loadGraph, mergeBranch, toProps } from "./lib/git.ts";

const open = new Set();

function rememberFolder(state) {
  try {
    state.browser = listDirectorySync(state.cwd);
  } catch (error) {
    state.browser = {
      path: state.cwd,
      parentPath: null,
      directories: [],
      error: error instanceof Error ? error.message : String(error),
      loading: false,
    };
  }
}

function applyGraph(state, { keepSelection = true, keepNotice = true } = {}) {
  const notice = state.notice;
  const selectedHash = state.selected?.hash;
  const next = loadGraph(state.cwd, state.filters);
  const filters = state.filters;
  Object.assign(state, next);
  state.filters = filters;
  state.notice = keepNotice ? notice : "";
  state.selected = null;
  rememberFolder(state);
  if (keepSelection && selectedHash && next.rows.some((row) => row.hash === selectedHash)) {
    try {
      state.selected = loadDetail(state.cwd, selectedHash);
    } catch {
      state.selected = null;
    }
  }
}

function handlePicker(state, message) {
  try {
    if (message.type === "close-picker") {
      state.picker = null;
      return;
    }
    if (message.type === "open-picker" || message.type === "browse") {
      const target = message.type === "browse" ? String(message.path || "") : state.cwd;
      state.picker = listDirectorySync(target || state.cwd);
      return;
    }
    if (message.type === "mkdir") {
      const parent = state.picker?.path || state.browser?.path || state.cwd;
      if (!parent) return;
      createDirectorySync(parent, message.name);
      state.picker = listDirectorySync(parent);
      return;
    }
    if (message.type === "set-cwd") {
      const cwd = resolveDirectorySync(message.path || state.picker?.path || state.cwd);
      state.cwd = cwd;
      state.filters = emptyFilters();
      state.picker = null;
      state.notice = "";
      state.error = "";
      applyGraph(state, { keepSelection: false, keepNotice: false });
    }
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    if (message.type === "set-cwd") {
      state.picker = state.picker ? { ...state.picker, loading: false, error: text } : state.picker;
      return;
    }
    state.picker = {
      ...(state.picker || { path: state.cwd, parentPath: null, directories: [] }),
      loading: false,
      error: text,
    };
  }
}

function handle(state, message) {
  if (!message || typeof message !== "object") return;
  if (
    message.type === "open-picker" ||
    message.type === "browse" ||
    message.type === "close-picker" ||
    message.type === "mkdir" ||
    message.type === "set-cwd"
  ) {
    handlePicker(state, message);
    return;
  }
  try {
    if (message.type === "refresh" || message.type === "filter") {
      if (message.type === "filter") {
        state.notice = "";
        if (Array.isArray(message.branches)) {
          const known = new Set((state.branches || []).map((item) => item.name));
          state.filters.branches = message.branches
            .filter((name) => typeof name === "string" && known.has(name))
            .slice(0, 100);
        }
        if (typeof message.query === "string") state.filters.query = message.query.slice(0, 200);
        applyGraph(state, { keepSelection: false, keepNotice: false });
      } else {
        applyGraph(state);
      }
      return;
    }
    if (message.type === "select") {
      state.selected = loadDetail(state.cwd, String(message.hash || ""));
      state.error = "";
      return;
    }
    if (message.type === "clear-selection") {
      state.selected = null;
      return;
    }
    if (message.type === "clear-notice") {
      const text = typeof message.text === "string" ? message.text : "";
      if (!text || state.notice === text) state.notice = "";
      return;
    }
    if (message.type === "clear-error") {
      const text = typeof message.text === "string" ? message.text : "";
      if (!text || state.error === text) state.error = "";
      return;
    }
    if (message.type === "checkout") {
      const ref = String(message.ref || "");
      checkout(state.cwd, ref, message.kind === "hash" ? "hash" : "branch");
      state.notice = message.kind === "hash" ? `已分离 HEAD 到 ${ref.slice(0, 8)}` : `已检出 ${ref}`;
      state.error = "";
      applyGraph(state, { keepSelection: false });
      return;
    }
    if (message.type === "checkout-remote") {
      const name = String(message.name || "").trim();
      const remoteRef = String(message.remoteRef || "");
      const pull = message.pull === true;
      const known = (state.branches || []).some((item) => !item.local && item.name === remoteRef);
      if (!known) throw new Error("远程分支不存在。");
      let output = "";
      try {
        output = checkoutRemote(state.cwd, name, remoteRef, state.remoteNames || [], pull);
      } catch (error) {
        state.error = error instanceof Error ? error.message : String(error);
        applyGraph(state, { keepSelection: false });
        return;
      }
      state.notice = pull
        ? /already up[ -]to[ -]date/i.test(output)
          ? `已检出 ${name}，已经包含 ${remoteRef}`
          : `已检出 ${name}，并拉取了 ${remoteRef}`
        : `已从 ${remoteRef} 创建并检出 ${name}`;
      state.error = "";
      applyGraph(state, { keepSelection: false });
      return;
    }
    if (message.type === "merge") {
      const ref = String(message.ref || "");
      const target = state.headBranch || "HEAD";
      const output = mergeBranch(state.cwd, ref);
      state.notice = /already up[ -]to[ -]date/i.test(output)
        ? `${ref} 已经包含在 ${target} 里`
        : `已把 ${ref} 合并到 ${target}`;
      state.error = "";
      applyGraph(state, { keepSelection: false });
      return;
    }
    if (message.type === "branch") {
      const name = String(message.name || "").trim();
      const hash = String(message.hash || "");
      createBranch(state.cwd, name, hash);
      state.notice = `已从 ${hash.slice(0, 8)} 创建分支 ${name}`;
      state.error = "";
      applyGraph(state);
    }
  } catch (error) {
    state.error = error instanceof Error ? error.message : String(error);
  }
}

class GraphText {
  constructor(state, close) {
    this.state = state;
    this.close = close;
  }

  handleInput(data) {
    if (data === "\x1b" || data === "q") this.close();
  }

  invalidate() {}

  render(width) {
    const lines = ["Git Graph"];
    const view = toProps(this.state);
    if (view.error) lines.push(view.error);
    if (view.notice) lines.push(view.notice);
    const limit = Math.max(20, width);
    for (const row of view.rows.slice(0, 40)) {
      const labels = row.labels.map((label) => label.text).join(" ");
      const text = `${"  ".repeat(row.col)}* ${row.subject}${labels ? `  ${labels}` : ""}`;
      lines.push(text.length > limit ? `${text.slice(0, limit - 1)}…` : text);
    }
    if (!view.rows.length && !view.error) lines.push("没有提交。");
    lines.push("在 Pi Web 中显示为右侧面板。Esc 关闭。");
    return lines;
  }
}

export default function gitGraph(pi) {
  pi.registerCommand("git-graph", {
    description: "打开 Git 分支图（Pi Web 右侧面板）",
    handler: async (_args, ctx) => {
      if (ctx.mode !== "tui") {
        ctx.ui.notify("Git Graph 需要交互会话。", "warning");
        return;
      }
      const cwd = ctx.cwd;
      if (open.has(cwd)) {
        ctx.ui.notify("这个目录的 Git Graph 已经打开。", "info");
        return;
      }
      const state = emptyView(cwd);
      applyGraph(state, { keepSelection: false, keepNotice: false });
      open.add(cwd);
      try {
        await ctx.ui.custom((tui, _theme, _keybindings, done) => {
          pi.events.emit("pi-web/v1/claim-ui", {
            entry: "./web/graph.js",
            placement: "panel",
            props: () => toProps(state),
            onMessage: (message) => {
              handle(state, message);
              tui.requestRender();
            },
          });
          return new GraphText(state, () => done());
        });
      } finally {
        open.delete(cwd);
      }
    },
  });
}
