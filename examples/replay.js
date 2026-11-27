// 自动生成：录制回放 20261127-163319
const { launch } = require('../lib');
const STEPS = [
  {
    "kind": "navigate",
    "selector": null,
    "frameUrl": "http://127.0.0.1:7801/test"
  },
  {
    "kind": "click",
    "selector": "#name",
    "frameUrl": "http://127.0.0.1:7801/test"
  },
  {
    "kind": "key",
    "selector": "#name",
    "value": "Tab",
    "frameUrl": "http://127.0.0.1:7801/test"
  },
  {
    "kind": "input",
    "selector": "#name",
    "value": "张三",
    "frameUrl": "http://127.0.0.1:7801/test"
  },
  {
    "kind": "select",
    "selector": "#city",
    "text": "杭州 宁波 温州",
    "value": "宁波",
    "frameUrl": "http://127.0.0.1:7801/test"
  },
  {
    "kind": "click",
    "selector": "#agree",
    "frameUrl": "http://127.0.0.1:7801/test"
  },
  {
    "kind": "click",
    "selector": "#submit",
    "text": "提交",
    "frameUrl": "http://127.0.0.1:7801/test"
  }
];

(async () => {
  const ctx = await launch();
  const page = ctx.pages()[0] || await ctx.newPage();
  let cur = '';
  for (let i = 0; i < STEPS.length; i++) {
    const s = STEPS[i];
    try {
      if (s.kind === 'navigate' && s.frameUrl && s.frameUrl !== cur) { await page.goto(s.frameUrl, { waitUntil: 'domcontentloaded' }); cur = page.url(); }
      else if (s.kind === 'click') {
        const loc = s.selector ? page.locator(s.selector).first() : null;
        if (loc && await loc.count()) await loc.click({ timeout: 8000 });
        else if (s.text) await page.getByText(s.text, { exact: false }).first().click({ timeout: 8000 });
        else throw new Error('找不到元素');
      } else if (s.kind === 'input') await page.locator(s.selector).first().fill(s.value || '', { timeout: 8000 });
      else if (s.kind === 'select') await page.locator(s.selector).first().selectOption(s.value);
      else if (s.kind === 'key') { if (s.selector) await page.locator(s.selector).first().press(s.value); else await page.keyboard.press(s.value); }
      console.log('✓ ' + (i + 1) + ' ' + s.kind + ' ' + (s.selector || s.frameUrl || ''));
    } catch (e) { console.log('✗ ' + (i + 1) + ' ' + s.kind + ' ' + (s.selector || '') + ' — ' + e.message.split('\n')[0]); break; }
    await page.waitForTimeout(700);
  }
  await require('../lib').waitEnter('回放结束，按 Enter 关闭…');
  await ctx.close();
})();
