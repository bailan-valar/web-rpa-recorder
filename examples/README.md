# 示例录制

这是一次「自检 demo」的真实产物：在内置测试页（`/test`）上输入姓名、选城市、勾选、提交。

| 文件 | 说明 |
|---|---|
| `steps.md` | 人读的步骤表 |
| `actions.edited.jsonl` | 每个动作一行（`kind` / `selector` / `unique` / `value` / `frameUrl`） |
| `replay.js` | 可直接回放的脚本 |

回放（先起录制器或任意 http 服务提供测试页均可，选择器是页面内的 `#name` / `#city` / `#submit`）：

```bash
node examples/replay.js
```

看 `actions.edited.jsonl` 就能感受到给 AI 的上下文长什么样：

```json
{"i":1,"kind":"click","selector":"#name","unique":true,"text":"请输入姓名","label":"请输入姓名",…}
{"i":3,"kind":"input","selector":"#name","unique":true,"value":"张三",…}
{"i":4,"kind":"select","selector":"#city","unique":true,"value":"宁波",…}
```

注意 `unique: true` —— 录制时就校验过 `document.querySelectorAll(selector).length === 1`，
不是猜的。
