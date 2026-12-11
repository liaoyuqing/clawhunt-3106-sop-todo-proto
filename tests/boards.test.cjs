'use strict';
/* 第二轮复核补充：AC1 要求「四个分段各有画板」-> 交付四个独立静态画板文件；AC4 三态 -> 独立静态帧文件。
   本组用例不依赖浏览器，直接读文件断言角标、行数与关键文案。 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../assets/core.js');
const Views = require('../assets/views.js');
const Data = require('../assets/mock-data.js');

const ROOT = path.resolve(__dirname, '..');
const LISTS = Core.segmentLists(Data.TODOS, Data.NOW);
const COUNTS = Core.segmentCounts(Data.TODOS, Data.NOW);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('AC1 四个独立画板文件都存在，且无脚本、打开即显示', () => {
  assert.strictEqual(Core.SEGMENTS.length, 4);
  for (const seg of Core.SEGMENTS) {
    const rel = 'docs/boards/board-' + seg.key + '.html';
    assert.ok(fs.existsSync(path.join(ROOT, rel)), rel + ' 不存在');
    const html = read(rel);
    assert.ok(html.indexOf('<script') < 0, rel + ' 不应含脚本（必须是纯静态画板）');
    assert.ok(html.includes('data-testid="board-check"'), rel + ' 缺少画板校验标记');
  }
});

test('AC1 每个画板的角标数字 === 该画板行数 === 分段列表长度', () => {
  for (const seg of Core.SEGMENTS) {
    const html = read('docs/boards/board-' + seg.key + '.html');
    const badge = Views.readBadge(html, seg.key);
    const rows = Views.countRows(html);
    assert.strictEqual(badge, COUNTS[seg.key], seg.label + ' 画板角标与分段计数不一致');
    assert.strictEqual(rows, LISTS[seg.key].length, seg.label + ' 画板行数与分段列表不一致');
    assert.strictEqual(badge, rows, seg.label + ' 画板角标与画板行数不一致');
  }
});

test('AC1 画板里不含其他分段的切换依赖：文件名与 data-seg 一一对应', () => {
  for (const seg of Core.SEGMENTS) {
    const html = read('docs/boards/board-' + seg.key + '.html');
    assert.ok(html.includes('data-board="board-' + seg.key + '"'), seg.key + ' 画板缺少 data-board 标识');
    assert.ok(html.includes('data-seg="' + seg.key + '"'), seg.key + ' 画板缺少 data-seg 标识');
  }
});

test('AC4 三个状态帧文件都存在且含对应状态标识与关键文案', () => {
  const cases = [
    ['docs/frames/state-empty.html', ['data-state="empty-today"', '今日已清空']],
    ['docs/frames/state-loading.html', ['data-state="loading"', 'aria-busy="true"', '正在加载待办']],
    ['docs/frames/state-error.html', ['data-state="error"', 'role="alert"', 'SOP_TODO_FETCH_FAILED', 'data-testid="retry"']]
  ];
  for (const [rel, must] of cases) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), rel + ' 不存在');
    const html = read(rel);
    for (const m of must) assert.ok(html.includes(m), rel + ' 缺少 ' + m);
    assert.ok(html.indexOf('<script') < 0, rel + ' 不应含脚本');
  }
});

test('AC4 逾期为 0 的附加状态帧存在', () => {
  const html = read('docs/frames/state-overdue-zero.html');
  assert.ok(html.includes('data-state="empty-overdue"'));
  assert.ok(html.includes('逾期已清零'));
});

test('状态帧离线断言日志存在且记录 4 个帧与对比度', () => {
  const log = read('docs/checks/state-frames.log');
  for (const f of ['state-empty.html', 'state-loading.html', 'state-error.html', 'state-overdue-zero.html']) {
    assert.ok(log.includes(f), '日志缺少 ' + f);
  }
  assert.ok(log.includes('4 个状态帧全部通过'), '日志缺少汇总行');
  assert.ok(/对比度/.test(log), '日志缺少对比度说明');
});
