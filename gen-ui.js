// 把 recorder-ui.html 内嵌成一个 JS 模块（打包 exe 时没有磁盘文件可读）
// 生成：node gen-ui.js
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'recorder-ui.html'), 'utf8');
const out = `// 自动生成（gen-ui.js）—— 源文件 recorder-ui.html 的副本，供 exe 内嵌使用\nmodule.exports = ${JSON.stringify(html)};\n`;
fs.writeFileSync(path.join(__dirname, 'ui-html.js'), out, 'utf8');
console.log(`ui-html.js 已生成，${html.length} 字符`);
