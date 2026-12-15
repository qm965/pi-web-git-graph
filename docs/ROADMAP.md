# Roadmap：对照 VS Code Git Graph 的功能调研

调研对象：[mhutchie/vscode-git-graph](https://github.com/mhutchie/vscode-git-graph)（README + package.json + src/web 结构）。
目标：找出值得迁移到 `pi-web-git-graph` 的需求，并按可行性与价值排序。

## 本项目现状（0.1.0）

已有：

- 泳道图（本地 / 远程分支、tag、HEAD 标记，合并曲线）
- 分支多选筛选 + 名称过滤 + Show All
- Find：提交说明 / 作者 / 日期 / 哈希 / 分支标签；区分大小写、正则、上一条 / 下一条
- 列宽拖动 + 本地记忆；横向滚动
- 提交详情：subject、body、author、日期、变更文件列表（状态 + 路径，最多 40 个）
- 检出提交（分离 HEAD）、检出本地分支、从提交新建分支
- 点击顶部当前分支名或分支标签切换分支；分支菜单 / 提交详情里合并本地分支到当前分支
- 目录选择器换仓库；错误 / 提示展示；刷新
- 固定加载最近 180 条提交，超出时按 56KB props 预算自动缩减

## 平台约束（决定哪些能搬）

Pi Web 的 web card 是 `sandbox="allow-scripts"` 的 iframe，没有 `allow-same-origin`，CSP 只允许内联 / `blob:` 脚本，图片只允许 `data:` / `blob:`。
每次渲染 `props()` 的结果和卡片发回的消息都是 JSON，**上限 64 KiB**。
git 操作全部在 Pi 扩展侧用 `execFileSync` 执行，面板通过消息事件往返。

由此推出：

- 所有 git 读写、复杂逻辑都能做（扩展侧是完整 Node）；
- 不能打开 VS Code 编辑器 / diff 视图、不能弹浏览器窗口、不能发网络请求、不能嵌远程头像；
- 数据展示必须控制体积：diff 要截断、提交列表要分页或换页，不能一次塞几千条。

## 可直接迁移（高价值）

### P0

1. **未提交改动（Uncommitted Changes）**
   图顶部一行表示工作区状态，展开看暂存 / 未暂存 / 未跟踪文件；支持 stash / 丢弃（二次确认）。
   VS Code Git Graph 有 `Show Uncommitted Changes` / `Show Untracked Files` 设置。
2. **文件 diff 视图**
   点提交详情里的文件展开 unified diff（增删行着色）；限制单文件 / 总输出大小并提示截断；可复制文件路径。
   VS Code 里是打开编辑器 diff；这里改为面板内渲染。
3. **右键上下文菜单（commit / branch / tag / stash）**
   - commit：Checkout、Create Branch、Cherry Pick、Revert、Reset (soft / mixed / hard)、Copy Hash
   - branch：Checkout、Merge、Rebase、Rename、Delete（本地 / 远程）、Push、Pull、Fetch、Create PR 链接（降级为复制）
   - tag：Checkout、Delete、Push
   - 危险操作（reset --hard、删除分支 / tag、丢弃改动）必须二次确认
4. **顶部 Fetch from Remote(s)**
   可加 `--prune` / `--prune-tags` 选项，对应 VS Code 的同名设置。
5. **标签与分支管理**
   新建 / 删除本地与远程分支、重命名分支、新建 / 删除 / 推送 tag；tag 详情（tagger、日期、说明）。
6. **提交列表分页**
   把固定 180 条改成「加载更多 / 按页浏览」；受 64KB props 限制，采用换页或较小页尺寸 + 精简字段。

### P1

7. **Stash 支持**
   图中显示 stash 行，apply / pop / drop / 从 stash 建分支；未提交改动区可直接 stash。
8. **双提交比较（Compare）**
   Ctrl/Cmd 点第二个提交进入比较视图：区间内变更文件列表 + diff；也可与未提交改动比较。
9. **代码审查进度（Code Review）**
   标记详情 / 比较视图里哪些文件已看过，持久化到浏览器本地，显示已看 n/m；不动 VS Code 集成，面板内自洽。
10. **偏好设置面板**
    列显示 / 隐藏；日期列用 author date 还是 commit date、格式；提交排序（date-order / topo-order / author-date-order）；`--first-parent`；静音非 HEAD 祖先提交与 merge 提交；合并本地与远程同名标签；默认分支筛选 / Show All；自定义分支 glob 模式。持久化 localStorage（沿用列宽的做法）。
11. **键盘快捷键**
    Ctrl/Cmd+F 搜索、Ctrl/Cmd+R 刷新、Ctrl/Cmd+H 定位 HEAD、上下键在提交间移动（详情打开时同步更新）、Enter 提交对话框、Esc 关详情 / 菜单。
12. **悬停提示（tooltip）**
    顶点 / 标签悬浮显示该提交是否在 HEAD 祖先链上、包含它的分支、tag、stash。
13. **提交元信息增强**
    签名状态（`%G?` + GPG 信息）；commit 的 committer 与 author 分离；`%b` body 内 Markdown 子集渲染（粗体 / 斜体 / 行内代码）与常见 emoji shortcode；`.mailmap` 作者映射；提交统计（files changed / insertions / deletions）。
14. **Issue / PR 链接识别**
    把 body 里的 `#123`、`GH-123` 或 URL 识别为可复制 / 可打开的链接；沙箱 iframe 不能弹窗，先做「点击复制链接」或交给 Pi 侧处理。

### P2

15. **多仓库 / 仓库列表**
    VS Code 有 Add / Remove Git Repository 和仓库下拉；这里已有目录选择器，可补「最近打开」与「向上提升到仓库根」。
16. **头像**
    沙箱不允许远程图片，可用 data URL 或首字母色块替代。
17. **提交信息里的文件路径联动**
    如支持 `git log -- <path>` 的路径过滤（从文件列表跳转「只看该路径的提交」）。

## 不迁移（平台不支持或意义不大）

- VS Code 编辑器 / Diff Editor / SCM Provider / 状态栏 / 命令面板集成
- 集成终端打开与 shell 设置
- 打开浏览器 URL、远程头像（CSP 禁止网络）
- VS Code 专用设置（Retain Context、Tab 图标主题、Open New Tab Editor Group 等）
- 自定义 Pull Request Provider 配置（可简化为 GitHub / GitLab compare URL 生成）

## 建议里程碑

- **0.2**：数据层扩展（uncommitted、diff、分页）+ 右键菜单第一批（checkout / branch / tag / cherry-pick / revert / reset）+ 二次确认
- **0.3**：Fetch、Stash、Compare、Code Review
- **0.4**：设置面板、快捷键、tooltip、签名 / 统计 / emoji 等详情增强
