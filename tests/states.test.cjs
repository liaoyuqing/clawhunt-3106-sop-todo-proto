'use strict';
/* AC4：今日已清空空态 / 加载 / 报错 三态各有一帧 */
const test = require('node:test');
const assert = require('node:assert');
const Core = require('../assets/core.js');
const Views = require('../assets/views.js');
const Data = require('../assets/mock-data.js');

const NOW = Data.NOW;

test('AC4 今日空态：文案「今日已清空」且状态标识为 empty-today', () => {
  const html = Views.renderSegmentBody([], NOW, { seg: 'today', filters: Core.emptyFilters(), state: 'ready' });
  assert.ok(html.includes('今日已清空'));
  assert.ok(html.includes('data-state="empty-today"'));
  assert.strictEqual(Views.countRows(html), 0);
});

test('AC4 加载态：骨架 + 加载中文案 + aria-busy', () => {
  const html = Views.renderSegmentBody([], NOW, { seg: 'today', state: 'loading' });
  assert.ok(html.includes('data-state="loading"'));
  assert.ok(html.includes('正在加载待办'));
  assert.ok(html.includes('aria-busy="true"'));
  assert.ok(html.includes('class="sk '), '应有骨架行');
});

test('AC4 报错态：错误码 + 重试按钮', () => {
  const html = Views.renderSegmentBody([], NOW, { seg: 'today', state: 'error' });
  assert.ok(html.includes('data-state="error"'));
  assert.ok(html.includes('加载失败'));
  assert.ok(html.includes('SOP_TODO_FETCH_FAILED'));
  assert.ok(html.includes('data-testid="retry"'));
  assert.ok(html.includes('role="alert"'));
});

test('AC4 逾期为 0 的可达性：场景快照下逾期分段为 0 且文案「逾期已清零」', () => {
  const seeded = Core.applyScenario(Data.TODOS, 'overdue-clear', NOW);
  const counts = Core.segmentCounts(seeded, NOW);
  assert.strictEqual(counts.overdue, 0);
  const html = Views.renderSegmentBody([], NOW, { seg: 'overdue', filters: Core.emptyFilters() });
  assert.ok(html.includes('逾期已清零'));
  assert.ok(html.includes('data-state="empty-overdue"'));
});

test('AC4 今日已清空场景：角标 0 与空态同时成立', () => {
  const seeded = Core.applyScenario(Data.TODOS, 'today-clear', NOW);
  const counts = Core.segmentCounts(seeded, NOW);
  assert.strictEqual(counts.today, 0);
  assert.strictEqual(counts.all, 18, '24 - 6 条今日待办');
  const tabs = Views.renderTabs(counts, 'today');
  assert.strictEqual(Views.readBadge(tabs, 'today'), 0);
});

test('AC4 筛选无结果与分段空态区分开，不冒充「今日已清空」', () => {
  const html = Views.renderSegmentBody([], NOW, {
    seg: 'week', filters: { sopType: 'exit', company: '星野智能装备有限公司', priority: 'low', source: 'self' }
  });
  assert.ok(html.includes('没有符合筛选条件的待办'));
  assert.ok(!html.includes('今日已清空'));
});
