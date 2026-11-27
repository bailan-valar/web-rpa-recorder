# Web RPA Recorder

> 录一遍人工操作 → 得到**可编辑的步骤列表**和**能直接跑的脚本**。
> 为「让 AI / RPA 真正落地到有登录、有交互的网页系统」而做。

**English TL;DR** — A visual web-action recorder for AI/RPA projects. It drives your *real* Chrome
(so you're already logged in), injects a recorder into every page and iframe, streams each action into
a local control panel where you can **edit / reorder / delete** steps, then exports `actions.jsonl`,
`steps.md` and a runnable `replay.js` — the structured context an LLM needs to write automation, plus a
ground truth to verify it. Ships as a **single .exe** (Node SEA, no runtime install).

```
┌─────────────────┐   actions    ┌──────────────────┐   edit/delete   ┌────────────────┐
│ 被录制的浏览器  │ ───────────▶ │ 控制台（本地）   │ ──────────────▶ │ steps.md       │
│ 真实 Chrome     │  (exposeBinding)│ 节点列表      │                 │ actions.jsonl  │
│ 已登录态        │              │ 实时、可编辑     │                 │ replay.js      │
└─────────────────┘              └──────────────────┘                 └────────────────┘
```

---

## 一、它解决的痛点

这些都是做企业内网页自动化时**真实撞过的墙**，不是为了列而列：

### 1. 「脚本一到登录页就死」
扫码登录、短信验证码、单点登录，录一次 cookie 就完事——但多数站点把登录态放在
**session cookie**（`JSESSIONID` 之类，浏览器一关就失效），`profile` 目录留不住；
换个工具重开，脚本就站在登录页上了。

→ 录制器启动时把 `state/storage_state.json` **显式注入**回浏览器，
profile + 快照双保险，人在前面扫码一次，后面的脚本才有得跑。

### 2. 「选择器地狱」
手写 `page.click('.a > div:nth-child(3) span')` 是最容易写错也最容易随改版失效的一步；
更坑的是**同名字段**：一个表单里同时有「法人证件号码」和「证件号码」，正则一宽就点前一个只读框，
页面不报错、就是不往下走。

→ 每个节点自动生成 **CSS 选择器 + 是否唯一**（`querySelectorAll(sel).length === 1`），
优先 `#id` → `[data-*]` → `[name]/[aria-label]` → 层级路径；不唯一的当场标 `⚠`，
在控制台里改一行就好，不用重录。

### 3. 「录完才发现多录了三步，只能重来」
纯日志式的录制器（输出一堆 console / jsonl）没法编辑：顺序错了、多点了一下、
把误触也录进去了——只能重录一遍整条流程。

→ 控制台是**可编辑的节点列表**：类型可改、文案/选择器/值可改、`↑ ↓` 调序、`✕` 删除，
改完立刻就是最终步骤；还能「保存 / 加载」多套录制集，下次接着改。

### 4. 「录制日志全是噪声」
`input` 的防抖回调和 `change` 事件会把同一个值记两遍，复选框还会记成 `value=on`，
一次操作出来十几行，人工梳理比手写还慢。

→ 内置去重（`选择器+值` 1.5 秒窗口）+ 语义过滤：复选框/单选框/按钮只记一次「点击」，
表单只记最终值。

### 5. 「做完的自动化，业务同事用不了」
交付物是 `npm install && node xxx.js`——对不写代码的同事等于没交付，
装 Node、装依赖、配环境、防火墙拦一手，一个环节卡住就退回人工。

→ 一条命令打成**单文件 exe**（Node SEA 注入本机 node.exe，不下载任何东西），
双击就用：不依赖 Node、不依赖 node_modules，Windows 自带 Edge 也能跑。

### 6. 「AI 写自动化，写完没法验证」
让大模型直接生成 Playwright 脚本，常见结果是元素定位靠猜、
跑起来点错按钮还"成功"了，人工逐个核对比手写还费。

→ 录制产物就是**给 AI 的结构化上下文**：真实选择器、唯一性、真实填写值、
页面 URL、以及可回放的 `replay.js`。AI 基于**事实**改脚本，改完可以立刻回放验证。

### 7. 「云浏览器 / 插件式工具在内网用不了」
政务、银行、企业内部系统：不能装浏览器插件、不能上云、不能连外网、
还要真实的浏览器指纹。

→ 全程**本机真实 Chrome + 独立用户目录**（不动你日常浏览器的登录状态），
控制台是本机 `127.0.0.1` 页面，窗口用 Chromium 应用模式打开——看起来就是个独立小程序，**零外网依赖**。

---

## 二、快速开始

### 方式 A：直接用 exe（推荐给非开发同学）

在 [Releases](https://github.com/bailan-valar/web-rpa-recorder/releases) 下载
`web-rpa-recorder-1.0.0-win-x64.zip`（33.4 MB），解压后双击 `Recorder.exe`。

> 首次运行 Windows 可能提示「已保护你的电脑」（exe 没有数字签名）→ 点 **更多信息 → 仍要运行**。

### 方式 B：源码运行

```bash
npm i                     # 只装 playwright-core（用你本机的 Chrome，不下载浏览器）
npm start                 # 起录制器
npm run demo              # 自检：录一遍内置测试页，验证整条链路
```

需要 Node ≥ 20，和本机已安装的 **Chrome 或 Edge**。

### 会开两个窗口

1. **控制台**（Chromium `--app` 模式，无地址栏）
2. **被录制的浏览器**

在控制台顶部填「录制网址」→ 点「打开并开始录制」→ 到浏览器里正常操作，节点实时出现在列表里。

### 命令行参数

```bash
node recorder.js                     # 起控制台，网址自己填
node recorder.js --url https://x.com # 启动即打开该网址
node recorder.js --port 7788         # 端口被占会自动往后找
node recorder.js --no-ui             # 不弹控制台窗口（只跑服务，适合服务器/调试）
node recorder.js --demo              # 自检
```

---

## 三、录完能得到什么

每次录制在 `runs/rec-<时间戳>/` 下产出：

| 文件 | 内容 | 给谁用 |
|---|---|---|
| `actions.jsonl` | 每个动作一行：`kind`、`selector`、`unique`、`value`、`frameUrl` | 程序 / AI |
| `actions.edited.jsonl` | 你编辑后的版本（「导出回放脚本」生成） | 程序 / AI |
| `steps.md` | 人读的步骤表格 | 人 / AI 读文档 |
| `replay.js` | 可直接 `node` 运行的回放脚本 | 立刻验证 |

外加 `saved/<名字>.json`：控制台「保存」出的录制集，下次「加载」继续改。

单条节点长这样：

```json
{
  "kind": "input",
  "selector": "#node_kazc0iz2 input",
  "unique": true,
  "text": "证件号码",
  "value": "3390********6932",
  "frameUrl": "https://example.com/accept#/form"
}
```

---

## 四、给 AI Agent 用的工作流

```
1. 人：在录制器里把流程跑一遍（含登录后的页面）
2. 导出 steps.md + actions.jsonl
3. AI：读 steps.md 理解业务，读 actions.jsonl 拿真实选择器与入参
4. AI：把「固定值」参数化成「变量」（证件号、手机号、金额…），产出自动化脚本
5. 人：跑 replay.js / 新脚本，用录制结果做 ground truth 对照
6. 站点改版 → 重录一次，diff 一下选择器，改脚本几分钟的事
```

这也是本项目的定位：**它不替你写自动化，它把「网页上到底发生了什么」变成机器可读的事实。**

---

## 五、实现要点（想二次开发看这里）

- **动作回传**：`ctx.exposeBinding('__recPush')` + `ctx.addInitScript(RECORDER)`。
  顺序不能反（binding 必须先于页面脚本存在），且注入覆盖**所有页面与 iframe**。
  不用页面自己 `fetch(localhost)` —— HTTPS 页面发 HTTP 请求会被混合内容拦掉。
- **实时列表**：控制台走 SSE（`/api/stream`）拿全量 state 重渲染；
  编辑/删除/排序都在服务端做（`PATCH/DELETE /api/actions/:i`、`POST /api/move`）。
- **录制器注入逻辑**：捕获阶段监听 `click / input / change / keydown`，
  打补丁监听 `pushState / replaceState / hashchange`（SPA 不记路由，回放会断）。
- **控制台窗口**：`spawn(chrome.exe, ['--app=http://127.0.0.1:<port>/', '--user-data-dir=...'])`，
  独立 profile，不抢被录浏览器的目录；无地址栏、零外网依赖。
- **打包**：`gen-ui.js` 内嵌 UI → `esbuild` 打成单 JS → 补 playwright-core 的动态 `require`
  （`browsers.json` / `package.json`） → `node --experimental-sea-config` → `postject` 注入 `node.exe`。

```
lib.js            启动真实 Chrome / Edge，注入登录态快照
recorder.js       本地服务 + 录制注入 + 控制台窗口 + 导出
recorder-ui.html  控制台界面（原生 JS，无框架）
gen-ui.js         把 html 内嵌成 ui-html.js（打包用）
build-exe.js      一键出单文件 exe
```

---

## 六、限制与注意事项

- **只支持 Chromium 系浏览器**（Chrome / Edge）；Firefox、Safari 未适配。
- **Windows x64 的 exe**。其他平台请用源码运行。
- 换机器 / 换目录 = 全新环境：`profile/`、`state/`、`saved/` 都不随 exe 走。
- 录制结果里可能有手机号、证件号、token 等真实数据：`runs/`、`saved/`、`profile/` 已加入 `.gitignore`，
  **不要**把这些目录上传或外发。
- 单页应用里 `iframe` 内的动作也能录，但选择器只在对应 `frameUrl` 下有效，回放时要注意切 frame。
- 站点改版后选择器会失效 —— 重录一次比改脚本快。

## 七、合规边界

- 本工具是**你自己的浏览器 + 你自己的账号**的操作辅助，不会绕过任何登录、验证码或风控。
- 客户端自动化在部分产品条款里属灰色地带：**低频、少量、自用**可以；
  大规模采集、绕过限流、群发消息请先确认合法性与对方条款。
- 录到的数据属于真实业务数据，处理需遵守所在地区的数据合规要求。

## License

MIT
