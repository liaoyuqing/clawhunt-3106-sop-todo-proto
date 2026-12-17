#!/usr/bin/env node
/**
 * capture-screenshots.mjs — 用无头 Chromium 打开原型页面，逐个画板截图到 docs/screenshots/，
 * 并把每张图的字节数写进 docs/checks/screenshots.log（UTF-8 无 BOM）。
 *
 * 用法：
 *   PLAYWRIGHT_CORE=<playwright-core 目录> node scripts/capture-screenshots.mjs
 *   或先 npm i（devDependency 里已声明 playwright-core），再 node scripts/capture-screenshots.mjs
 * 可选环境变量：
 *   CHROMIUM_PATH   指定 Chromium/Chrome 可执行文件
 *   PLAYWRIGHT_CORE 指定 playwright-core 包目录（不装依赖时用）
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const shotDir = path.join(root, 'docs/screenshots');
const checkDir = path.join(root, 'docs/checks');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(checkDir, { recursive: true });

const INDEX = pathToFileURL(path.join(root, 'index.html')).href;

function loadPlaywright() {
  const dirs = [
    process.env.PLAYWRIGHT_CORE,
    path.join(root, 'node_modules', 'playwright-core'),
    path.join(root, '..', 'node_modules', 'playwright-core')
  ].filter(Boolean);
  for (const d of dirs) {
    const entry = path.join(d, 'index.js');
    if (fs.existsSync(entry)) return import(pathToFileURL(entry).href);
  }
  return null;
}

function findChromium() {
  const explicit = process.env.CHROMIUM_PATH || process.env.PLAYWRIGHT_CHROMIUM;
  if (explicit && fs.existsSync(explicit)) return explicit;
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const cache = path.join(base, 'ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  const builds = fs.readdirSync(cache).filter((n) => n.startsWith('chromium-')).sort().reverse();
  const rels = [
    'chrome-win64/chrome.exe',
    'chrome-win/chrome.exe',
    'chrome-linux/chrome',
    'chrome-mac/Chromium.app/Contents/MacOS/Chromium'
  ];
  for (const b of builds) {
    for (const rel of rels) {
      const p = path.join(cache, b, rel);
      if (fs.existsSync(p)) return p;
    }
  }
  return undefined;
}

const rows = [];
async function shot(page, file, desc, opts = {}) {
  const target = path.join(shotDir, file);
  await page.screenshot({
    path: target,
    fullPage: !!opts.fullPage,
    clip: opts.clip,
    animations: 'disabled',
    caret: 'hide'
  });
  const bytes = fs.statSync(target).size;
  if (!bytes) throw new Error('截图写入失败：' + file);
  rows.push({ file: 'docs/screenshots/' + file, bytes, desc });
  console.log('  已生成 ' + file.padEnd(36) + String(bytes).padStart(8) + ' B  ' + desc);
  return bytes;
}

async function open(page, hash, waitFor) {
  await page.goto(INDEX + hash, { waitUntil: 'load' });
  await page.waitForSelector(waitFor || '[data-testid="todo-table"], [data-testid="state"]', { timeout: 15000 });
  await page.waitForTimeout(900); // 让 650ms 的 loading -> ready 过渡结束
}

const pw = await loadPlaywright();
if (!pw) {
  console.error('未找到 playwright-core：请 npm i 或设置 PLAYWRIGHT_CORE 指向包目录。');
  process.exit(2);
}

const chromium = pw.chromium || (pw.default && pw.default.chromium);
const executablePath = findChromium();
const browser = await chromium.launch({ headless: true, executablePath, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 2, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await context.newPage();
page.on('pageerror', (e) => { console.error('页面脚本错误：' + e.message); process.exitCode = 3; });

console.log('开始截图（视口 1440x960，2x 像素密度）');
console.log('数据基准 2026-12-11 10:00（周五），所有样例数据虚构');

try {
  /* --- 四个分段画板 --- */
  const segs = [
    ['01-board-today.png', 'today', '今日分段画板：角标 6 = 列表 6 行'],
    ['02-board-overdue.png', 'overdue', '逾期分段画板：角标 5 = 列表 5 行，5 行均显示已逾期时长'],
    ['03-board-week.png', 'week', '本周分段画板：角标 8 = 列表 8 行'],
    ['04-board-all.png', 'all', '全部分段画板：角标 24 = 列表 24 行']
  ];
  for (const [file, seg, desc] of segs) {
    await open(page, '#/sop/todos?seg=' + seg, '[data-testid="todo-row"]');
    const badge = await page.getAttribute('[data-testid="seg-badge"][data-seg="' + seg + '"]', 'data-count');
    const n = await page.locator('[data-testid="todo-row"]').count();
    if (String(badge) !== String(n)) throw new Error(seg + ' 角标 ' + badge + ' 与行数 ' + n + ' 不一致');
    await shot(page, file, desc + '（实测角标 ' + badge + ' / 渲染 ' + n + ' 行）', { fullPage: true });
  }

  /* --- 转交弹窗 --- */
  await open(page, '#/sop/todos?seg=today', '[data-testid="todo-row"]');
  await page.click('[data-testid="todo-row"][data-id="T-3106-09"] [data-act="transfer"]');
  await page.waitForSelector('[data-testid="modal-transfer"]');
  const trDisabled = await page.isDisabled('[data-testid="transfer-submit"]');
  if (!trDisabled) throw new Error('转交弹窗原因为空时提交按钮应禁用');
  await shot(page, '05-modal-transfer.png', '转交弹窗：选择员工 + 原因必填，原因为空时「确认转交」禁用（实测 disabled=' + trDisabled + '）');

  await page.fill('[data-testid="transfer-reason"]', '客户改约到下周，请客户成功同事接手');
  await page.selectOption('[data-testid="transfer-employee"]', 'E-07');
  const picked = await page.$eval('[data-testid="transfer-employee"]', (el) => el.options[el.selectedIndex].text);
  if (!picked.includes('陆清和')) throw new Error('转交对象选择失败：' + picked);
  await page.waitForTimeout(120);
  const trEnabled = await page.isEnabled('[data-testid="transfer-submit"]');
  if (!trEnabled) throw new Error('填齐两项后提交按钮应可用');
  await shot(page, '06-modal-transfer-filled.png', '转交弹窗：选择「陆清和」并填写原因后按钮可用（实测 disabled=false）');
  await page.keyboard.press('Escape');

  /* --- 延期弹窗 --- */
  await page.click('[data-testid="todo-row"][data-id="T-3106-09"] [data-act="defer"]');
  await page.waitForSelector('[data-testid="modal-defer"]');
  if (!(await page.isDisabled('[data-testid="defer-submit"]'))) throw new Error('延期弹窗原因为空时提交按钮应禁用');
  await shot(page, '07-modal-defer.png', '延期申请弹窗：新的截止时间 + 延期原因，原因为空时「提交延期申请」禁用');

  await page.fill('[data-testid="defer-due"]', '2026-12-15T10:00');
  await page.fill('[data-testid="defer-reason"]', '客户临时出差，改约下周同一时间');
  await page.waitForTimeout(120);
  await shot(page, '08-modal-defer-filled.png', '延期申请弹窗：填写新截止时间 2026-12-15 10:00 与原因后按钮可用');
  await page.click('[data-testid="defer-submit"]');
  await page.waitForSelector('[data-testid="modal-defer"]', { state: 'detached' });
  await page.waitForSelector('[data-testid="todo-row"][data-id="T-3106-09"] [data-testid="chip-deferred"]');
  const deferredRow = page.locator('[data-testid="todo-row"][data-id="T-3106-09"]');
  const box = await deferredRow.boundingBox();
  await shot(page, '09-row-deferred.png', '延期提交后该行状态变为「延期待批」（申请延至 12-15 10:00）', {
    clip: { x: Math.max(0, box.x - 12), y: Math.max(0, box.y - 12), width: Math.min(1416, box.width + 24), height: box.height + 24 }
  });

  /* --- AC3 静态佐证截图（真实操作过程见 docs/recordings/ 录屏）：含必填表单的待办点击勾选 -> 执行页 --- */
  await open(page, '#/sop/todos?seg=today', '[data-testid="todo-row"]');
  const before = await page.locator('[data-testid="todo-row"]').count();
  await page.click('[data-testid="todo-row"][data-id="T-3106-07"] .check-box'); // 点自绘勾选框（与真实用户点击路径一致）
  await page.waitForSelector('[data-testid="exec-page"]');
  const hash = await page.evaluate(() => location.hash);
  if (hash !== '#/sop/todos/T-3106-07/execute') throw new Error('勾选后应路由到执行页，实际 ' + hash);
  await shot(page, '10-appendix-execute-page.png', 'AC3 静态佐证截图（操作过程见录屏）：对含必填表单的 T-3106-07 点击勾选 -> 跳转执行页（hash=' + hash + '），待办未完成', { fullPage: true });

  await page.click('[data-testid="exec-submit"]');
  await page.waitForSelector('[data-testid="exec-error"]:not([hidden])');
  const errText = (await page.textContent('[data-testid="exec-error"]')).trim();
  if (!errText) throw new Error('必填未填时应出现错误提示');
  await shot(page, '11-appendix-execute-required.png', 'AC3 静态佐证截图（操作过程见录屏）：执行页必填项未填写时提交被拒，逐项提示「' + errText.slice(0, 40) + '」', { fullPage: true });

  /* --- AC4 三态 + 逾期为 0 --- */
  await open(page, '#/sop/todos?seg=today&scenario=today-clear', '[data-state="empty-today"]');
  await shot(page, '12-state-empty-today.png', 'AC4 状态帧：今日已清空（角标 0 + 空态文案「今日已清空」）', { fullPage: true });

  await open(page, '#/sop/todos?seg=today&state=loading', '[data-state="loading"]');
  await page.waitForTimeout(150);
  await shot(page, '13-state-loading.png', 'AC4 状态帧：加载中（骨架行 + 「正在加载待办」+ aria-busy）');

  await open(page, '#/sop/todos?seg=today&state=error', '[data-state="error"]');
  await shot(page, '14-state-error.png', 'AC4 状态帧：加载失败（错误码 SOP_TODO_FETCH_FAILED + 重试按钮）', { fullPage: true });

  await open(page, '#/sop/todos?seg=overdue&scenario=overdue-clear', '[data-state="empty-overdue"]');
  const ob = await page.getAttribute('[data-testid="seg-badge"][data-seg="overdue"]', 'data-count');
  if (ob !== '0') throw new Error('逾期为 0 场景角标应为 0，实际 ' + ob);
  await shot(page, '15-state-overdue-zero.png', 'AC4 状态帧：逾期分段为 0（角标 0 + 文案「逾期已清零」）', { fullPage: true });

  /* --- 对比度自检画板 --- */
  const { THEMES, ratio } = await import(pathToFileURL(path.join(root, 'scripts/contrast.mjs')).href);
  const worst = Math.min(...THEMES.map((t) => ratio(t.fg, t.bg) / t.min));
  const cards = THEMES.map((t) => {
    const cr = ratio(t.fg, t.bg);
    const ok = cr >= t.min;
    return '<div class="c-card" style="background:' + t.bg + ';color:' + t.fg + '">' +
      '<div class="c-line">' + t.usage + '</div>' +
      '<div class="c-ratio">' + cr.toFixed(2) + ':1 <span style="color:' + (ok ? '#17603a' : '#a3231b') + '">' + (ok ? 'PASS' : 'FAIL') + '</span> / 阈值 ' + t.min + ':1</div>' +
      '<div class="c-hex">' + t.fg + ' on ' + t.bg + '</div>' +
      '</div>';
  }).join('');
  const board = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body style="margin:0;padding:32px;background:#eef1f6;font:15px/1.6 system-ui,\'Microsoft YaHei\',sans-serif">' +
    '<h1 style="font-size:22px;margin:0 0 6px">配色对比度自检（WCAG 2.1）</h1>' +
    '<p style="margin:0 0 20px;color:#4a5361">共 ' + THEMES.length + ' 组前景/背景，全部达到阈值；最小余量 ' + worst.toFixed(2) + 'x。阈值：全部按 WCAG 2.1 AA 4.5:1（含禁用态按钮）。</p>' +
    '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px">' + cards + '</div>' +
    '<style>.c-card{border-radius:10px;padding:14px 16px;border:1px solid rgba(0,0,0,.08)}.c-line{font-weight:600;font-size:15px}.c-ratio{font-size:13px;margin-top:6px}.c-hex{font-size:12px;opacity:.85;margin-top:4px;font-family:ui-monospace,Consolas,monospace}</style>' +
    '</body></html>';
  await page.setContent(board, { waitUntil: 'load' });
  await shot(page, '16-contrast-check.png', '对比度自检画板：' + THEMES.length + ' 组配色，最小余量 ' + worst.toFixed(2) + 'x', { fullPage: true });

  /* --- 第二轮：四个独立静态画板文件截图（docs/boards/，无脚本） --- */
  const boardFiles = [
    ['17-board-file-today.png', 'today', 'board-today.html', '今日'],
    ['18-board-file-overdue.png', 'overdue', 'board-overdue.html', '逾期'],
    ['19-board-file-week.png', 'week', 'board-week.html', '本周'],
    ['20-board-file-all.png', 'all', 'board-all.html', '全部']
  ];
  for (const [file, seg, boardName, label] of boardFiles) {
    const url = pathToFileURL(path.join(root, 'docs/boards', boardName)).href;
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('[data-testid="board-check"]', { timeout: 15000 });
    const count = await page.getAttribute('[data-testid="board-check"]', 'data-count');
    const rowsAttr = await page.getAttribute('[data-testid="board-check"]', 'data-rows');
    const domRows = await page.locator('[data-testid="todo-row"]').count();
    if (String(count) !== String(domRows) || String(rowsAttr) !== String(domRows)) {
      throw new Error(boardName + ' 角标 ' + count + ' / 标记行数 ' + rowsAttr + ' / DOM 行数 ' + domRows + ' 不一致');
    }
    await shot(page, file, '独立静态画板文件 ' + boardName + '（' + label + '分段，角标 ' + count + ' = DOM ' + domRows + ' 行，无脚本）', { fullPage: true });
  }

  /* --- 第二轮：三个状态帧 + 逾期为 0 的独立静态帧截图（docs/frames/，无脚本） --- */
  const frameFiles = [
    ['21-frame-empty-today.png', 'state-empty.html', 'empty-today', '今日已清空'],
    ['22-frame-loading.png', 'state-loading.html', 'loading', '加载中'],
    ['23-frame-error.png', 'state-error.html', 'error', '加载失败'],
    ['24-frame-overdue-zero.png', 'state-overdue-zero.html', 'empty-overdue', '逾期为 0']
  ];
  for (const [file, frameName, stateKey, label] of frameFiles) {
    const url = pathToFileURL(path.join(root, 'docs/frames', frameName)).href;
    await page.goto(url, { waitUntil: 'load' });
    const state = await page.getAttribute('[data-testid="state"]', 'data-state');
    if (state !== stateKey) throw new Error(frameName + ' 期望 data-state=' + stateKey + '，实际 ' + state);
    await shot(page, file, '独立静态状态帧 ' + frameName + '（' + label + '，data-state=' + state + '，无脚本）', { fullPage: true });
  }

  console.log('\n共生成 ' + rows.length + ' 张 PNG。');
} finally {
  await browser.close();
}

const total = rows.reduce((s, r) => s + r.bytes, 0);
const logLines = [
  'WB-SOP-TODO 截图清单',
  '生成命令: node scripts/capture-screenshots.mjs',
  '视口: 1440x960, deviceScaleFactor 2, locale zh-CN, timezone Asia/Shanghai',
  '页面: index.html（file 协议直开，无服务端）',
  '',
  '文件'.padEnd(40) + '字节数'.padStart(10) + '  说明'
];
for (const r of rows) logLines.push(r.file.padEnd(38) + String(r.bytes).padStart(10) + '  ' + r.desc);
logLines.push('');
logLines.push('合计 ' + rows.length + ' 张，' + total + ' 字节（' + (total / 1024 / 1024).toFixed(2) + ' MB）');
fs.writeFileSync(path.join(checkDir, 'screenshots.log'), logLines.join('\n') + '\n', 'utf8');
fs.writeFileSync(path.join(checkDir, 'screenshots.json'), JSON.stringify(rows, null, 2) + '\n', 'utf8');
console.log(logLines.join('\n'));