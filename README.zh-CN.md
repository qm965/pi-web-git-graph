# pi-web-git-graph

[English](./README.md) · [简体中文](./README.zh-CN.md)

在 [Pi Web](https://github.com/agegr/pi-web) 的右侧面板里查看仓库的提交图，布局参考 VS Code Git Graph：泳道、分支标签、日期、作者、短哈希。

> **依赖说明：** 完整面板依赖跑在 [Pi](https://github.com/earendil-works/pi) 上的 [Pi Web](https://github.com/agegr/pi-web)（`@agegr/pi-web`）。没有 Pi Web 时，`/git-graph` 只会在终端里打印一份文本图。

## 功能

- 展示当前仓库的提交历史，带泳道图和本地 / 远程分支 / Tag 标签
- 分支下拉框可多选本地分支和远程分支（`origin/…`），支持在列表里按名字过滤；不选任何一项就是 Show All
- 点工具栏放大镜，在已加载的提交里查找说明、作者、哈希和分支名；可区分大小写、用正则，并用上一条 / 下一条跳转
- 拖动 Description、Date、Author、Commit 的表头边缘调整列宽，宽度会记住；面板放不下时可以左右滑动
- 点顶部的文件夹名，用和 Pi Web 一样的目录选择框换一个文件夹。默认停在当前目录；当前目录不是 Git 仓库时，选中仓库后再出分支图
- 点一行查看改动文件
- 点顶部当前分支名或图中的本地分支标签切换分支（二次确认）；点远程分支标签可以检出：没有同名本地分支时按你填的名字创建并跟踪该远程分支，已有同名分支时可以换一个名字，或检出已有分支并拉取远程。分支下拉菜单里可以给某个分支点「合并」，提交详情里也可以把该提交上的本地分支合并到当前分支
- 检出分支或提交，或从该提交新建分支

检出、合并如果会碰到未提交改动或存在冲突，Git 会拒绝或停在合并中途，错误显示在面板上。

终端里的 pi 会显示一份文本图。完整图形只在 [Pi Web](https://github.com/agegr/pi-web) 里。

## 环境要求

- [Pi](https://github.com/earendil-works/pi)
- [Pi Web](https://github.com/agegr/pi-web)（`@agegr/pi-web`）——面板功能必需，已在 Pi Web 0.22.2 上验证
- Node.js >= 22
- `git` 在 `PATH` 里可用

## 安装

### 1. 安装 Pi Web

```bash
npx @agegr/pi-web@latest
```

或者全局安装：

```bash
npm install -g @agegr/pi-web@latest
pi-web
```

更多选项和配置见 [Pi Web 仓库](https://github.com/agegr/pi-web)。

### 2. 安装本扩展

从 GitHub 安装：

```bash
pi install git:github.com/qm965/pi-web-git-graph
```

或者克隆后本地安装：

```bash
git clone https://github.com/qm965/pi-web-git-graph.git
pi install ./pi-web-git-graph
```

不想改配置，只想临时试用：

```bash
pi -e git:github.com/qm965/pi-web-git-graph
```

安装后重载扩展（或重启 pi）。

## 工作原理

`/git-graph` 注册一个终端 UI 组件，并通过 `pi-web/v1/claim-ui` 事件认领 Pi Web 右侧面板（`entry: "./web/graph.js"`）。git 操作都在 Pi 这一侧执行（`lib/git.ts`），面板通过消息事件回传（筛选、刷新、选中、检出、建分支、合并、目录选择）。没有 Pi Web 客户端接入时，终端组件会退化成文本图。

## 使用

在会话里运行：

```text
/git-graph
```

面板会打开在 Pi Web 右侧。同一个目录重复打开会被跳过，先关掉已有的面板。

## 开发

```bash
git clone https://github.com/qm965/pi-web-git-graph.git
cd pi-web-git-graph
npm test
```

测试用临时 git 仓库做样本，不依赖任何本机项目。本地开发时可以直接：

```bash
pi install ./pi-web-git-graph
```

结构：

```text
extension.ts     命令注册、面板状态和消息处理
lib/git.ts       git 调用、提交图数据和面板 props
lib/layout.ts    泳道分配
lib/dirs.ts      目录选择器用到的文件系统操作
web/graph.js     面板界面
test/            单元测试
docs/            调研与路线图
```

参与贡献请看 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 许可证

[MIT](./LICENSE)
