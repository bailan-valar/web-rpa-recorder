// 网页操作录制器：录 → 出节点列表 → 在网页上删/改 → 导出回放脚本
//   node recorder.js                                  # 录浙江政务服务网首页（带登录态）
//   node recorder.js --url https://xxx --port 7788
//   node recorder.js --demo                           # 自检：自动点一遍内置测试页
//   控制台: http://127.0.0.1:7788
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');
const { launch, RUNS_DIR, ROOT, nowStamp } = require('./lib');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes('--' + k);

let PORT = Number(arg('port', 7788));
const TARGET = arg('url', '');
const DEMO = flag('demo');
const NO_UI = flag('no-ui');          // 不弹控制台窗口（只跑服务）

const stamp = nowStamp();
const DIR = path.join(RUNS_DIR, `rec-${stamp}`);
fs.mkdirSync(DIR, { recursive: true });
const SAVED_DIR = path.join(ROOT, 'saved');
fs.mkdirSync(SAVED_DIR, { recursive: true });
const RAW = path.join(DIR, 'actions.raw.jsonl');
fs.writeFileSync(RAW, '');

const state = { actions: [], recording: true, targetUrl: TARGET, runDir: DIR, saved: [], startedAt: new Date().toISOString() };
const clients = new Set();
const say = (...a) => console.log(...a);

// ---------- 录制结果的保存/加载（<exe目录>/saved/*.json）----------
function listSaved() {
  try {
    return fs.readdirSync(SAVED_DIR).filter((f) => f.endsWith('.json')).map((f) => {
      try {
        const j = JSON.parse(fs.readFileSync(path.join(SAVED_DIR, f), 'utf8'));
        return { name: j.name || f.replace(/\.json$/, ''), count: (j.actions || []).length, savedAt: j.savedAt, url: j.url };
      } catch (e) { return null; }
    }).filter(Boolean).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  } catch (e) { return []; }
}
const safeName = (n) => String(n || '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) || 'rec';
function saveNamed(name) {
  const safe = safeName(name);
  const payload = { name: safe, url: state.targetUrl, savedAt: new Date().toLocaleString('zh-CN'), actions: state.actions };
  fs.writeFileSync(path.join(SAVED_DIR, `${safe}.json`), JSON.stringify(payload, null, 2), 'utf8');
  state.saved = listSaved();
  broadcast();
  return safe;
}
function loadNamed(name) {
  const p = path.join(SAVED_DIR, `${safeName(name)}.json`);
  if (!fs.existsSync(p)) throw new Error('没有这个保存: ' + name);
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  state.actions = (j.actions || []).map((a, i) => ({ ...a, i }));
  if (j.url) state.targetUrl = j.url;
  broadcast();
  return state;
}
function loadFromText(text, url) {
  let arr;
  const t = String(text || '').trim();
  if (t.startsWith('[') || t.startsWith('{')) {
    const j = JSON.parse(t);
    arr = Array.isArray(j) ? j : (j.actions || []);
  } else {
    arr = t.split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  }
  if (!Array.isArray(arr)) throw new Error('内容不是节点数组');
  state.actions = arr.map((a, i) => ({ ...a, i }));
  if (url) state.targetUrl = url;
  broadcast();
  return state;
}

// ---------- 控制台窗口（Chromium --app 模式，独立窗口、无地址栏）----------
function findBrowser() {
  const cands = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ];
  for (const c of cands) { try { if (fs.existsSync(c)) return c; } catch (e) {} }
  return null;
}
function openAppWindow(port) {
  if (NO_UI) return;
  const exe = findBrowser();
  if (!exe) { say('  ! 没找到 Chrome/Edge，请手动打开控制台地址'); return; }
  const uiProfile = path.join(ROOT, '.ui-profile');
  try {
    const child = spawn(exe, [
      `--app=http://127.0.0.1:${port}/`,
      `--user-data-dir=${uiProfile}`,
      '--window-size=1360,900',
      '--no-first-run', '--no-default-browser-check', '--disable-features=Translate',
    ], { detached: true, stdio: 'ignore' });
    child.unref();
    say('  已打开控制台窗口');
  } catch (e) {
    say('  ! 打开控制台窗口失败:', e.message);
  }
}

function broadcast() {
  const data = `data: ${JSON.stringify(state)}\n\n`;
  for (const res of clients) { try { res.write(data); } catch (e) {} }
}

function pushAction(rec) {
  const a = {
    i: state.actions.length,
    kind: rec.kind,
    ts: new Date().toISOString(),
    frameUrl: rec.frameUrl,
    isTop: rec.isTop,
    selector: rec.selector || null,
    unique: rec.unique,
    tag: rec.tag,
    text: rec.text,
    label: rec.label,
    id: rec.id,
    value: rec.value,
    key: rec.key,
    how: rec.how,
  };
  state.actions.push(a);
  fs.appendFileSync(RAW, JSON.stringify(a) + '\n');
  broadcast();
  const human = a.kind === 'click' ? `点击「${a.text || a.label || a.id || a.tag}」`
    : a.kind === 'input' ? `填写 ${a.label || a.selector} = ${a.value}`
      : a.kind === 'key' ? `按键 ${a.key}` : a.kind === 'navigate' ? `跳转 ${a.frameUrl}` : a.kind;
  say(`  + [${a.i + 1}] ${human}`);
}

// ---------- 注入到页面的记录器 ----------
const RECORDER = () => {
  if (window.__ZJ_REC_ACTIVE) return;
  window.__ZJ_REC_ACTIVE = true;
  const push = (p) => { try { window.__recPush && window.__recPush(p); } catch (e) {} };
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

  function cssPath(el) {
    if (!(el instanceof Element)) return null;
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id) && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id);
    for (const attr of ['data-testid', 'data-id', 'name', 'aria-label', 'placeholder']) {
      const v = el.getAttribute && el.getAttribute(attr);
      if (v && v.length < 60) {
        const sel = `${el.tagName.toLowerCase()}[${attr}="${CSS.escape(v)}"]`;
        if (document.querySelectorAll(sel).length === 1) return sel;
      }
    }
    const parts = [];
    let cur = el;
    for (let i = 0; i < 7 && cur && cur instanceof Element; i++) {
      let p = cur.tagName.toLowerCase();
      if (cur.id && /^[A-Za-z][\w-]*$/.test(cur.id)) { parts.unshift('#' + CSS.escape(cur.id)); break; }
      const cls = Array.from(cur.classList || []).filter((c) => /^[A-Za-z][\w-]*$/.test(c)).slice(0, 2);
      if (cls.length) p += '.' + cls.map((c) => CSS.escape(c)).join('.');
      const parent = cur.parentElement;
      if (parent) {
        const same = Array.from(parent.children).filter((s) => s.tagName === cur.tagName);
        if (same.length > 1) p += `:nth-of-type(${same.indexOf(cur) + 1})`;
      }
      parts.unshift(p);
      cur = cur.parentElement;
    }
    const sel = parts.join(' > ');
    try { return document.querySelector(sel) === el ? sel : null; } catch (e) { return null; }
  }

  const lastByEl = new WeakMap();
  function describe(el, ev) {
    if (!(el instanceof Element)) return {};
    const sel = cssPath(el);
    let unique = false;
    try { unique = !!sel && document.querySelectorAll(sel).length === 1; } catch (e) {}
    return {
      tag: el.tagName.toLowerCase(), selector: sel, unique,
      id: el.id || undefined,
      text: clean(el.innerText || el.textContent).slice(0, 80) || undefined,
      label: (el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder'))) || undefined,
      click: ev ? { x: Math.round(ev.clientX), y: Math.round(ev.clientY) } : undefined,
    };
  }
  const frame = () => ({ frameUrl: location.href, isTop: window.top === window, title: document.title });

  document.addEventListener('click', (ev) => {
    const raw = ev.target;
    const el = (raw.closest && raw.closest('a,button,[role=button],li,td,label,input,select,div,span')) || raw;
    const rec = { kind: 'click', ...frame(), ...describe(el, ev) };
    const key = (rec.selector || '') + '|' + (rec.text || '');
    const last = lastByEl.get(el);
    if (last && last.key === key && Date.now() - last.at < 700) return;
    lastByEl.set(el, { key, at: Date.now() });
    push(rec);
  }, true);

  const timers = new WeakMap();
  const recentPush = new Map();      // selector|value → 时间，用于去重（input 与 change 会重复触发）
  const dedupe = (key) => {
    const now = Date.now();
    const at = recentPush.get(key);
    if (at && now - at < 1500) return false;
    recentPush.set(key, now);
    if (recentPush.size > 300) recentPush.clear();
    return true;
  };
  // 复选框/单选框/按钮类由 click 事件表达，不再记 value
  const SKIP_TYPES = ['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'hidden'];

  const flush = (el) => {
    if (!(el instanceof Element)) return;
    const t = ((el.getAttribute && el.getAttribute('type')) || '').toLowerCase();
    if (SKIP_TYPES.includes(t)) return;
    if (!('value' in el) || el.value === undefined) return;
    const d = describe(el);
    const val = t === 'password' ? '***' : String(el.value).slice(0, 200);
    if (!dedupe(`${d.selector}|${val}`)) return;
    push({ kind: 'input', ...frame(), ...d, value: val });
  };
  document.addEventListener('input', (ev) => {
    const el = ev.target; const old = timers.get(el); if (old) clearTimeout(old);
    timers.set(el, setTimeout(() => flush(el), 600));
  }, true);
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el && el.tagName === 'SELECT') {
      const d = describe(el);
      const val = String(el.value).slice(0, 200);
      if (dedupe(`${d.selector}|${val}`)) push({ kind: 'select', ...frame(), ...d, value: val });
    } else flush(el);
  }, true);

  document.addEventListener('keydown', (ev) => {
    if (!['Enter', 'Escape', 'Tab'].includes(ev.key)) return;
    push({ kind: 'key', ...frame(), key: ev.key, ...describe(ev.target) });
  }, true);

  const nav = (how) => push({ kind: 'navigate', ...frame(), how });
  window.addEventListener('hashchange', () => nav('hashchange'));
  for (const fn of ['pushState', 'replaceState']) {
    const orig = history[fn];
    if (orig) history[fn] = function (...a) { const r = orig.apply(this, a); setTimeout(() => nav(fn), 0); return r; };
  }
  window.addEventListener('pageshow', () => nav('pageshow'));
};

// ---------- 控制台界面 / 测试页 ----------
const TEST_PAGE = `<!doctype html><meta charset=utf-8><title>录制测试页</title>
<body style="font:14px system-ui;padding:40px;max-width:520px">
<h3>录制测试页</h3>
<label>姓名 <input id="name" placeholder="请输入姓名"></label><p>
<label>城市 <select id="city"><option>杭州</option><option>宁波</option><option>温州</option></select></label><p>
<label><input type="checkbox" id="agree"> 我已阅读</label><p>
<button id="submit" onclick="document.getElementById('out').textContent='已提交 '+document.getElementById('name').value">提交</button>
<p id="out" style="color:#1e7d3a"></p>
</body>`;

function serveFile(res, file, type) {
  fs.readFile(file, (e, buf) => {
    if (e) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': type }); res.end(buf);
  });
}
// 打包成 exe 后没有磁盘上的 html：优先读文件（开发时改完刷新即生效），读不到用内嵌副本
let UI_HTML = null;
function uiHtml() {
  if (UI_HTML) return UI_HTML;
  try { UI_HTML = fs.readFileSync(path.join(__dirname, 'recorder-ui.html'), 'utf8'); }
  catch (e) { UI_HTML = require('./ui-html'); }
  return UI_HTML;
}
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const p = u.pathname;
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    let payload = {};
    try { payload = body ? JSON.parse(body) : {}; } catch (e) {}
    try {
      if (p === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(uiHtml()); }
      if (p === '/test') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(TEST_PAGE); }

      if (p === '/api/state') return json(res, 200, state);
      if (p === '/api/saved') return json(res, 200, { items: listSaved() });
      if (p === '/api/save' && req.method === 'POST') return json(res, 200, { name: saveNamed(payload.name), items: listSaved() });
      if (p === '/api/load' && req.method === 'POST') return json(res, 200, loadNamed(payload.name));
      if (p === '/api/save-delete' && req.method === 'POST') {
        const f = path.join(SAVED_DIR, `${safeName(payload.name)}.json`);
        if (fs.existsSync(f)) fs.unlinkSync(f);
        return json(res, 200, { items: listSaved() });
      }
      if (p === '/api/import' && req.method === 'POST') return json(res, 200, loadFromText(payload.text, payload.url));
      if (p === '/api/url' && req.method === 'POST') {
        (async () => {
          try {
            const url = String(payload.url || '').trim();
            if (!/^https?:\/\//i.test(url)) throw new Error('网址要以 http(s):// 开头');
            if (!recPage || recPage.isClosed()) recPage = await ctxRef.newPage();
            await recPage.bringToFront().catch(() => {});
            await recPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
            state.targetUrl = url;
            state.recording = true;
            broadcast();
            say(`  打开: ${url}`);
            json(res, 200, state);
          } catch (e) { json(res, 500, { error: e.message }); }
        })();
        return;
      }
      if (p === '/api/quit' && req.method === 'POST') {
        json(res, 200, { ok: true });
        setTimeout(async () => {
          try { writeOutputs(false); } catch (e) {}
          try { await ctxRef.close(); } catch (e) {}
          process.exit(0);
        }, 200);
        return;
      }
      if (p === '/api/stream') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify(state)}\n\n`);
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (p === '/api/download') {
        const f = path.join(DIR, 'actions.edited.jsonl');
        if (!fs.existsSync(f)) { res.writeHead(404); return res.end('先导出一次'); }
        res.writeHead(200, { 'content-type': 'application/x-ndjson', 'content-disposition': 'attachment; filename="actions.jsonl"' });
        return res.end(fs.readFileSync(f));
      }
      const mAct = p.match(/^\/api\/actions\/(\d+)$/);
      if (mAct) {
        const i = Number(mAct[1]);
        if (!state.actions[i]) return json(res, 404, { error: 'no such action' });
        if (req.method === 'PATCH') {
          Object.assign(state.actions[i], payload);
          broadcast();
          return json(res, 200, state);
        }
        if (req.method === 'DELETE') {
          state.actions.splice(i, 1);
          state.actions.forEach((a, k) => { a.i = k; });
          broadcast();
          return json(res, 200, state);
        }
      }
      if (p === '/api/move' && req.method === 'POST') {
        const { from, to } = payload;
        if (from >= 0 && to >= 0 && from < state.actions.length && to < state.actions.length) {
          const [x] = state.actions.splice(from, 1);
          state.actions.splice(to, 0, x);
          state.actions.forEach((a, k) => { a.i = k; });
        }
        broadcast();
        return json(res, 200, state);
      }
      if (p === '/api/clear' && req.method === 'POST') {
        state.actions = [];
        broadcast();
        return json(res, 200, state);
      }
      if (p === '/api/finish' && req.method === 'POST') {
        state.recording = false;
        writeOutputs(false);
        broadcast();
        return json(res, 200, { state, dir: DIR });
      }
      if (p === '/api/export' && req.method === 'POST') {
        writeOutputs(true);
        return json(res, 200, { dir: DIR });
      }
      json(res, 404, { error: 'not found' });
    } catch (e) {
      json(res, 500, { error: e.message });
    }
  });
});

// ---------- 产物 ----------
function writeOutputs(edited) {
  const list = state.actions;
  fs.writeFileSync(path.join(DIR, edited ? 'actions.edited.jsonl' : 'actions.jsonl'), list.map((a) => JSON.stringify(a)).join('\n') + '\n', 'utf8');

  const KIND = { click: '点击', input: '填写', select: '选择', key: '按键', navigate: '跳转' };
  const md = ['# 录制步骤', '', `- 起点: ${state.targetUrl || TARGET || '(未填)'}`, `- 节点: ${list.length}`, `- 导出: ${new Date().toLocaleString('zh-CN')}`, '',
    '| # | 类型 | 元素 | 选择器 | 值/按键 |', '|---|---|---|---|---|',
    ...list.map((a, i) => `| ${i + 1} | ${KIND[a.kind] || a.kind} | ${(a.text || a.label || a.tag || '').replace(/\|/g, '/')} | \`${(a.selector || '').replace(/\|/g, '/')}\` | ${String(a.kind === 'key' ? a.key : a.value || '').replace(/\|/g, '/')} |`)];
  fs.writeFileSync(path.join(DIR, 'steps.md'), md.join('\n'), 'utf8');

  // 生成可独立运行的回放脚本
  const steps = list.map((a) => ({ kind: a.kind, selector: a.selector, text: a.text, value: a.kind === 'key' ? a.key : a.value, frameUrl: a.frameUrl }));
  const libPath = './' + path.relative(DIR, path.join(__dirname, 'lib')).replace(/\\/g, '/');
  const replay = `// 自动生成：录制回放 ${stamp}
const { launch } = require('${libPath}');
const STEPS = ${JSON.stringify(steps, null, 2)};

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
    } catch (e) { console.log('✗ ' + (i + 1) + ' ' + s.kind + ' ' + (s.selector || '') + ' — ' + e.message.split('\\n')[0]); break; }
    await page.waitForTimeout(700);
  }
  await require('${libPath}').waitEnter('回放结束，按 Enter 关闭…');
  await ctx.close();
})();
`;
  fs.writeFileSync(path.join(DIR, 'replay.js'), replay, 'utf8');
  say(`  产物: ${DIR} (actions.jsonl / steps.md / replay.js)`);
}

// ---------- 启动 ----------
let recPage = null;
let ctxRef = null;

(async () => {
  // 端口被占就往后找
  for (let i = 0; i < 20; i++) {
    const ok = await new Promise((resolve) => {
      const onErr = (e) => { server.removeListener('listening', onOk); resolve(e.code !== 'EADDRINUSE'); };
      const onOk = () => { server.removeListener('error', onErr); resolve(true); };
      server.once('error', onErr);
      server.once('listening', onOk);
      server.listen(PORT + i, '127.0.0.1');
    });
    if (ok && server.listening) { PORT = PORT + i; break; }
  }
  say(`\n控制台: http://127.0.0.1:${PORT}`);
  say('  · 在控制台窗口里填「录制网址」→ 点「打开并开始录制」');
  say('  · 节点可改可删，结果可保存/加载\n');

  ctxRef = await launch();
  await ctxRef.exposeBinding('__recPush', (_s, payload) => pushAction(payload));
  await ctxRef.addInitScript(RECORDER);

  recPage = ctxRef.pages()[0] || (await ctxRef.newPage());
  const startUrl = DEMO ? `http://127.0.0.1:${PORT}/test` : (TARGET || 'about:blank');
  if (startUrl !== 'about:blank') state.targetUrl = startUrl;
  await recPage.goto(startUrl, { waitUntil: 'domcontentloaded' }).catch((e) => say('[warn]', e.message));
  openAppWindow(PORT);

  ctxRef.on('close', () => { state.recording = false; writeOutputs(false); broadcast(); say('浏览器已关闭，已保存。'); process.exit(0); });

  if (DEMO) {
    await recPage.waitForTimeout(1500);
    await recPage.click('#name'); await recPage.fill('#name', '张三'); await recPage.keyboard.press('Tab');
    await recPage.waitForTimeout(800);
    await recPage.selectOption('#city', '宁波');
    await recPage.waitForTimeout(600);
    await recPage.click('#agree');
    await recPage.waitForTimeout(600);
    await recPage.click('#submit');
    await recPage.waitForTimeout(800);
    say(`  demo 完成，共 ${state.actions.length} 个节点`);
  }
})().catch((e) => { console.error('启动失败:', e); process.exit(1); });
