#!/usr/bin/env node
/** contrast-check.mjs — 逐组打印配色对比度并写 docs/checks/contrast.log（UTF-8 无 BOM）。 */
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const { THEMES, ratio } = await import(pathToFileURL(path.join(root, 'scripts/contrast.mjs')).href);

const lines = ['WB-SOP-TODO 配色对比度自检（WCAG 2.1 AA）', ''];
let failed = 0;
for (const t of THEMES) {
  const r = ratio(t.fg, t.bg);
  const ok = r >= t.min;
  if (!ok) failed++;
  lines.push((ok ? 'PASS' : 'FAIL') + '  ' + r.toFixed(2) + ':1  (阈值 ' + t.min + ':1)  ' + t.fg + ' on ' + t.bg + '  ' + t.name + '  — ' + t.usage);
}
lines.push('');
lines.push('共 ' + THEMES.length + ' 组，失败 ' + failed + ' 组');
fs.mkdirSync(path.join(root, 'docs/checks'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs/checks/contrast.log'), lines.join('\n') + '\n', 'utf8');
console.log(lines.join('\n'));
process.exit(failed === 0 ? 0 : 1);
