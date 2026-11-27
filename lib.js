// 启动真实 Chrome（独立 profile），供录制器使用
//
// 为什么不用 npm 的 bundled chromium：
//   1) 真实 Chrome 指纹正常，政务/银行/企业后台不容易被拦；
//   2) 企业终端常常拦下载，装不了 playwright 自带浏览器；
//   3) 用户自己的机器上几乎一定有 Chrome 或 Edge。
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

// 打包成 exe（Node SEA / pkg）后 __dirname 在虚拟快照里不可写，
// 运行时数据（profile / state / runs）要落在 exe 所在目录。
function baseDir() {
  try { if (require('node:sea').isSea()) return path.dirname(process.execPath); } catch (e) {}
  if (process.pkg) return path.dirname(process.execPath);
  return __dirname;
}

const ROOT = baseDir();
const PROFILE_DIR = path.join(ROOT, 'profile');   // 浏览器用户目录（cookie / localStorage 都在这里）
const STATE_DIR = path.join(ROOT, 'state');       // 可选：storage_state.json 快照
const RUNS_DIR = path.join(ROOT, 'runs');         // 每次录制的产物

function ensureDirs() {
  for (const d of [PROFILE_DIR, STATE_DIR, RUNS_DIR]) fs.mkdirSync(d, { recursive: true });
}

function nowStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function launch({ headless = false, useState = true } = {}) {
  ensureDirs();
  const baseOpts = {
    headless,
    viewport: null,
    locale: 'zh-CN',
    acceptDownloads: true,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      '--start-maximized',
      '--disable-blink-features=AutomationControlled',   // 别让站点一眼看出是自动化
      '--no-default-browser-check',
      '--no-first-run',
    ],
  };

  let ctx;
  try {
    ctx = await chromium.launchPersistentContext(PROFILE_DIR, { ...baseOpts, channel: 'chrome' });
  } catch (e) {
    // 没装 Chrome 的机器退回 Edge（Windows 自带 Chromium）
    console.log('  [浏览器] 启动 Chrome 失败，改用 Edge：', String(e.message).split('\n')[0]);
    ctx = await chromium.launchPersistentContext(PROFILE_DIR, { ...baseOpts, channel: 'msedge' });
  }
  ctx.setDefaultTimeout(30000);

  // 很多站的登录态是 SESSION cookie（关浏览器即失效），profile 目录留不住。
  // 存过的 storage_state.json 必须在每次启动时显式注入，否则隔天就掉登录。
  const stateFile = path.join(STATE_DIR, 'storage_state.json');
  if (useState && fs.existsSync(stateFile)) {
    try {
      const st = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (st.cookies && st.cookies.length) {
        await ctx.addCookies(st.cookies);
        console.log(`  [登录态] 已从 storage_state.json 注入 ${st.cookies.length} 条 cookie`);
      }
    } catch (e) {
      console.log('  [登录态] storage_state.json 读取失败：', e.message);
    }
  }
  return ctx;
}

// 等待终端里按 Enter；非交互运行（后台进程）时永不 resolve，靠窗口关闭收尾
function waitEnter(prompt) {
  if (!process.stdin.isTTY) return new Promise(() => {});
  return new Promise((resolve) => {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, () => { rl.close(); resolve(); });
  });
}

module.exports = { ROOT, PROFILE_DIR, STATE_DIR, RUNS_DIR, ensureDirs, nowStamp, launch, waitEnter };
