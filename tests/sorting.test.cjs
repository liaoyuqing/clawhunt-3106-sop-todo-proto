'use strict';
/* 排序与筛选 */
const test = require('node:test');
const assert = require('node:assert');
const Core = require('../assets/core.js');
const Data = require('../assets/mock-data.js');

const NOW = Data.NOW;

test('排序：截止时间升序，同一时间按优先级 高→中→低', () => {
  const list = Core.sortTodos(Data.TODOS);
  for (let i = 1; i < list.length; i++) {
    const prev = Core.toMs(list[i - 1].dueAt);
    const cur = Core.toMs(list[i].dueAt);
    assert.ok(prev <= cur, '第 ' + i + ' 条截止时间不应早于前一条');
    if (prev === cur) {
      assert.ok(Core.priorityRank(list[i - 1].priority) <= Core.priorityRank(list[i].priority));
    }
  }
  const synthetic = [
    { id: 'a', dueAt: '2026-12-12T10:00:00+08:00', priority: 'low' },
    { id: 'b', dueAt: '2026-12-12T10:00:00+08:00', priority: 'high' },
    { id: 'c', dueAt: '2026-12-12T10:00:00+08:00', priority: 'medium' },
    { id: 'd', dueAt: '2026-12-11T10:00:00+08:00', priority: 'low' }
  ];
  assert.deepStrictEqual(Core.sortTodos(synthetic).map((t) => t.id), ['d', 'b', 'c', 'a']);
});

test('列表渲染顺序与 sortTodos 一致', () => {
  const lists = Core.segmentLists(Data.TODOS, NOW);
  const ids = lists.overdue.map((t) => t.id);
  assert.deepStrictEqual(ids, ['T-3106-01', 'T-3106-02', 'T-3106-03', 'T-3106-04', 'T-3106-05']);
});

test('四个筛选维度各自生效', () => {
  const lists = Core.segmentLists(Data.TODOS, NOW);
  const all = lists.all;
  assert.strictEqual(Core.filterTodos(all, { sopType: 'onboarding' }).length, 5);
  assert.strictEqual(Core.filterTodos(all, { priority: 'high' }).length, 10);
  assert.strictEqual(Core.filterTodos(all, { source: 'self' }).length, 6);
  assert.strictEqual(Core.filterTodos(all, { company: '青禾云创科技有限公司' }).length, 3);
  const combo = Core.filterTodos(all, { sopType: 'renewal', priority: 'high' });
  assert.strictEqual(combo.length, 3);
  for (const t of combo) {
    assert.strictEqual(t.sopType, 'renewal');
    assert.strictEqual(t.priority, 'high');
  }
});

test('重置筛选后回到全量', () => {
  const f = Core.emptyFilters();
  assert.strictEqual(Core.hasActiveFilters(f), false);
  assert.strictEqual(Core.filterTodos(Data.TODOS, f).length, 24);
});
