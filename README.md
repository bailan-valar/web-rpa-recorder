# Web RPA Recorder

> ## 你点一遍，AI 就懂了。
>
> 不用会写代码，也不用会写提示词 —— 照常操作一遍网页，工具把「刚才到底点了什么」变成 AI 能直接读懂的事实，
> 再导出一份能立刻跑起来验证的脚本。

**Record it once. Then AI knows how.** — Most "AI + RPA" projects die on the handover: business users
can only describe what they do, and the AI can't see their internal, login-protected app, so it guesses
selectors and produces scripts that fail. This tool records a human doing the task in a **real Chrome**
(already logged in), streams each action into an editable step list, and exports `actions.jsonl` /
`steps.md` / `replay.js` — ground truth an LLM can build on, plus a runnable regression.
Ships as a single `.exe`.

```
业务同学：照常操作一遍          工具：翻译成事实                      AI：基于事实写自动化
┌────────────────────┐   ┌──────────────────────────┐   ┌────────────────────────┐
│ "每周点两百遍的那个活" │──▶│ 选择器 / 唯一性 / 顺序 / 入参 │──▶│ 参数化 → 生产脚本        │
│ 不用会写代码         │   │ 可在界面上改错节点           │   │ 回放对照 = 回归验证      │
└────────────────────┘   └──────────────────────────┘   └────────────────────────┘
```

---

## 一、最大的痛点：非开发同学不知道怎么让 AI 把 RPA 做好

三个角色**同时**卡住，谁都没错，但活儿推不动：

| 角色 | 他想干什么 | 实际卡在哪 |
|---|---|---|
| **业务同学** | 「这活儿每周要点两百遍，让 AI 自动跑」 | 只会截图 + 口述，说不清字段名、判据、异常情况；**更不知道 AI 需要什么才写得对** |
| **AI / LLM** | 照着描述写自动化脚本 | 看不到内网系统、拿不到 DOM、没有登录态；只能对着截图**猜**选择器 → 幻觉选择器、`nth-child` 乱序 |
| **开发** | 把需求落地 | 收到的是「帮我把这个流程自动化」，还得自己把系统重新摸一遍；返工成本全在自己身上 |

结果是一个熟悉的循环：AI 生成脚本 → 跑不通 → 业务方觉得「AI 不行」→ 开发觉得「还不如我自己写」→
又回到手工点。

**根因一句话：AI 缺的不是能力，是事实。**
真实 DOM、真实选择器、真实操作顺序、真实填写值、真实页面 URL —— 这些它一样都拿不到。

### 这个工具的答案：把「口述」换成「录制」

- 业务同学**不用学提示词、不用描述 DOM**，照常操作一遍就行；
- 每个动作自动带 **CSS 选择器 + 唯一性校验 + 真实填写值 + 所在页面**，是事实不是猜测；
- 录错了**在控制台里改**（改类型/选择器/值、调序、删除），非开发同学也能自己纠错，不用改代码；
- 导出 `replay.js` **立刻能跑**：跑通 = 这份事实是对的，AI 后面再怎么改都有基准。

### 三种「让 AI 做 RPA」的路子，差别在交付物

| 方式 | 业务同学的成本 | AI 拿到什么 | 结果稳定性 |
|---|---|---|---|
| 口述 / 截图 给 AI | 低，但要来回解释十几轮 | 猜测 | 差：选择器基本靠猜，改两次就废 |
| 让 AI 直接操作浏览器（agentic：AI 自己点） | 低 | 实时页面 | 每步都要模型推理：慢、贵、不可审计；遇登录/验证码/风控就断 |
| **录制一遍给 AI（本工具）** | **极低：操作一遍** | 真实选择器/顺序/入参/URL | 生成的是**确定性脚本**，秒级执行、可 diff、可回归 |

> 结论：Agentic 适合「探索型」任务；**重复型 RPA 要的是确定性脚本**，而确定性脚本的前提是
> 有人先把事实录下来。这也是本项目只做「录制 + 可编辑步骤」、不吹「AI 全自动点网页」的原因。

具体的交接做法（含可直接复制的提示词模板）见 **[docs/for-business-users.md](docs/for-business-users.md)**。

---

## 二、其余几个真实痛点

顺带解决的（都是做企业内网页自动化真撞过的墙）：

1. **「脚本一到登录页就死」** —— 扫码/短信/SSO 之后，登录态往往是 session cookie（关浏览器就失效），
   `profile` 目录留不住。录制器启动时显式注入 `state/storage_state.json`，人扫码一次，脚本才有得跑。
2. **「选择器地狱」** —— 一个表单里同时有「法人证件号码」和「证件号码」，正则一宽就点前一个只读框，
   页面不报错、就是不往下走。每个节点自动生成选择器并校验唯一性，不唯一当场标 `⚠`。
3. **「录错只能重来」** —— 纯日志式录制没法编辑。这里是可编辑节点列表，改完立刻就是最终步骤，还能保存/加载多套。
4. **「日志全是噪声」** —— `input` 防抖 + `change` 会把同一个值记两遍，复选框记成 `value=on`。
   内置去重与语义过滤：复选框只记一次点击，输入只记最终值。
5. **「做完的自动化，业务同事用不了」** —— 交付物是 `npm install`，对不写代码的同事等于没交付。
   一条命令打成单文件 exe，双击就用。
6. **「云浏览器 / 插件式工具在内网用不了」** —— 政务、银行、企业内部系统：不能装插件、不能上云。
   全程本机真实 Chrome + 独立 profile，控制台是本机 `127.0.0.1`，零外网依赖。

---

## 三、快速开始

### 方式 A：直接用 exe（给非开发同学）

在 [Releases](https://github.com/bailan-valar/web-rpa-recorder/releases) 下载
`web-rpa-recorder-1.0.0-win-x64.zip`（33.4 MB），解压后双击 `Recorder.exe`。

> 首次运行 Windows 可能提示「已保护你的电脑」（exe 未签名）→ 点 **更多信息 → 仍要运行**。

### 方式 B：源码运行

```bash
npm i          # 只装 playwright-core（用你本机的 Chrome，不下载浏览器）
npm start      # 起录制器
npm run demo   # 自检：录一遍内置测试页，验证整条链路
```

需要 Node ≥ 20，和本机已安装的 **Chrome 或 Edge**。

### 会开两个窗口

1. **控制台**（Chromium `--app` 模式，无地址栏，看着像个独立小程序）
2. **被录制的浏览器**

控制台顶部填「录制网址」→ 点「打开并开始录制」→ 到浏览器里正常操作，节点实时出现在列表里。

```bash
node recorder.js                      # 起控制台，网址自己填
node recorder.js --url https://x.com  # 启动即打开该网址
node recorder.js --port 7788          # 端口被占会自动往后找
node recorder.js --no-ui              # 不弹控制台窗口（调试/服务器用）
node recorder.js --demo               # 自检
```

---

## 四、录完能得到什么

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

`unique: true` 不是猜的 —— 录制时就校验过 `document.querySelectorAll(selector).length === 1`。

---

## 五、给 AI Agent 的工作流

```
1. 业务同学：在录制器里把流程跑一遍（含登录后的页面）
2. 导出 steps.md + actions.jsonl
3. AI：读 steps.md 理解业务，读 actions.jsonl 拿真实选择器与入参
4. AI：把「固定值」参数化成「变量」（证件号、手机号、金额…），产出自动化脚本
5. 人：跑 replay.js / 新脚本，用录制结果做 ground truth 对照
6. 站点改版 → 重录一次，diff 选择器，改脚本几分钟的事
```

> 它不替你写自动化，它把「网页上到底发生了什么」变成机器可读的事实。

---

## 六、实现要点（二次开发看这里）

- **动作回传**：`ctx.exposeBinding('__recPush')` + `ctx.addInitScript(RECORDER)`。
  顺序不能反（binding 必须先于页面脚本存在），且注入覆盖**所有页面与 iframe**。
  不用页面自己 `fetch(localhost)` —— HTTPS 页面发 HTTP 请求会被混合内容拦掉。
- **实时列表**：控制台走 SSE（`/api/stream`）拿全量 state 重渲染；编辑/删除/排序都在服务端做
  （`PATCH/DELETE /api/actions/:i`、`POST /api/move`）。
- **录制器注入逻辑**：捕获阶段监听 `click / input / change / keydown`，打补丁监听
  `pushState / replaceState / hashchange`（SPA 不记路由，回放会断）。
- **控制台窗口**：`spawn(chrome.exe, ['--app=http://127.0.0.1:<port>/', '--user-data-dir=...'])`，
  独立 profile，不抢被录浏览器的目录；无地址栏、零外网依赖。
- **打包**：`gen-ui.js` 内嵌 UI → `esbuild` 打成单 JS → 补 playwright-core 的动态 `require`
  → `node --experimental-sea-config` → `postject` 注入 `node.exe`。

```
lib.js            启动真实 Chrome / Edge，注入登录态快照
recorder.js       本地服务 + 录制注入 + 控制台窗口 + 导出
recorder-ui.html  控制台界面（原生 JS，无框架）
gen-ui.js         把 html 内嵌成 ui-html.js（打包用）
build-exe.js      一键出单文件 exe
docs/             给业务同学的一页纸 + AI 提示词模板
examples/         一次真实录制的产物示例
```

---

## 七、限制与注意事项

- **只支持 Chromium 系浏览器**（Chrome / Edge）；Firefox、Safari 未适配。
- **Windows x64 的 exe**；其他平台请用源码运行。
- 换机器 / 换目录 = 全新环境：`profile/`、`state/`、`saved/` 都不随 exe 走。
- 录制结果里可能有手机号、证件号、token 等真实数据：`runs/`、`saved/`、`profile/` 已在 `.gitignore`，
  **不要**外发或提交。
- SPA 里 `iframe` 内的动作也能录，但选择器只在对应 `frameUrl` 下有效，回放时注意切 frame。
- 站点改版后选择器会失效 —— 重录一次比改脚本快。

## 八、合规边界

- 本工具是**你自己的浏览器 + 你自己的账号**的操作辅助，不绕过任何登录、验证码或风控。
- 客户端自动化在部分产品条款里属灰色地带：**低频、少量、自用**可以；
  大规模采集、绕过限流、群发消息请先确认合法性与对方条款。
- 录到的数据属于真实业务数据，处理需遵守所在地区的数据合规要求。

## License

MIT
