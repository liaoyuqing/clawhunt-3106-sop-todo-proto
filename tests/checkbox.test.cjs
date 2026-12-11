'use strict';
/* AC3：含必填表单的待办点击勾选 → 跳转执行页且未完成；无必填表单 → 直接完成 */
const test = require('node:test');
const assert = require('node:assert');
const Core = require('../assets/core.js');
const Views = require('../assets/views.js');
const Data = require('../assets/mock-data.js');

const NOW = Data.NOW;

test('AC3 含必填表单：勾选后路由到执行页，待办仍为未完成', () => {
  const todo = Data.TODOS.find((t) => t.hasRequiredForm && t.id === 'T-3106-07');
  assert.ok(todo, '样例里应有这条含表单的今日待办');
  const r = Core.applyCheckbox(Data.TODOS, todo.id, NOW);
  assert.strictEqual(r.result.action, 'navigate');
  assert.strictEqual(r.result.route, '#/sop/todos/T-3106-07/execute');
  const after = r.todos.find((t) => t.id === todo.id);
  assert.strictEqual(after.completedAt, null, '不得被直接完成');
  assert.strictEqual(after.status, 'pending');
  assert.strictEqual(after.completedVia, undefined);
});

test('AC3 无必填表单：勾选后直接完成，并从分段中消失', () => {
  const todo = Data.TODOS.find((t) => !t.hasRequiredForm && t.id === 'T-3106-08');
  assert.ok(todo);
  const r = Core.applyCheckbox(Data.TODOS, todo.id, NOW);
  assert.strictEqual(r.result.action, 'complete');
  assert.strictEqual(r.result.route, null);
  const after = r.todos.find((t) => t.id === todo.id);
  assert.ok(after.completedAt, '应写入完成时间');
  assert.strictEqual(after.status, 'done');
  assert.strictEqual(Core.segmentOf(after, NOW), null, '完成后不属于任何分段');
  assert.strictEqual(Core.segmentCounts(r.todos, NOW).today, 5, '今日角标随之减 1');
});

test('AC3 执行页含必填字段，未填写提交不通过，填写后提交才完成', () => {
  const todo = Data.TODOS.find((t) => t.id === 'T-3106-07');
  const form = Data.FORMS[todo.formKey];
  const page = Views.renderExecutePage(todo, form);
  assert.ok(page.includes('data-testid="exec-page"'));
  assert.ok(page.includes('data-testid="exec-form"'));
  assert.strictEqual((page.match(/required aria-required="true"/g) || []).length, form.fields.filter((f) => f.required).length);
  assert.ok(page.includes('该步骤含必填表单'));

  const empty = Core.submitExecution(Data.TODOS, todo.id, {}, form, NOW);
  assert.strictEqual(empty.ok, false);
  assert.ok(empty.errors.length >= 3, '必填项逐条报错');

  const values = { channel: '电话', intent: '考虑中', minutes: '会员表示需要内部评估，两周内答复。' };
  const ok = Core.submitExecution(Data.TODOS, todo.id, values, form, NOW);
  assert.strictEqual(ok.ok, true);
  const after = ok.todos.find((t) => t.id === todo.id);
  assert.strictEqual(after.status, 'done');
  assert.strictEqual(after.completedVia, 'execute-page');
});
