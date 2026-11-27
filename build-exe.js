// 打包成单文件 exe（Node SEA：用本机 node.exe 注入，不下载任何东西）
//   node build-exe.js            → dist/Recorder.exe
// 步骤：内嵌 UI → esbuild 打成一个 JS → 补 playwright 的运行时 require → SEA blob → 注入 node.exe
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const say = (...a) => console.log(...a);

fs.mkdirSync(DIST, { recursive: true });

// 1. 内嵌 UI
execFileSync(process.execPath, [path.join(ROOT, 'gen-ui.js')], { stdio: 'inherit' });

// 2. esbuild 打包
const esbuild = path.join(ROOT, 'node_modules', 'esbuild', 'bin', 'esbuild');
say('[2/5] esbuild 打包…');
execFileSync(process.execPath, [esbuild, path.join(ROOT, 'recorder.js'),
  '--bundle', '--platform=node', '--target=node20', '--outfile=' + path.join(DIST, 'bundle.raw.js'),
  '--log-level=warning'], { stdio: 'inherit' });

// 3. 补 playwright-core 的运行时文件依赖（它用 path.join(__dirname/packageRoot, 'x.json') 动态 require，打包器抓不到）
say('[3/5] 注入 playwright 运行时资源…');
let code = fs.readFileSync(path.join(DIST, 'bundle.raw.js'), 'utf8');
const PW = path.join(ROOT, 'node_modules', 'playwright-core');
const inlined = [];
code = code.replace(
  /require\(\s*([\w$]+)\.default\.join\(\s*([\w$.]+)\s*,\s*["']([^"']+\.json)["']\s*\)\s*\)/g,
  (m, _ident, root, file) => {
    if (root === 'browser.referenceDir') return m;   // 走 channel 时不触发，先不动
    const p = path.join(PW, file);
    if (!fs.existsSync(p)) return m;
    inlined.push(`${root}${file}`);
    return `(${fs.readFileSync(p, 'utf8').trim()})`;
  });
if (!inlined.length) {
  say('  ! 没找到可内联的运行时 json —— 打包器输出可能变了，请检查');
} else {
  say(`  ✓ 内联 ${[...new Set(inlined)].join(', ')} (${inlined.length} 处)`);
}
fs.writeFileSync(path.join(DIST, 'bundle.js'), code, 'utf8');

// 4. 生成 SEA blob
say('[4/5] 生成 SEA blob…');
const seaCfg = { main: path.join(DIST, 'bundle.js'), output: path.join(DIST, 'sea-prep.blob'), disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false };
fs.writeFileSync(path.join(DIST, 'sea-config.json'), JSON.stringify(seaCfg, null, 2), 'utf8');
execFileSync(process.execPath, ['--experimental-sea-config', path.join(DIST, 'sea-config.json')], { stdio: 'inherit' });

// 5. 复制 node.exe → 注入 blob
say('[5/5] 生成 exe…');
const EXE = path.join(DIST, 'Recorder.exe');
fs.copyFileSync(process.execPath, EXE);
const postject = path.join(ROOT, 'node_modules', 'postject', 'dist', 'cli.js');
execFileSync(process.execPath, [postject, EXE, 'NODE_SEA_BLOB', path.join(DIST, 'sea-prep.blob'),
  '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
  '--overwrite'], { stdio: 'inherit' });

fs.rmSync(path.join(DIST, 'bundle.raw.js'), { force: true });
const mb = (n) => (n / 1024 / 1024).toFixed(1) + ' MB';
say(`\n✓ 完成: ${EXE}  (${mb(fs.statSync(EXE).size)})`);
say('  用法: Recorder.exe [--url https://xxx] [--port 7788] [--demo]');
say('  运行时数据（profile/ state/ runs/）落在 exe 所在目录。');
