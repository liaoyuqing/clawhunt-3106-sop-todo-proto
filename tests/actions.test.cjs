'use strict';
/* 转交与延期：字段、校验、状态流转 */
const test = require('node:test');
const assert = require('node:assert');
const Core = require('../assets/core.js');
const Views = require('../assets/views.js');
const Data = require('../assets/mock-data.js');

const NOW = Data.NOW;
const TODO = Data.TODOS.find((t) => t.id === 'T-3106-09');

test('转交弹窗含「选择员工」与「原因」两项，原因为空时提交按钮禁用', () => {
  const html = Views.renderTransferModal(TODO, Data.EMPLOYEES);
  assert.ok(html.includes('data-testid="transfer-employee"'));
  assert.ok(html.includes('data-testid="transfer-reason"'));
  assert.ok(html.includes('转交对象'));
  assert.ok(html.includes('转交原因'));
  const submitTag = html.slice(html.indexOf('data-testid="transfer-submit"'));
  assert.ok(submitTag.slice(0, 120).includes('disabled'), '初始（原因为空）应禁用提交');
});

test('转交校验：空原因 / 未选员工 / 转交给自己 都不通过', () => {
  const noReason = Core.validateTransfer({ toEmployee: 'E-02', reason: '   ' }, Data.EMPLOYEES, TODO);
  assert.strictEqual(noReason.ok, false);
  assert.ok(noReason.errors.includes('转交原因不能为空'));

  const noEmp = Core.validateTransfer({ toEmployee: '', reason: '外出培训，请同事接手' }, Data.EMPLOYEES, TODO);
  assert.strictEqual(noEmp.ok, false);
  assert.ok(noEmp.errors.includes('请选择转交对象'));

  const myself = Data.EMPLOYEES.find((e) => e.name === TODO.assignee).id;
  const self = Core.validateTransfer({ toEmployee: myself, reason: '忙不过来' }, Data.EMPLOYEES, TODO);
  assert.strictEqual(self.ok, false);
  assert.ok(self.errors.includes('不能转交给自己'));
});

test('转交成功后指派人变更并留痕', () => {
  const r = Core.transferTodo(Data.TODOS, TODO.id, { toEmployee: 'E-07', reason: '客户改约到下周，请客户成功同事接手' }, Data.EMPLOYEES, NOW);
  assert.strictEqual(r.ok, true, r.errors.join(';'));
  const after = r.todos.find((t) => t.id === TODO.id);
  assert.strictEqual(after.assignee, '陆清和');
  assert.strictEqual(after.transferTo, 'E-07');
  assert.ok(after.transferReason.includes('客户改约'));
  assert.ok(Views.renderRow(after, NOW).includes('陆清和'));
});

test('延期弹窗含新截止时间与原因，原因为空不可提交', () => {
  const html = Views.renderDeferModal(TODO, NOW);
  assert.ok(html.includes('data-testid="defer-due"'));
  assert.ok(html.includes('data-testid="defer-reason"'));
  assert.ok(html.includes('新的截止时间'));
  assert.ok(html.includes('延期原因'));
  const submitTag = html.slice(html.indexOf('data-testid="defer-submit"'));
  assert.ok(submitTag.slice(0, 120).includes('disabled'), '初始应禁用提交');

  const bad = Core.validateDefer({ newDueAt: '2026-12-15T10:00', reason: '' }, TODO, NOW);
  assert.strictEqual(bad.ok, false);
  assert.ok(bad.errors.includes('延期原因不能为空'));
});

test('延期校验：新时间必须晚于当前与原截止时间', () => {
  const past = Core.validateDefer({ newDueAt: '2026-12-01T10:00', reason: '排期冲突' }, TODO, NOW);
  assert.strictEqual(past.ok, false);
  assert.ok(past.errors.some((e) => e.includes('必须晚于')));

  const early = Core.validateDefer({ newDueAt: '2026-12-11T12:00', reason: '排期冲突' }, TODO, NOW);
  assert.strictEqual(early.ok, false, '早于原截止时间（17:30）应拒绝');
});

test('延期提交后该行状态为「延期待批」，仍留在原分段', () => {
  const r = Core.deferTodo(Data.TODOS, TODO.id, { newDueAt: '2026-12-15T10:00', reason: '客户临时出差，改约下周' }, NOW);
  assert.strictEqual(r.ok, true, r.errors.join(';'));
  const after = r.todos.find((t) => t.id === TODO.id);
  assert.strictEqual(after.status, 'deferred');
  assert.strictEqual(Core.statusLabel(after), '延期待批');
  assert.strictEqual(after.deferTo, '2026-12-15T10:00');
  const row = Views.renderRow(after, NOW);
  assert.ok(row.includes('延期待批'));
  assert.ok(row.includes('申请延至 12-15 10:00'));
  assert.strictEqual(Core.segmentOf(after, NOW), 'today', '待批期间仍按原截止时间归段');
});
