const ROW_H = 32;
const COL_W = 16;
const PAD = 18;
const COLORS = ["#3794ff", "#3fb950", "#d2a8ff", "#e3b341", "#ff7b72", "#79c0ff", "#56d4dd", "#ffa657"];

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

function laneColor(index) {
  return COLORS[index % COLORS.length];
}

function graphWidth(rows) {
  let cols = 1;
  for (const row of rows) {
    cols = Math.max(cols, row.col + 1, ...row.parentCols.map((col) => col + 1));
  }
  return PAD + cols * COL_W + 8;
}

function graphSvg(rows, width) {
  const lines = [];
  const dots = [];
  rows.forEach((row, index) => {
    const y = index * ROW_H + ROW_H / 2;
    const x = PAD + row.col * COL_W;
    const color = laneColor(row.col);
    row.parentRows.forEach((parentRow, parentIndex) => {
      const parentCol = row.parentCols[parentIndex] ?? row.col;
      const x2 = PAD + parentCol * COL_W;
      const y2 = parentRow < 0 ? y + ROW_H * 0.55 : parentRow * ROW_H + ROW_H / 2;
      const stroke = laneColor(parentCol);
      if (Math.abs(x - x2) < 0.5) {
        lines.push(`<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="2"/>`);
      } else {
        const mid = y + Math.min(28, (y2 - y) * 0.45);
        lines.push(`<path d="M ${x} ${y} C ${x} ${mid}, ${x2} ${mid}, ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="2"/>`);
      }
    });
    if (row.head) {
      dots.push(`<circle cx="${x}" cy="${y}" r="6.5" fill="var(--bg, #1e1e1e)" stroke="${color}" stroke-width="2"/>`);
      dots.push(`<circle cx="${x}" cy="${y}" r="2.5" fill="${color}"/>`);
    } else {
      dots.push(`<circle cx="${x}" cy="${y}" r="4" fill="${color}"/>`);
    }
  });
  const height = Math.max(rows.length, 1) * ROW_H;
  return `<svg class="graph" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${lines.join("")}${dots.join("")}</svg>`;
}

function branchIcon() {
  return `<svg class="ico" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="4.5" cy="3.5" r="1.6" fill="currentColor"/><circle cx="4.5" cy="12.5" r="1.6" fill="currentColor"/><circle cx="12" cy="8" r="1.6" fill="currentColor"/><path d="M4.5 5.2v5.2M4.5 8.2c0 1.3 1.2 2.2 2.6 2.2H10" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
}

function pill(label) {
  return `<span class="pill ${esc(label.kind)}">${label.kind === "tag" ? "" : branchIcon()}${esc(label.text)}</span>`;
}

function files(detail) {
  if (!detail.files.length) return `<p class="muted">没有文件变更。</p>`;
  return `<ul class="files">${detail.files
    .map((file) => `<li><span class="st ${esc(file.status.slice(0, 1))}">${esc(file.status)}</span><span>${esc(file.path)}</span></li>`)
    .join("")}</ul>`;
}

const WIDTH_KEY = "pi-web-git-graph:columns";
const DEFAULT_WIDTHS = { desc: 280, date: 168, author: 140, commit: 88 };
const MIN_WIDTH = { desc: 120, date: 96, author: 80, commit: 72 };

function loadWidths() {
  try {
    const saved = JSON.parse(localStorage.getItem(WIDTH_KEY) || "{}");
    const widths = { ...DEFAULT_WIDTHS };
    for (const key of Object.keys(DEFAULT_WIDTHS)) {
      const value = Number(saved[key]);
      if (value >= MIN_WIDTH[key] && value <= 1600) widths[key] = Math.round(value);
    }
    return widths;
  } catch {
    return { ...DEFAULT_WIDTHS };
  }
}

function saveWidths(widths) {
  try {
    localStorage.setItem(WIDTH_KEY, JSON.stringify(widths));
  } catch {
    /* the panel still keeps the widths for this open session */
  }
}

function matchRows(rows, find) {
  const query = find.query || "";
  if (!query) return { indexes: [], error: "" };
  let test;
  try {
    if (find.regex) {
      const re = new RegExp(query, find.case ? "" : "i");
      test = (value) => re.test(value);
    } else {
      const needle = find.case ? query : query.toLowerCase();
      test = (value) => (find.case ? value : value.toLowerCase()).includes(needle);
    }
  } catch {
    return { indexes: [], error: "Invalid pattern" };
  }
  const indexes = [];
  rows.forEach((row, index) => {
    const hay = [row.subject, row.author, row.date, row.hash, ...(row.labels || []).map((label) => label.text)].join("\n");
    if (test(hay)) indexes.push(index);
  });
  return { indexes, error: "" };
}

function findLabel(result, find) {
  if (!find.query) return "";
  if (result.error) return result.error;
  if (!result.indexes.length) return "No Results";
  return `${find.index + 1} of ${result.indexes.length}`;
}

function sheetStyle(gw, widths) {
  const sum = gw + widths.desc + widths.date + widths.author + widths.commit;
  return `--gw:${gw}px;--dw:${widths.desc}px;--datew:${widths.date}px;--aw:${widths.author}px;--cw:${widths.commit}px;min-width:max(100%, ${sum}px)`;
}

function searchIcon() {
  return `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.8" cy="6.8" r="4.1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 10.2 13.2 13.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
}

function folderIcon() {
  return `<svg class="folder" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1.5 3.2h4.1l1.3 1.6h7.6v8H1.5z" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
}

function directoryDialog(props, dir) {
  if (!dir.open) return "";
  const picker = props.browser || {
    path: dir.draft || props.cwd || "",
    parentPath: null,
    directories: [],
    error: props.browser ? "" : "目录列表没有随面板一起下来。请关掉 Git Graph，在会话里执行 /reload，再运行 /git-graph。",
    loading: false,
    truncated: false,
  };
  const items = (picker.directories || []).map((dir) => `
    <button type="button" class="dir-item" data-path="${esc(dir.path)}">
      ${folderIcon()}<span>${esc(dir.name)}</span>
    </button>`).join("");
  const list = picker.loading
    ? `<p class="dir-empty">正在加载目录…</p>`
    : items || `<p class="dir-empty">${picker.error ? "" : "没有子目录"}</p>`;
  const create = dir.mkdir.open ? `
    <form class="dir-create" id="dir-create">
      <input id="dir-name" placeholder="请输入目录名" value="${esc(dir.mkdir.name)}" autocomplete="off" spellcheck="false">
      <button type="submit">${picker.loading ? "正在创建…" : "创建"}</button>
      <button type="button" id="dir-create-cancel" class="text">取消</button>
    </form>` : "";
  return `
    <div class="dir-backdrop" id="dir-backdrop">
      <div class="dir-dialog" role="dialog" aria-modal="true" aria-label="选择目录">
        <div class="dir-head">
          <strong>选择目录</strong>
          <button type="button" id="dir-close" class="icon-btn" title="关闭" aria-label="关闭">✕</button>
        </div>
        <form class="dir-path" id="dir-go">
          <button type="button" id="dir-up" class="icon-btn" title="转到上级目录" aria-label="转到上级目录" ${picker.parentPath ? "" : "disabled"}>↑</button>
          <input id="dir-path" value="${esc(dir.draft)}" placeholder="/path/to/project 或 ~/project" spellcheck="false" autocomplete="off">
          <button type="submit" ${picker.loading ? "disabled" : ""}>转到</button>
        </form>
        ${picker.error || dir.error ? `<div class="banner error">${esc(picker.error || dir.error)}</div>` : ""}
        <div class="dir-list">${list}${picker.truncated ? `<p class="dir-empty">只显示前 400 个文件夹</p>` : ""}</div>
        ${create}
        <div class="dir-foot">
          <button type="button" id="dir-new">新建目录</button>
          <span class="spacer"></span>
          <button type="button" id="dir-cancel">取消</button>
          <button type="button" id="dir-choose" class="primary" ${picker.loading ? "disabled" : ""}>选择此文件夹</button>
        </div>
      </div>
    </div>`;
}

function branchTitle(props) {
  const selected = props.selectedBranches || [];
  if (!selected.length) return "Show All";
  if (selected.length === 1) return selected[0];
  return `${selected[0]} +${selected.length - 1}`;
}

function branchMenuItem(name, label, kind, current, checked) {
  return `<button type="button" class="bitem${checked ? " on" : ""}" data-ref="${esc(name)}" role="menuitemcheckbox" aria-checked="${checked}">
    <span class="bcheck" aria-hidden="true">${checked ? "✓" : ""}</span>
    ${kind === "refs" ? "" : `<span class="bico ${esc(kind)}">${branchIcon()}</span>`}
    <span class="bname">${esc(label)}</span>${current ? `<span class="bcur">HEAD</span>` : ""}
  </button>`;
}

function branchMenu(props, menu) {
  if (!menu.open) return "";
  const selected = new Set(props.selectedBranches || []);
  const needle = menu.filter.trim().toLowerCase();
  const refs = (props.branches || []).filter((ref) => !needle || ref.name.toLowerCase().includes(needle));
  const locals = refs.filter((ref) => ref.kind === "local");
  const remotes = refs.filter((ref) => ref.kind !== "local");
  const item = (ref) =>
    branchMenuItem(ref.name, ref.name, ref.kind === "local" ? "local" : "remote", ref.current, selected.has(ref.name));
  const rows = [];
  if (!needle) rows.push(branchMenuItem("", "Show All", "refs", false, selected.size === 0));
  rows.push(...locals.map(item));
  rows.push(...remotes.map(item));
  const list = rows.length ? rows.join("") : `<p class="dir-empty">没有匹配的分支</p>`;
  return `
    <div class="bpanel" role="menu" aria-label="Branches">
      <div class="bfilter">
        <input id="bfilter" placeholder="Filter Branches…" value="${esc(menu.filter)}" spellcheck="false" autocomplete="off">
        <button type="button" id="ball" class="ball" ${selected.size === 0 ? "disabled" : ""}>Show All</button>
      </div>
      <div class="blist">${list}</div>
    </div>`;
}

function render(props, pending, find, widths, matches, dir, menu) {
  const list = props.rows || [];
  const width = graphWidth(list);
  const current = matches.indexes.length ? matches.indexes[find.index] : -1;
  const rows = list.map((row, index) => {
    const selected = props.selected?.hash === row.hash ? " selected" : "";
    const hit = matches.indexes.includes(index) ? " find-hit" : "";
    const active = index === current ? " find-current" : "";
    return `<div class="row${selected}${hit}${active}" data-hash="${esc(row.hash)}" style="height:${ROW_H}px">
      <div class="gutter"></div>
      <div class="desc">${row.labels.map(pill).join("")}<span class="subject" title="${esc(row.subject)}">${esc(row.subject)}</span></div>
      <div class="date" title="${esc(row.date)}">${esc(row.date)}</div>
      <div class="author" title="${esc(row.author)}">${esc(row.author)}</div>
      <div class="hash" title="${esc(row.hash)}">${esc(row.hash.slice(0, 8))}</div>
    </div>`;
  }).join("");
  const detail = props.selected ? `
    <section class="detail">
      <div class="detail-top">
        <strong>${esc(props.selected.subject)}</strong>
        <button type="button" data-action="clear" class="text">关闭</button>
      </div>
      <p class="muted">${esc(props.selected.author)} · ${esc(props.selected.date)} · <span class="mono">${esc(props.selected.hash)}</span></p>
      ${props.selected.body ? `<pre class="commit-body">${esc(props.selected.body)}</pre>` : ""}
      ${files(props.selected)}
      <div class="actions">
        <button type="button" data-action="checkout-hash">检出此提交</button>
        ${(list.find((row) => row.hash === props.selected.hash)?.labels || [])
          .filter((label) => label.kind === "local")
          .map((label) => `<button type="button" data-action="checkout-branch" data-ref="${esc(label.text)}">检出 ${esc(label.text)}</button>`)
          .join("")}
        <label class="grow">从此提交新建分支 <input id="new-branch" placeholder="branch name"></label>
        <button type="button" data-action="create-branch">创建</button>
      </div>
    </section>` : "";
  const empty = list.length ? "" : `<p class="empty">没有匹配的提交。</p>`;
  const count = findLabel(matches, find);
  const findBar = find.open ? `
    <div class="findbar">
      <div class="findbox">
        <input id="find-q" placeholder="Find" value="${esc(find.query)}" spellcheck="false" autocomplete="off">
        <button type="button" id="find-case" class="mini${find.case ? " on" : ""}" title="Match Case" aria-pressed="${find.case}">Aa</button>
        <button type="button" id="find-regex" class="mini${find.regex ? " on" : ""}" title="Use Regular Expression" aria-pressed="${find.regex}">.*</button>
      </div>
      <span class="find-count${matches.error ? " bad" : ""}">${esc(count)}</span>
      <button type="button" id="find-prev" class="mini" title="Previous match" ${matches.indexes.length ? "" : "disabled"}>↑</button>
      <button type="button" id="find-next" class="mini" title="Next match" ${matches.indexes.length ? "" : "disabled"}>↓</button>
      <button type="button" id="find-close" class="mini" title="Close">✕</button>
    </div>` : "";
  const header = (label, col, title = label) => `<div class="hcell" title="${esc(title)}"><span class="hlabel">${label}</span>${
    col ? `<span class="resize" data-col="${col}" title="拖动调整列宽，双击恢复默认"></span>` : ""
  }</div>`;
  return `
    <div class="app">
      <div class="titlebar">
        <button type="button" id="pick-cwd" class="repo-name" title="选择目录，当前：${esc(props.cwd || props.repoName || "")}">
          <span>${esc(props.repoName || "Git")}</span><span class="chev" aria-hidden="true">▾</span>
        </button>${props.headBranch ? `<span class="muted"> · ${esc(props.headBranch)}</span>` : ""}
      </div>
      <div class="toolbar">
        <div class="bmenu" id="bmenu">
          <span class="field">Branches:</span>
          <button type="button" id="branch-toggle" class="bselect" aria-expanded="${menu.open}" aria-haspopup="menu" title="${esc((props.selectedBranches || []).join(", ") || "Show All")}">
            <span class="btitle">${esc(branchTitle(props))}</span><span class="chev" aria-hidden="true">▾</span>
          </button>
          ${branchMenu(props, menu)}
        </div>
        <span class="spacer"></span>
        <button type="button" id="refresh" class="icon-btn" title="Refresh">↻</button>
        <button type="button" id="find-open" class="icon-btn" title="Find" aria-pressed="${find.open}">${searchIcon()}</button>
      </div>
      <div class="find-slot">${findBar}</div>
      ${props.error ? `<div class="banner error">${esc(props.error)}</div>` : ""}
      ${props.notice ? `<div class="banner notice">${esc(props.notice)}</div>` : ""}
      ${pending ? `<div class="banner notice">${esc(pending.text)} <button type="button" data-action="confirm-pending">确认</button> <button type="button" data-action="cancel-pending" class="text">取消</button></div>` : ""}
      <div class="scroll">
        <div class="sheet" style="${sheetStyle(width, widths)}">
          <div class="head">
            ${header(width >= 68 ? "Graph" : "", undefined, "Graph")}${header("Description", "desc")}${header("Date", "date")}${header("Author", "author")}${header("Commit", "commit")}
          </div>
          <div class="graph-body">
            ${graphSvg(list, width)}
            ${rows || empty}
          </div>
        </div>
      </div>
      ${detail}
      <div class="foot">${list.length} commits${props.truncated ? " · 只显示最近一部分" : ""} · /git-graph</div>
      ${directoryDialog(props, dir)}
    </div>`;
}

const CSS = `
:host, .app { color: var(--text, #1f2328); background: var(--bg, #ffffff); }
.app { position: relative; height: 100%; min-height: 0; display: flex; flex-direction: column; font: 13px/1.45 var(--font-ui, ui-sans-serif, system-ui, sans-serif); }
.titlebar { position: relative; z-index: 5; display: flex; justify-content: center; align-items: center; gap: 4px; padding: 7px 12px 2px; color: var(--text-muted, #57606a); font-size: 12px; }
button.repo-name {
  display: inline-flex; align-items: center; gap: 4px; max-width: min(100%, 420px);
  border: 0; background: transparent; color: var(--text, #1f2328); font: inherit; font-weight: 650;
  padding: 2px 8px; min-height: 24px; border-radius: 6px; cursor: pointer;
}
button.repo-name span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
button.repo-name .chev { color: var(--text-muted, #57606a); font-size: 10px; }
button.repo-name:hover { background: var(--bg-hover, #f6f8fa); }
.dir-backdrop {
  position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center;
  padding: 12px; background: rgba(0, 0, 0, 0.45);
}
.dir-dialog {
  width: min(560px, 100%); height: min(460px, 100%); display: flex; flex-direction: column;
  background: var(--bg, #fff); color: var(--text, #1f2328);
  border: 1px solid var(--border, #d0d7de); border-radius: 10px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18); overflow: hidden;
}
.dir-head, .dir-path, .dir-foot { display: flex; align-items: center; gap: 8px; padding: 8px 12px; }
.dir-head { border-bottom: 1px solid var(--border, #d0d7de); }
.dir-head strong { flex: 1; font-size: 15px; }
.dir-path input, .dir-create input {
  flex: 1; min-width: 0; height: 36px; padding: 0 10px;
  border: 1px solid var(--border, #d0d7de); border-radius: 6px;
  background: var(--bg, #fff); color: var(--text, #1f2328);
  font: 12px/1.4 var(--font-mono, ui-monospace, Menlo, monospace);
}
.dir-list { flex: 1; min-height: 0; overflow: auto; padding: 6px 10px; }
.dir-item {
  width: 100%; display: flex; align-items: center; gap: 8px; text-align: left;
  border: 0; background: transparent; color: var(--text, #1f2328); min-height: 32px; padding: 4px 8px;
}
.dir-item:hover { background: var(--bg-hover, #f6f8fa); }
.folder { flex: none; color: var(--text-muted, #57606a); }
.dir-empty { margin: 8px; color: var(--text-muted, #57606a); }
.dir-create { display: flex; gap: 8px; align-items: center; padding: 0 12px 8px; }
.dir-foot { border-top: 1px solid var(--border, #d0d7de); }
button.primary {
  background: var(--accent, #0969da); color: var(--accent-contrast, #fff); border-color: transparent; font-weight: 650;
}
button.primary:disabled, #dir-go button:disabled, #dir-up:disabled { opacity: 0.55; cursor: default; }
.toolbar { display: flex; align-items: center; gap: 14px; padding: 6px 12px 8px; flex-wrap: wrap; }
.bmenu { position: relative; display: inline-flex; align-items: center; gap: 8px; }
button.bselect {
  display: inline-flex; align-items: center; gap: 6px; min-width: 150px; max-width: 320px;
  justify-content: space-between; text-align: left;
}
.bselect .btitle { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bselect .chev { flex: none; font-size: 10px; color: var(--text-muted, #57606a); }
.bpanel {
  position: absolute; top: calc(100% + 4px); left: 0; z-index: 20; width: 280px;
  background: var(--bg, #fff); color: var(--text, #1f2328);
  border: 1px solid var(--border, #d0d7de); border-radius: 6px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18); overflow: hidden;
}
.bfilter { display: flex; gap: 6px; align-items: center; padding: 6px; border-bottom: 1px solid var(--border, #d0d7de); }
.bfilter input {
  flex: 1; min-width: 0; height: 28px; padding: 0 8px; font: inherit;
  border: 1px solid var(--border, #d0d7de); border-radius: 4px;
  background: var(--bg, #fff); color: var(--text, #1f2328);
}
.bfilter input::placeholder { color: var(--text-muted, #57606a); opacity: 1; }
button.ball { min-height: 28px; padding: 0 8px; }
button.ball:disabled { opacity: 0.5; cursor: default; }
.blist { max-height: 300px; overflow: auto; padding: 4px; }
button.bitem {
  width: 100%; display: flex; align-items: center; gap: 6px; text-align: left;
  border: 0; background: transparent; min-height: 28px; padding: 2px 6px; border-radius: 4px;
}
button.bitem:hover { background: var(--bg-hover, #f6f8fa); }
button.bitem.on { background: color-mix(in srgb, var(--accent, #0969da) 10%, transparent); }
.bcheck { flex: none; width: 14px; text-align: center; color: var(--accent, #0969da); font-weight: 700; }
.bico { display: inline-flex; flex: none; color: var(--accent, #0969da); }
.bico.remote { color: var(--text-muted, #57606a); }
.bname { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bcur { flex: none; font-size: 10px; padding: 0 4px; border-radius: 3px; background: var(--bg-subtle, #eaeef2); color: var(--text-muted, #57606a); }
.field, .check { display: inline-flex; align-items: center; gap: 6px; color: var(--text, #1f2328); }
select, button, #new-branch {
  background: var(--bg, #ffffff); color: var(--text, #1f2328);
  border: 1px solid var(--border, #d0d7de); border-radius: 4px;
  padding: 4px 8px; font: inherit; min-height: 28px;
}
#new-branch { background: var(--bg, #ffffff); }
#new-branch::placeholder { color: var(--text-muted, #57606a); opacity: 1; }
select option { background: var(--bg, #ffffff); color: var(--text, #1f2328); }
button { cursor: pointer; background: var(--bg-subtle, #f6f8fa); }
button:hover, select:hover, #new-branch:hover { border-color: var(--accent, #0969da); }
button.icon-btn {
  width: 30px; min-width: 30px; padding: 0; background: transparent; border-color: transparent;
  display: inline-flex; align-items: center; justify-content: center; color: var(--text, #1f2328);
}
button.icon-btn[aria-pressed="true"] {
  color: var(--accent, #0969da);
  background: color-mix(in srgb, var(--accent, #0969da) 14%, transparent);
}
.find-slot { display: flex; justify-content: flex-end; padding: 0 12px 6px; }
.find-slot:empty { display: none; padding: 0; }
.findbar { display: flex; align-items: center; gap: 6px; color: var(--text, #1f2328); }
.findbox {
  display: flex; align-items: center;
  border: 1px solid var(--accent, #0969da); border-radius: 3px;
  background: var(--bg, #ffffff); padding-right: 2px;
}
.findbox input {
  width: 168px; border: 0; outline: none; background: transparent; color: var(--text, #1f2328);
  font: inherit; min-height: 26px; padding: 2px 8px;
}
.findbox input::placeholder { color: var(--text-muted, #57606a); opacity: 1; }
button.mini {
  min-height: 22px; padding: 0 6px; border-color: transparent; background: transparent;
  color: var(--text-muted, #57606a); border-radius: 3px;
}
button.mini.on, button.mini[aria-pressed="true"] {
  color: var(--accent, #0969da);
  background: color-mix(in srgb, var(--accent, #0969da) 16%, transparent);
}
button.mini:disabled { opacity: 0.35; }
.find-count { min-width: 76px; color: var(--text-muted, #57606a); font-size: 12px; }
.find-count.bad { color: var(--danger, #cf222e); }
.spacer { flex: 1; }
.banner { margin: 0 12px 6px; padding: 6px 8px; border-radius: 4px; color: var(--text, #1f2328); }
.banner.error { background: color-mix(in srgb, var(--danger, #cf222e) 14%, var(--bg, #fff)); color: var(--text, #1f2328); }
.banner.notice { background: color-mix(in srgb, var(--success, #1a7f37) 14%, var(--bg, #fff)); color: var(--text, #1f2328); }
.scroll { flex: 1; min-height: 0; overflow: auto; border-top: 1px solid var(--border, #d0d7de); }
.sheet { width: max-content; min-width: 100%; box-sizing: border-box; }
.head, .row {
  display: grid;
  grid-template-columns: var(--gw) var(--dw) var(--datew) var(--aw) var(--cw);
  width: calc(var(--gw) + var(--dw) + var(--datew) + var(--aw) + var(--cw));
  align-items: center;
}
.head {
  position: sticky; top: 0; z-index: 2; height: 30px;
  background: var(--bg, #ffffff); color: var(--text, #1f2328); font-weight: 650;
  border-bottom: 1px solid var(--border, #d0d7de);
}
.hcell { position: relative; min-width: 0; height: 100%; display: flex; align-items: center; }
.hcell + .hcell { box-shadow: inset 1px 0 0 var(--border, #d0d7de); }
.hlabel { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 10px; }
.resize {
  position: absolute; top: 0; right: -3px; width: 7px; height: 100%;
  cursor: col-resize; z-index: 3; touch-action: none;
}
.resize:hover, .resizing .resize { background: var(--accent, #0969da); }
.graph-body { position: relative; min-height: 80px; }
.graph { position: absolute; left: 0; top: 0; z-index: 0; }
.row { position: relative; z-index: 1; cursor: pointer; color: var(--text, #1f2328); }
.row:hover { background: var(--bg-hover, color-mix(in srgb, var(--accent, #0969da) 10%, transparent)); }
.row.find-hit { box-shadow: inset 3px 0 0 #d4a72c; }
.row.find-current { background: color-mix(in srgb, var(--accent, #0969da) 18%, transparent); }
.row.selected { background: var(--bg-selected, color-mix(in srgb, var(--accent, #0969da) 16%, transparent)); }
.desc { display: flex; align-items: center; gap: 4px; min-width: 0; padding: 0 10px; box-sizing: border-box; }
.subject { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text, #1f2328); }
.date, .author, .hash { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 10px; box-sizing: border-box; color: var(--text-muted, #57606a); }
.hash, .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text, #1f2328); }
.pill {
  display: inline-flex; align-items: center; gap: 3px; flex: none;
  border-radius: 4px; padding: 0 6px; line-height: 18px; font-size: 12px; font-weight: 600;
}
.pill.local, .pill.head { background: var(--accent, #0969da); color: var(--accent-contrast, #ffffff); }
.pill.remote { background: var(--bg-subtle, #eaeef2); color: var(--text, #1f2328); border: 1px solid var(--border, #d0d7de); }
.pill.tag { background: #fff8c5; color: #6a4b00; border: 1px solid #d4a72c; }
.ico { display: block; }
.empty, .muted { color: var(--text-muted, #57606a); }
.empty { padding: 24px 16px; }
.detail { border-top: 1px solid var(--border, #d0d7de); padding: 8px 12px 10px; max-height: 38%; overflow: auto; background: var(--bg-subtle, #f6f8fa); color: var(--text, #1f2328); }
.detail-top { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.detail-top strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text, #1f2328); }
pre.commit-body { white-space: pre-wrap; margin: 6px 0; font: 12px/1.45 ui-monospace, Menlo, monospace; color: var(--text, #1f2328); }
.files { list-style: none; margin: 6px 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.files li { display: flex; gap: 8px; min-width: 0; color: var(--text, #1f2328); }
.files li span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.st { flex: none; width: 22px; font-family: ui-monospace, Menlo, monospace; color: #1a7f37; }
.st.D { color: #cf222e; }
.actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 8px; color: var(--text, #1f2328); }
.actions .grow { display: inline-flex; align-items: center; gap: 6px; }
.text { background: transparent; border-color: transparent; color: var(--accent, #0969da); }
.foot { padding: 4px 12px 6px; color: var(--text-muted, #57606a); border-top: 1px solid var(--border, #d0d7de); }
`;

export default function gitGraphCard(card) {
  const style = document.createElement("style");
  style.textContent = CSS;
  card.el.replaceChildren(style);
  const root = document.createElement("div");
  root.style.height = "100%";
  card.el.append(root);
  card.el.style.height = "100%";

  let current = card;
  let pending = null;
  let focusFind = false;
  let revealFind = false;
  const widths = loadWidths();
  const find = { open: false, query: "", case: false, regex: false, index: 0 };
  const menu = { open: false, filter: "", focus: false };
  let composing = false;
  let pendingDraw = false;
  const dir = { open: false, loading: false, error: "", draft: "", dirty: false, focus: false, boundCwd: "", mkdir: { open: false, name: "" } };

  const openPicker = () => {
    const props = current.props || {};
    dir.open = true;
    dir.loading = false;
    dir.error = "";
    dir.dirty = false;
    dir.focus = true;
    dir.mkdir.open = false;
    dir.draft = props.browser?.path || props.cwd || "";
    draw();
  };

  const closePicker = () => {
    dir.open = false;
    dir.loading = false;
    dir.error = "";
    dir.mkdir.open = false;
    draw();
    try { current.send({ type: "close-picker" }); } catch { /* the dialog is already closed */ }
  };

  const send = (message) => current.send(message);

  const reveal = (row) => {
    const scroller = root.querySelector(".scroll");
    if (!scroller || !row) return;
    const rowBox = row.getBoundingClientRect();
    const box = scroller.getBoundingClientRect();
    if (rowBox.top < box.top) scroller.scrollTop -= box.top - rowBox.top;
    else if (rowBox.bottom > box.bottom) scroller.scrollTop += rowBox.bottom - box.bottom;
  };

  const bindResize = (gw) => {
    const sheet = root.querySelector(".sheet");
    root.querySelectorAll(".resize").forEach((handle) => {
      handle.addEventListener("dblclick", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const col = handle.dataset.col;
        widths[col] = DEFAULT_WIDTHS[col];
        saveWidths(widths);
        if (sheet) sheet.setAttribute("style", sheetStyle(gw, widths));
      });
      handle.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const col = handle.dataset.col;
        const startX = event.clientX;
        const start = widths[col];
        const previousCursor = document.body.style.cursor;
        const previousSelect = document.body.style.userSelect;
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        root.classList.add("resizing");
        const move = (ev) => {
          widths[col] = Math.max(MIN_WIDTH[col], Math.min(1600, Math.round(start + ev.clientX - startX)));
          if (sheet) sheet.setAttribute("style", sheetStyle(gw, widths));
        };
        const up = () => {
          document.body.style.cursor = previousCursor;
          document.body.style.userSelect = previousSelect;
          root.classList.remove("resizing");
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          saveWidths(widths);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      });
    });
  };

  const draw = () => {
    // Replacing the DOM while an IME is composing drops the candidate text, so
    // wait for compositionend before redrawing.
    if (composing) {
      pendingDraw = true;
      return;
    }
    const props = current.props || { rows: [], branches: [], selectedBranches: [], query: "" };
    const matches = matchRows(props.rows || [], find);
    if (find.index >= matches.indexes.length) find.index = 0;
    const field = root.querySelector("#find-q");
    const keepFind = document.activeElement === field;
    const cursor = keepFind ? field.selectionStart : null;
    const filterField = root.querySelector("#bfilter");
    const keepFilter = document.activeElement === filterField;
    const filterCursor = keepFilter ? filterField.selectionStart : null;
    if (keepFilter) menu.filter = filterField.value;
    const scroller = root.querySelector(".scroll");
    const scrollTop = scroller?.scrollTop || 0;
    const scrollLeft = scroller?.scrollLeft || 0;
    const gw = graphWidth(props.rows || []);
    const pathField = root.querySelector("#dir-path");
    const nameField = root.querySelector("#dir-name");
    if (pathField && document.activeElement === pathField) {
      dir.draft = pathField.value;
      dir.dirty = true;
    }
    if (nameField && document.activeElement === nameField) dir.mkdir.name = nameField.value;
    if (props.cwd && dir.boundCwd && props.cwd !== dir.boundCwd) dir.open = false;
    if (props.cwd) dir.boundCwd = props.cwd;
    if (props.browser && !dir.dirty) dir.draft = props.browser.path || "";
    if (props.browser) dir.loading = !!props.browser.loading;
    if (!dir.open) {
      dir.dirty = false;
      dir.mkdir.open = false;
    }
    const pathCursor = pathField && document.activeElement === pathField ? pathField.selectionStart : null;
    const nameCursor = nameField && document.activeElement === nameField ? nameField.selectionStart : null;
    const keepPath = pathCursor != null;
    const keepName = nameCursor != null;
    root.innerHTML = render(props, pending, find, widths, matches, dir, menu);
    const nextScroll = root.querySelector(".scroll");
    if (nextScroll) {
      nextScroll.scrollTop = scrollTop;
      nextScroll.scrollLeft = scrollLeft;
    }

    root.querySelector("#branch-toggle")?.addEventListener("click", () => {
      menu.open = !menu.open;
      menu.filter = "";
      menu.focus = menu.open;
      draw();
    });
    const applyRefs = (next) => {
      send({ type: "filter", branches: next, query: "" });
    };
    root.querySelectorAll(".bitem").forEach((item) => {
      item.addEventListener("click", () => {
        const ref = item.dataset.ref || "";
        const selected = props.selectedBranches || [];
        if (!ref) {
          applyRefs([]);
        } else if (selected.includes(ref)) {
          applyRefs(selected.filter((name) => name !== ref));
        } else {
          applyRefs([...selected, ref]);
        }
      });
    });
    root.querySelector("#ball")?.addEventListener("click", () => {
      applyRefs([]);
    });
    const bfilter = root.querySelector("#bfilter");
    bfilter?.addEventListener("compositionstart", () => {
      composing = true;
    });
    bfilter?.addEventListener("compositionend", (event) => {
      menu.filter = event.target.value;
    });
    bfilter?.addEventListener("input", (event) => {
      menu.filter = event.target.value;
      if (event.isComposing) {
        pendingDraw = true;
        return;
      }
      draw();
    });
    bfilter?.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        menu.open = false;
        draw();
      }
    });
    root.querySelector("#find-open")?.addEventListener("click", () => {
      find.open = !find.open;
      focusFind = find.open;
      draw();
    });
    const input = root.querySelector("#find-q");
    input?.addEventListener("compositionstart", () => {
      composing = true;
    });
    input?.addEventListener("compositionend", (event) => {
      find.query = event.target.value;
      find.index = 0;
      revealFind = true;
    });
    input?.addEventListener("input", (event) => {
      find.query = event.target.value;
      find.index = 0;
      revealFind = true;
      if (event.isComposing) {
        pendingDraw = true;
        return;
      }
      draw();
    });
    input?.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        find.open = false;
        draw();
      } else if (event.key === "Enter") {
        event.preventDefault();
        const found = matchRows(current.props?.rows || [], find);
        if (!found.indexes.length) return;
        const delta = event.shiftKey ? -1 : 1;
        find.index = (find.index + delta + found.indexes.length) % found.indexes.length;
        revealFind = true;
        draw();
      }
    });
    const toggle = (key) => {
      find[key] = !find[key];
      find.index = 0;
      revealFind = true;
      focusFind = true;
      draw();
    };
    root.querySelector("#find-case")?.addEventListener("click", () => toggle("case"));
    root.querySelector("#find-regex")?.addEventListener("click", () => toggle("regex"));
    root.querySelector("#find-prev")?.addEventListener("click", () => {
      const found = matchRows(props.rows || [], find);
      if (!found.indexes.length) return;
      find.index = (find.index - 1 + found.indexes.length) % found.indexes.length;
      revealFind = true;
      draw();
    });
    root.querySelector("#find-next")?.addEventListener("click", () => {
      const found = matchRows(props.rows || [], find);
      if (!found.indexes.length) return;
      find.index = (find.index + 1) % found.indexes.length;
      revealFind = true;
      draw();
    });
    root.querySelector("#find-close")?.addEventListener("click", () => {
      find.open = false;
      draw();
    });
    if (keepFind && input) {
      input.focus();
      if (cursor != null) input.setSelectionRange(cursor, cursor);
    } else if (focusFind) {
      root.querySelector("#find-q")?.focus();
    }
    focusFind = false;
    if (revealFind) {
      revealFind = false;
      reveal(root.querySelector(".row.find-current"));
    }
    root.querySelector("#refresh")?.addEventListener("click", () => send({ type: "refresh" }));
    root.querySelector("#pick-cwd")?.addEventListener("click", (event) => {
      event.preventDefault();
      openPicker();
    });
    const choose = () => {
      const typed = root.querySelector("#dir-path")?.value.trim();
      dir.dirty = false;
      send({ type: "set-cwd", path: typed || props.browser?.path || "" });
    };
    root.querySelector("#dir-go")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const typed = root.querySelector("#dir-path")?.value.trim();
      if (!typed) return;
      dir.dirty = false;
      dir.focus = true;
      send({ type: "browse", path: typed });
    });
    root.querySelector("#dir-up")?.addEventListener("click", () => {
      if (!props.browser?.parentPath) return;
      dir.dirty = false;
      dir.focus = true;
      send({ type: "browse", path: props.browser.parentPath });
    });
    root.querySelectorAll(".dir-item").forEach((button) => {
      button.addEventListener("click", () => {
        dir.dirty = false;
        dir.focus = true;
        send({ type: "browse", path: button.dataset.path });
      });
    });
    root.querySelector("#dir-choose")?.addEventListener("click", choose);
    root.querySelector("#dir-cancel")?.addEventListener("click", closePicker);
    root.querySelector("#dir-close")?.addEventListener("click", closePicker);
    root.querySelector("#dir-backdrop")?.addEventListener("click", (event) => {
      if (event.target === event.currentTarget) closePicker();
    });
    root.querySelector(".dir-dialog")?.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePicker();
      }
    });
    root.querySelector("#dir-new")?.addEventListener("click", () => {
      dir.mkdir.open = !dir.mkdir.open;
      dir.mkdir.name = "";
      draw();
      root.querySelector("#dir-name")?.focus();
    });
    root.querySelector("#dir-create")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = root.querySelector("#dir-name")?.value.trim();
      if (!name) return;
      dir.mkdir.open = false;
      dir.dirty = false;
      dir.focus = true;
      send({ type: "mkdir", name });
    });
    root.querySelector("#dir-create-cancel")?.addEventListener("click", () => {
      dir.mkdir.open = false;
      draw();
    });
    const nextFilter = root.querySelector("#bfilter");
    if (keepFilter && nextFilter) {
      nextFilter.focus();
      if (filterCursor != null) nextFilter.setSelectionRange(filterCursor, filterCursor);
    } else if (menu.focus && nextFilter) {
      nextFilter.focus();
    }
    menu.focus = false;
    const nextPath = root.querySelector("#dir-path");
    const nextName = root.querySelector("#dir-name");
    if (keepPath && nextPath) {
      nextPath.focus();
      if (pathCursor != null) nextPath.setSelectionRange(pathCursor, pathCursor);
    } else if (keepName && nextName) {
      nextName.focus();
      if (nameCursor != null) nextName.setSelectionRange(nameCursor, nameCursor);
    } else if (dir.focus && nextPath) {
      nextPath.focus();
      nextPath.select();
    }
    dir.focus = false;
    bindResize(gw);
    root.querySelectorAll(".row").forEach((row) => {
      row.addEventListener("click", () => send({ type: "select", hash: row.dataset.hash }));
    });
    root.querySelector("[data-action=clear]")?.addEventListener("click", () => send({ type: "clear-selection" }));
    root.querySelector("[data-action=checkout-hash]")?.addEventListener("click", () => {
      if (!props.selected) return;
      pending = {
        text: `检出 ${props.selected.hash.slice(0, 8)}？工作区会切到分离 HEAD。有未提交改动时 Git 会拒绝。`,
        message: { type: "checkout", ref: props.selected.hash, kind: "hash" },
      };
      draw();
    });
    root.querySelectorAll("[data-action=checkout-branch]").forEach((button) => {
      button.addEventListener("click", () => {
        pending = {
          text: `检出分支 ${button.dataset.ref}？有未提交改动时 Git 会拒绝。`,
          message: { type: "checkout", ref: button.dataset.ref, kind: "branch" },
        };
        draw();
      });
    });
    root.querySelector("[data-action=confirm-pending]")?.addEventListener("click", () => {
      const message = pending?.message;
      pending = null;
      if (message) send(message);
    });
    root.querySelector("[data-action=cancel-pending]")?.addEventListener("click", () => {
      pending = null;
      draw();
    });
    root.querySelector("[data-action=create-branch]")?.addEventListener("click", () => {
      const name = root.querySelector("#new-branch")?.value.trim();
      if (!name || !props.selected) return;
      send({ type: "branch", name, hash: props.selected.hash });
    });
  };

  root.addEventListener("compositionstart", () => {
    composing = true;
  });
  root.addEventListener("compositionend", () => {
    composing = false;
    if (pendingDraw) {
      pendingDraw = false;
      draw();
    }
  });
  root.addEventListener("mousedown", (event) => {
    if (!menu.open) return;
    const target = event.target;
    if (target instanceof Element && target.closest(".bmenu")) return;
    menu.open = false;
    draw();
  });

  draw();
  return {
    update(next) {
      current = next;
      draw();
    },
    dispose() {},
  };
}
