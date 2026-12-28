# 对话内可视化（DSH 插件）

把助手消息里的 ` ```viz ` 代码围栏渲染成内联 HTML/SVG 可视化，效果接近 WorkBuddy 的 visualizer：可视化直接出现在对话流里，而不是跳右侧栏或用 PNG 替代。

## 用法

在回复里给一段 HTML 片段或 `<svg>` 加 `viz` 围栏：

````markdown
```viz
<div class="metric">...</div>
<svg viewBox="0 0 680 220" role="img">...</svg>
```
````

渲染规则：

- 围栏内容是 **HTML 片段**，不要写 `<!DOCTYPE html>`、`<html>`、`<head>`、`<body>`；误写的闭合标签会被转义，避免截断 iframe 文档。
- 支持内联 `<style>` 和 `<script>`；脚本在 `sandbox="allow-scripts"` 的 iframe 里运行，拿不到应用源、Cookie、localStorage，也不能导航顶层窗口。
- 外部资源白名单：`cdnjs.cloudflare.com`、`cdn.jsdelivr.net`、`unpkg.com`、`esm.sh`（脚本、样式、图片、字体、fetch/import 都限这几个域）。
- 本机图片绝对路径**不会**加载（沙箱里没有文件访问）；需要图片时用 data URL，或改用内联 SVG。
- 高度自动跟随内容（iframe 内 ResizeObserver 上报，80ms 防抖）。流式生成期间先显示原始代码块，围栏闭合后切换为可视化。
- 单个围栏上限 200,000 字符、高度上限 2200px（超出按上限显示，内容超高时内部滚动）。
- 首次高度 4 秒内未上报（脚本被 CSP 阻止、片段无效等）时，自动回退显示源代码，并给出提示。

## 主题与配色

插件把 DSH 主题 token 注入 iframe，并映射成可视化设计规范的变量。映射值来自
`dsh-client-ui-theme/src/styles/design-platform.css`（浅/深两套）：

| 规范变量 | DSH token（浅色 / 深色） |
| --- | --- |
| `--color-background-primary` | `--dsw-alias-bg-base`（#fff / #151517） |
| `--color-background-secondary` / `-tertiary` | 由背景与主文字色混合 4% / 8% 实时推导 |
| `--color-text-primary` | `--dsw-alias-label-primary`（#0f1115 / #f5f7fa） |
| `--color-text-secondary` | `--dsw-alias-label-secondary`（#61666b / #cfd3d6） |
| `--color-text-tertiary` | `--dsw-alias-label-tertiary`（#81858c / #adb2b8） |
| `--color-text-info` | `--dsw-alias-link`（#4176e6 / #7aaaff，非品牌黑白） |
| `--color-text-danger` | `--dsw-alias-state-error-primary`（#ec1313 / #f25a5a） |
| `--color-text-success` | `--dsw-alias-state-success-primary`（#22c55e / #22c55e） |
| `--color-text-warning` | `--dsw-alias-state-warn-primary`（#f59e0b / #f59e0b） |
| `--color-border-tertiary/secondary/primary` | `--dsw-alias-border-l2/l3/l4`（10%/12%/16% 黑 → 12%/16%/20% 白） |
| `--color-background-info/danger/success/warning` | 语义文字色 12% 透明叠色 |
| `--font-sans` | `--dsw-font-family`（含用户字体设置） |
| `--font-mono` | `--ds-font-family-code` |
| `--font-size-base` / `--font-size-code` | `--dsh-content-font-size`（默认 14，用户可调 10–22）/ `--dsh-code-font-size`（默认 11） |
| `--border-radius-md/lg/xl` | 8 / 12 / 16px（规范值） |

推荐在片段里全部使用 `var(--color-*)`、`var(--font-sans)`、`var(--border-radius-*)`；主题切换时 iframe 不重载，变量通过 postMessage 原地更新。不要用 `@media (prefers-color-scheme)` 判断明暗——它反映操作系统，不是 DSH 主题。仍要判明暗时用 `html[data-viz-theme="dark"]`（插件设置）。

## 给助手的使用说明（可复制进 AGENTS.md / 项目规范）

> 当用户要求图表、流程图、架构图、对比卡、指标看板等可视化，且会显著优于纯文字时，用 ` ```viz ` 围栏输出**自包含 HTML 片段**：只用 `var(--color-*)` / `var(--font-sans)` / `var(--border-radius-*)`，不引用本机图片，外部库只从 CDN 白名单加载；复杂图表优先用内联 SVG（`viewBox="0 0 680 H"`、`role="img"`、`<title>`/`<desc>`），交互用一小段内联脚本；解释文字留在回复正文，围栏里只放视觉元素。

## 安装（本地开发）

```powershell
# 在 DSH 里把本目录作为本地 bundle 安装（会链接到 profile）
plugin_manager action=install_bundle target='<dsh-visualizer 本地目录>'
```

修改 `client.js` 保存后重新启用一次插件即可热更新（Client HMR）。

## 已知边界

- 渲染受 CSP 限制：不允许访问任意网络、frame、表单提交、`base`。
- 脚本与主应用隔离；需要读取页面数据的可视化做不到（要的话得另做插件扩展）。
- 每个围栏一个 iframe：大量图表同时出现会增加渲染开销（每个 iframe 一个 ResizeObserver + MutationObserver）。
- 甄别失败依赖 4 秒超时：极慢网络下可能先回退源代码，刷新后正常。