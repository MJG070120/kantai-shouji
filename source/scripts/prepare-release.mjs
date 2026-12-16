#!/usr/bin/env node
/**
 * 准备 GitHub Pages 发布目录。
 *
 * 发布根目录包含：
 *   - dist/ 中的静态站点（放在仓库根目录，供 GitHub Pages 直接托管）
 *   - README.md（项目说明）
 *   - source/（完整源代码，便于在 GitHub 上查看和维护）
 *
 * 令牌、.env、本地测试数据、QA 脚本、截图和 node_modules 永远不会被复制。
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, '..');
const dist = path.join(root, 'dist');
const release = path.join(root, '.release');

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/index.html 不存在。请先运行 npm run build。');
  process.exit(1);
}

rmSync(release, { recursive: true, force: true });
mkdirSync(release, { recursive: true });
cpSync(dist, release, { recursive: true });
cpSync(path.join(root, 'README.md'), path.join(release, 'README.md'));

const sourceDir = path.join(release, 'source');
mkdirSync(sourceDir, { recursive: true });

const sourceFiles = [
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'vitest.config.ts',
  'index.html',
  '.gitignore',
  'README.md',
];
for (const file of sourceFiles) {
  const from = path.join(root, file);
  if (existsSync(from)) cpSync(from, path.join(sourceDir, file));
}
for (const dir of ['src', 'public', 'scripts']) {
  const from = path.join(root, dir);
  if (existsSync(from)) {
    cpSync(from, path.join(sourceDir, dir), {
      recursive: true,
      filter: (src) => !/(^|[\\/])(node_modules|dist|\.env[^\\/]*|\.qa|browser-screenshots)([\\/]|$)/.test(src),
    });
  }
}

const note = [
  '# 看台手记 · GitHub 仓库说明',
  '',
  '- 仓库根目录是已经构建好的静态网站，由 GitHub Pages 直接托管。',
  '- 完整源代码位于 `source/` 目录。',
  '- 如需修改源码：进入 `source/`，运行 `npm install`、`npm run build`，然后把 `source/dist/` 中的内容重新发布到仓库根目录。',
  '- 数据只保存在访问者浏览器本地，仓库和 Pages 不包含任何个人比赛数据。',
  '',
].join('\n');
writeFileSync(path.join(release, 'README-DEPLOY.md'), note, 'utf8');

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const files = walk(release);
const bytes = files.reduce((sum, file) => sum + statSync(file).size, 0);
console.log(`Release prepared: ${path.relative(root, release)}`);
console.log(`Files: ${files.length}, size: ${(bytes / 1024 / 1024).toFixed(2)} MB`);
console.log('Root files:');
for (const name of readdirSync(release).sort()) {
  const full = path.join(release, name);
  console.log(`  ${statSync(full).isDirectory() ? '[dir] ' : '[file]'} ${name}`);
}
