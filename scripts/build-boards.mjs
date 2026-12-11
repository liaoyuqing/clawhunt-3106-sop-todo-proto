#!/usr/bin/env node
/**
 * build-boards.mjs — 把分段与状态帧渲染成独立的静态 HTML 画板文件（不依赖浏览器、不依赖 tab 切换）。
 *
 * 产物：
 *   docs/boards/board-today.html / board-overdue.html / board-week.html / board-all.html
 *   docs/frames/state-empty.html / state-loading.html / state-error.html / state-overdue-zero.html
 *   docs/boards/manifest.json（分段、角标、行数、字节数）
 *
 * 画板文件里没有任何 <script>，打开即看到该分段的角标与完整行列表；主原型交互入口仍是仓库根 index.html。
 * 用法：node scripts/build-boards.mjs
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const Core = require(path.join(root, 'assets/core.js'));
const Views = require(path.join(root, 'assets/views.js'));
const Data = require(path.join(root, 'assets/mock-data.js'));
const NOW = Data.NOW;
const LISTS = Core.segmentLists(Data.TODOS, NOW);
const COUNTS = Core.segmentCounts(Data.TODOS, NOW);

const boardDir = path.join(root, 'docs/boards');
const frameDir = path.join(root, 'docs/frames');
fs.mkdirSync(boardDir, { recursive: true });
fs.mkdirSync(frameDir, { recursive: true });

const CSS_HREF = '../../assets/app.css';

function shell(opts) {
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + Views.esc(opts.title) + '</title>',
    '<meta name="description" content="' + Views.esc(opts.desc) + '">',
    '<link rel="stylesheet" href="' + CSS_HREF + '">',
    '</head>',
    '<body data-board="' + opts.key + '" data-seg="' + (opts.seg || '') + '" data-frame="' + (opts.frame || '') + '">',
    '<div class="app">',
    '<header class="topbar">',
    '<div class="brand"><span class="brand-mark">MS</span><span class="brand-name">会员空间平台</span></div>',
    '<div class="topbar-right"><span class="me">' + Views.esc(opts.badgeText) + '</span></div>',
    '</header>',
    '<main class="main">',
    '<div class="crumbs">员工工作台 / SOP 工作台 / SOP 待办</div>',
    '<div class="page-head"><div>',
    '<h1>' + Views.esc(opts.h1) + '</h1>',
    '<p class="page-sub">' + opts.sub + '</p>',
    '</div><div class="page-head-right"><span class="chip-count">' + Views.esc(opts.chip) + '</span></div></div>',
    '<section id="page-list">',
    opts.body,
    '</section>',
    '<footer class="foot">' + opts.foot + '</footer>',
    '</main>',
    '</div>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

const boards = [];
for (const seg of Core.SEGMENTS) {
  const list = LISTS[seg.key];
  const badge = COUNTS[seg.key];
  const rows = list.length;
  const check = '<div class="board-check" data-testid="board-check" data-seg="' + seg.key + '" data-count="' + badge + '" data-rows="' + rows + '"'
    + ' style="margin:0 0 10px;padding:8px 12px;border:1px solid #D3D8DF;border-radius:8px;background:#FAFBFC;color:#414A57;font-size:13px">'
    + '静态画板 · 角标 <b>' + badge + '</b> · 列表 <b>' + rows + '</b> 行 · 校验 ' + (badge === rows ? 'PASS' : 'FAIL') + '（无脚本渲染）</div>';
  const tabs = Views.renderTabs(COUNTS, seg.key);
  const table = Views.renderSegmentBody(list, NOW, { seg: seg.key, filters: Core.emptyFilters(), state: 'ready' });
  const html = shell({
    key: 'board-' + seg.key,
    seg: seg.key,
    title: 'SOP 待办 · ' + seg.label + '分段静态画板（' + badge + ' 条）',
    desc: 'WB-SOP-TODO ' + seg.label + '分段独立静态画板，角标 ' + badge + ' 与列表 ' + rows + ' 行一致',
    badgeText: '静态画板 · ' + seg.label,
    h1: 'SOP 待办 · ' + seg.label + '分段',
    sub: '独立画板 board-' + seg.key + '.html · 数据基准 <span>2026-12-11 10:00 周五</span> · 样例数据均为虚构',
    chip: seg.label + '待办 ' + badge,
    body: check + tabs + table,
    foot: '本文件是「' + seg.label + '」分段的独立静态画板，无脚本、无 tab 切换；可点击的交互入口见仓库根 index.html。'
  });
  const file = path.join(boardDir, 'board-' + seg.key + '.html');
  fs.writeFileSync(file, html, 'utf8');
  boards.push({ seg: seg.key, label: seg.label, file: 'docs/boards/board-' + seg.key + '.html', badge, rows, bytes: fs.statSync(file).size });
  console.log('  画板 docs/boards/board-' + String(seg.key).padEnd(8) + ' 角标 ' + String(badge).padStart(2) + ' / 行数 ' + String(rows).padStart(2) + ' / ' + fs.statSync(file).size + ' B');
}
fs.writeFileSync(path.join(boardDir, 'manifest.json'), JSON.stringify(boards, null, 2) + '\n', 'utf8');

const frames = [
  { key: 'empty-today', file: 'state-empty.html', title: '状态帧 · 今日已清空', chip: '今日待办 0', fragment: Views.renderEmptyToday(), note: '今日分段无待办的空态' },
  { key: 'loading', file: 'state-loading.html', title: '状态帧 · 加载中', chip: '加载中', fragment: Views.renderLoading(), note: '骨架行 + aria-busy' },
  { key: 'error', file: 'state-error.html', title: '状态帧 · 加载失败', chip: '加载失败', fragment: Views.renderError(), note: '错误码 + 重试按钮' },
  { key: 'empty-overdue', file: 'state-overdue-zero.html', title: '状态帧 · 逾期为 0', chip: '逾期 0', fragment: Views.renderEmptyOverdue(), note: '逾期分段清零' }
];
for (const f of frames) {
  const meta = '<div class="board-check" data-testid="frame-check" data-state="' + f.key + '" style="margin:0 0 10px;padding:8px 12px;border:1px solid #D3D8DF;border-radius:8px;background:#FAFBFC;color:#414A57;font-size:13px">状态帧 · ' + Views.esc(f.note) + ' · 文件 ' + f.file + '（无脚本）</div>';
  const html = shell({
    key: 'frame-' + f.key,
    frame: f.key,
    title: f.title + '（独立静态帧）',
    desc: 'WB-SOP-TODO ' + f.title + ' 离线静态帧',
    badgeText: '静态状态帧',
    h1: f.title,
    sub: '独立静态帧 ' + f.file + ' · 数据基准 <span>2026-12-11 10:00 周五</span> · 样例数据均为虚构',
    chip: f.chip,
    body: meta + '<div class="list-card">' + f.fragment + '</div>',
    foot: '本文件是 ' + f.title + ' 的独立静态帧，打开即显示，不含脚本；交互入口见仓库根 index.html。'
  });
  const file = path.join(frameDir, f.file);
  fs.writeFileSync(file, html, 'utf8');
  console.log('  状态帧 docs/frames/' + f.file + '  ' + fs.statSync(file).size + ' B');
}
console.log('完成：4 个分段画板 + 4 个状态帧，全部为无脚本静态 HTML。');
