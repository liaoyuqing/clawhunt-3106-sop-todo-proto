'use strict';
/* AC1 / AC2：分段角标与列表条数一致；样例待办 ≥ 20 条且恰有 5 条显示已逾期时长 */
const test = require('node:test');
const assert = require('node:assert');
const Core = require('../assets/core.js');
const Views = require('../assets/views.js');
const Data = require('../assets/mock-data.js');

const NOW = Data.NOW;
const LISTS = Core.segmentLists(Data.TODOS, NOW);
const COUNTS = Core.segmentCounts(Data.TODOS, NOW);

test('AC1 四个分段都有画板数据，且角标数字 === 该分段渲染条数', () => {
  assert.strictEqual(Core.SEGMENTS.length, 4);
  const tabs = Views.renderTabs(COUNTS, 'today');
  for (const seg of Core.SEGMENTS) {
    const badge = Views.readBadge(tabs, seg.key);
    const body = Views.renderSegmentBody(LISTS[seg.key], NOW, { seg: seg.key, filters: Core.emptyFilters(), state: 'ready' });
    const rows = Views.countRows(body);
    assert.strictEqual(badge, LISTS[seg.key].length, seg.key + ' 角标应等于分段条数');
    assert.strictEqual(rows, badge, seg.key + ' 渲染行数应等于角标');
  }
});

test('AC1 加上筛选后角标仍等于渲染条数（角标口径=当前筛选）', () => {
  const filters = { sopType: 'renewal', company: '', priority: '', source: '' };
  const tabs = Views.renderTabs(COUNTS, 'today');
  assert.strictEqual(Views.readBadge(tabs, 'all'), 24, '未筛选时全部=24');
  const filtered = {};
  for (const seg of Core.SEGMENTS) {
    const list = Core.filterTodos(LISTS[seg.key], filters);
    filtered[seg.key] = list.length;
    const body = Views.renderSegmentBody(list, NOW, { seg: seg.key, filters: filters });
    assert.strictEqual(Views.countRows(body), list.length, seg.key + ' 筛选后行数一致');
  }
  assert.deepStrictEqual(filtered, { today: 1, overdue: 1, week: 2, all: 5 }, '续约跟进 5 条分散在三个分段');
});

test('AC1 分段互斥：今日/逾期/本周无重叠，全部 = 未完成总数', () => {
  const seen = new Set();
  for (const key of ['today', 'overdue', 'week']) {
    for (const t of LISTS[key]) {
      assert.ok(!seen.has(t.id), t.id + ' 不应同时出现在两个分段');
      seen.add(t.id);
    }
  }
  assert.strictEqual(LISTS.all.length, Data.TODOS.filter((t) => !t.completedAt).length);
  assert.ok(LISTS.all.length > seen.size, '全部包含本周之后的待办');
  assert.deepStrictEqual(
    { today: COUNTS.today, overdue: COUNTS.overdue, week: COUNTS.week, all: COUNTS.all },
    { today: 6, overdue: 5, week: 8, all: 24 }
  );
});

test('AC2 样例待办不少于 20 条（实际 24 条）', () => {
  assert.ok(Data.TODOS.length >= 20, '至少 20 条，实际 ' + Data.TODOS.length);
  assert.strictEqual(new Set(Data.TODOS.map((t) => t.id)).size, Data.TODOS.length, '编号唯一');
});

test('AC2 恰有 5 条显示已逾期时长，且都在逾期分段', () => {
  const overdueText = Data.TODOS.map((t) => Core.formatRemaining(t.dueAt, NOW)).filter((r) => r.kind === 'overdue');
  assert.strictEqual(overdueText.length, 5);
  const withText = Data.TODOS.filter((t) => Views.renderRow(t, NOW).includes('已逾期 '));
  assert.strictEqual(withText.length, 5);
  for (const t of withText) {
    assert.strictEqual(Core.segmentOf(t, NOW), 'overdue');
  }
  const body = Views.renderSegmentBody(LISTS.overdue, NOW, { seg: 'overdue', filters: Core.emptyFilters() });
  assert.strictEqual((body.match(/已逾期 /g) || []).length, 5);
});

test('AC2 其余待办显示剩余时间，文案形如「剩余 x 小时 y 分」', () => {
  const rest = Data.TODOS.filter((t) => Core.formatRemaining(t.dueAt, NOW).kind === 'remaining');
  assert.strictEqual(rest.length, Data.TODOS.length - 5);
  for (const t of rest) {
    assert.match(Core.formatRemaining(t.dueAt, NOW).text, /^剩余 /);
  }
  assert.strictEqual(Core.formatRemaining('2026-12-08T18:00:00+08:00', NOW).text, '已逾期 2 天 16 小时');
});
