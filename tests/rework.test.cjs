'use strict';
/* 第 1 次平台返修（买方驳回）补充：录屏与交互说明一致性。
   不依赖浏览器：直接读渲染层输出、说明文档、录屏文件与脚本运行时写出的日志。 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../assets/core.js');
const Views = require('../assets/views.js');
const Data = require('../assets/mock-data.js');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SPEC = read('docs/interaction-spec.md');
const README = read('README.md');
const TODO = Data.TODOS.find((t) => t.id === 'T-3106-09');

test('返修 minor-1：延期弹窗默认值 = 原截止时间 + 2 天，说明与渲染一致', () => {
  const due = Core.toMs(TODO.dueAt);
  const g = Core.parts(due + 2 * 86400000);
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const expected = g.y + '-' + pad(g.mo) + '-' + pad(g.d) + 'T' + pad(g.h) + ':' + pad(g.mi);
  const html = Views.renderDeferModal(TODO, Data.NOW);
  const m = html.match(/data-testid="defer-due"[^>]*value="([^"]+)"/);
  assert.ok(m, '延期弹窗应有默认值');
  assert.strictEqual(m[1], expected, '原型默认值应为原截止时间 + 2 天');
  assert.strictEqual(m[1], '2026-12-13T17:30', 'T-3106-09 原截止 2026-12-11 17:30 → 默认 2026-12-13 17:30');
  assert.ok(SPEC.includes('默认填原截止时间 + 2 天'), '说明应写明默认填原截止时间 + 2 天');
  assert.ok(!SPEC.includes('默认当前截止时间'), '说明不应再写默认当前截止时间');
});

test('返修 minor-2：加载态骨架行 5 条，说明与渲染一致', () => {
  const html = Views.renderLoading();
  const rows = (html.match(/class="sk-row"/g) || []).length;
  assert.strictEqual(rows, 5, 'renderLoading 实际渲染 5 条骨架行');
  assert.ok(SPEC.includes('骨架行 5 条'), '说明应写 5 条');
  assert.ok(!SPEC.includes('骨架行 6 条'), '说明不应再写 6 条');
});

test('返修 minor-3：逾期清零按钮文案为「返回今日待办」，说明与渲染一致', () => {
  const html = Views.renderEmptyOverdue();
  assert.ok(html.includes('返回今日待办'), '原型按钮文案为返回今日待办');
  assert.ok(SPEC.includes('「逾期已清零」+ 「返回今日待办」'), '说明应写返回今日待办');
  assert.ok(!SPEC.includes('查看今日待办'), '说明不应再写查看今日待办');
});

test('返修 minor-4：交互说明的二级标题编号唯一且连续', () => {
  const nums = [...SPEC.matchAll(/^## (\d+)\. /gm)].map((m) => Number(m[1]));
  assert.ok(nums.length >= 10, '应读到全部编号章节');
  assert.strictEqual(new Set(nums).size, nums.length, '章节编号不得重复：' + nums.join(','));
  nums.forEach((n, i) => assert.strictEqual(n, i + 1, '章节编号应从 1 连续递增'));
  assert.strictEqual(nums.filter((n) => n === 9).length, 1, '仅有一个第 9 节');
  assert.ok(SPEC.includes('## 12. 独立静态画板与状态帧'), '原重复的第 9 节改为第 12 节');
  assert.ok(SPEC.includes('## 13. 操作录屏'), '新增第 13 节说明录屏');
});

test('返修 major：AC3 真实操作录屏文件存在、可读、时长 > 3 秒且与运行日志一致', () => {
  const rel = 'docs/recordings/3106-ac3-checkbox-required-form.mp4';
  const abs = path.join(ROOT, rel);
  assert.ok(fs.existsSync(abs), rel + ' 不存在');
  const buf = fs.readFileSync(abs);
  assert.ok(buf.length > 100000 && buf.length < 10 * 1024 * 1024, '录屏应在数百 KB 量级，实测 ' + buf.length);
  assert.strictEqual(buf.toString('latin1', 4, 8), 'ftyp', '应为真实 MP4 容器（ftyp box）');
  assert.ok(buf.includes(Buffer.from('avc1')), 'MP4 内应有 H.264 视频轨 avc1');
  const log = read('docs/checks/ac3-recording.log');
  const json = JSON.parse(read('docs/checks/ac3-recording.json'));
  assert.strictEqual(json.video, rel);
  assert.strictEqual(json.probe.bytes, buf.length, '日志记录字节数与文件一致');
  assert.strictEqual(json.probe.codec, 'h264');
  assert.ok(json.probe.duration > 3, '时长应大于 3 秒，实测 ' + json.probe.duration);
  assert.ok(json.probe.frames > 0, '应可解码出帧');
  assert.strictEqual(json.assertions.failed, 0, '录屏断言应全部通过');
  assert.ok(json.assertions.passed >= 20);
  assert.ok(log.includes('RESULT: PASS'));
  assert.ok(log.includes('共 ' + json.assertions.total + ' 项断言，PASS ' + json.assertions.passed + '，FAIL 0'));
  assert.ok(log.includes('duration: ' + json.probe.duration));
});

test('返修 major：录屏画面记录含必填表单跳执行页未完成、无表单直接完成角标 6→5', () => {
  const json = JSON.parse(read('docs/checks/ac3-recording.json'));
  const req = json.sourceState.requiredFormTodo;
  const dir = json.sourceState.directCompleteTodo;
  assert.strictEqual(req.id, 'T-3106-07');
  assert.strictEqual(req.before.hasRequiredForm, true);
  assert.strictEqual(req.atExecPage.status, 'pending');
  assert.strictEqual(req.atExecPage.completedAt, null);
  assert.strictEqual(req.afterBackToList.status, 'pending');
  assert.strictEqual(req.afterBackToList.completedAt, null);
  assert.strictEqual(req.final.status, 'pending');
  assert.strictEqual(dir.id, 'T-3106-08');
  assert.strictEqual(dir.before.hasRequiredForm, false);
  assert.strictEqual(dir.final.status, 'done');
  assert.ok(dir.final.completedAt, 'T-3106-08 应写入完成时间');
  const labels = json.checks.map((c) => c.label).join('\n');
  assert.ok(labels.includes('勾选后 location.hash=#/sop/todos/T-3106-07/execute'));
  assert.ok(labels.includes('T-3106-07 仍为 status=pending / completedAt=null'));
  assert.ok(labels.includes('今日渲染行数 6→5、角标 6→5'));
});

test('返修 major：README 与交互说明写明录屏路径，静态截图不再被单独称作附录屏', () => {
  const rel = 'docs/recordings/3106-ac3-checkbox-required-form.mp4';
  assert.ok(README.includes(rel), 'README 应写明录屏路径');
  assert.ok(README.includes('录屏为真实操作录屏'), 'README 应说明录屏为真实操作录屏');
  assert.ok(SPEC.includes(rel), '交互说明应写明录屏路径');
  assert.ok(SPEC.includes('录屏为真实操作录屏'));
  assert.ok(README.includes('docs/checks/ac3-recording.log'), 'README 应写明同值文本日志');
  assert.ok(!/附录屏/.test(README), 'README 不应再把 PNG 称为附录屏');
  assert.ok(!/附录屏/.test(SPEC), '交互说明不应再把 PNG 称为附录屏');
  const log = read('docs/checks/screenshots.log');
  assert.ok(log.includes('10-appendix-execute-page.png') && !log.includes('附录屏'), '截图日志不再称附录屏');
});
