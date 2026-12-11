#!/usr/bin/env node
/**
 * selftest.mjs — 不依赖浏览器的自检：直接驱动 core.js / views.js 的纯逻辑与 HTML 渲染，
 * 逐条断言 AC1-AC4 与转交/延期/排序，把证据写进 docs/checks/selftest.log。
 * 用法：node scripts/selftest.mjs
 * 退出码：0 全部通过；1 有失败项。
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

const lines = [];
let failed = 0;
const log = (s = '') => { lines.push(s); console.log(s); };
const head = (s) => { log(''); log('== ' + s + ' =='); };
const check = (name, cond, detail) => {
  if (!cond) failed++;
  log((cond ? '  PASS  ' : '  FAIL  ') + name + (detail ? '  |  ' + detail : ''));
};

const LISTS = Core.segmentLists(Data.TODOS, NOW);
const COUNTS = Core.segmentCounts(Data.TODOS, NOW);
const ALL = LISTS.all;

log('WB-SOP-TODO 自检报告（纯逻辑 + HTML 渲染，无需浏览器）');
log('数据基准 NOW       : ' + NOW);
log('样例待办总条数     : ' + Data.TODOS.length);
log('含必填表单 / 无表单 : ' + Data.TODOS.filter((t) => t.hasRequiredForm).length + ' / ' + Data.TODOS.filter((t) => !t.hasRequiredForm).length);

/* ---------- (a) AC1 角标 === 渲染条数 ---------- */
head('(a) AC1 四个分段：角标数字 === 该分段列表实际条数');
const tabsHtml = Views.renderTabs(COUNTS, 'today');
log('  分段        角标  渲染行数  列表长度  结果');
for (const seg of Core.SEGMENTS) {
  const body = Views.renderSegmentBody(LISTS[seg.key], NOW, { seg: seg.key, filters: Core.emptyFilters(), state: 'ready' });
  const badge = Views.readBadge(tabsHtml, seg.key);
  const rows = Views.countRows(body);
  const ok = badge === rows && rows === LISTS[seg.key].length;
  log('  ' + seg.label.padEnd(10, ' ') + String(badge).padStart(4) + String(rows).padStart(8) + String(LISTS[seg.key].length).padStart(10) + '  ' + (ok ? 'OK' : 'MISMATCH'));
  check('分段「' + seg.label + '」角标=行数=列表长度', ok, badge + '/' + rows + '/' + LISTS[seg.key].length);
}
log('  分段集合互斥校验：today+overdue+week=' + (COUNTS.today + COUNTS.overdue + COUNTS.week) + ' 条，全部(未完成)=' + COUNTS.all + ' 条');

const f = { sopType: 'renewal', company: '', priority: '', source: '' };
const filteredAll = Core.filterTodos(ALL, f);
const filteredBody = Views.renderSegmentBody(filteredAll, NOW, { seg: 'all', filters: f });
check('筛选「续约跟进」后全部段 5 条，渲染行数一致', filteredAll.length === 5 && Views.countRows(filteredBody) === 5, Views.countRows(filteredBody) + ' 行');

/* ---------- (b) AC2 条数与逾期时长 ---------- */
head('(b) AC2 样例待办 >= 20 条，其中 5 条显示已逾期时长');
check('总条数 >= 20', Data.TODOS.length >= 20, '实际 ' + Data.TODOS.length + ' 条');
let overdueCnt = 0;
log('  编号          截止时间            剩余/逾期（逐条）');
for (const t of Core.sortTodos(Data.TODOS)) {
  const r = Core.formatRemaining(t.dueAt, NOW);
  if (r.kind === 'overdue') overdueCnt++;
  log('  ' + t.id.padEnd(12) + '  ' + Core.formatDue(t.dueAt, true).padEnd(18) + '  ' + r.text);
}
check('恰有 5 条显示已逾期时长', overdueCnt === 5, '实际 ' + overdueCnt + ' 条');
const overdueRows = Views.countRows(Views.renderSegmentBody(LISTS.overdue, NOW, { seg: 'overdue', filters: Core.emptyFilters() }));
check('逾期分段画板渲染 5 行且每行含「已逾期」', overdueRows === 5 && (Views.renderSegmentBody(LISTS.overdue, NOW, { seg: 'overdue', filters: Core.emptyFilters() }).match(/已逾期 /g) || []).length === 5);
check('剩余时间文案以「剩余」开头', Data.TODOS.filter((t) => Core.formatRemaining(t.dueAt, NOW).kind === 'remaining').every((t) => Core.formatRemaining(t.dueAt, NOW).text.startsWith('剩余 ')));

/* ---------- (c) AC3 勾选分流 ---------- */
head('(c) AC3 勾选完成分流：含必填表单 -> 执行页；无必填表单 -> 直接完成');
const formTodo = Data.TODOS.find((t) => t.hasRequiredForm && t.id === 'T-3106-07');
const plainTodo = Data.TODOS.find((t) => !t.hasRequiredForm && t.id === 'T-3106-08');

const r1 = Core.applyCheckbox(Data.TODOS, formTodo.id, NOW);
const after1 = r1.todos.find((t) => t.id === formTodo.id);
log('  对照组 1（含必填表单）: ' + formTodo.id + '「' + formTodo.title + '」 formKey=' + formTodo.formKey);
log('    decision=' + r1.result.action + '  route=' + r1.result.route + '  completedAt=' + after1.completedAt + '  status=' + after1.status);
check('含表单：跳转执行页（action=navigate）', r1.result.action === 'navigate');
check('含表单：路由为 #/sop/todos/' + formTodo.id + '/execute', r1.result.route === '#/sop/todos/' + formTodo.id + '/execute');
check('含表单：待办未被标记完成', after1.completedAt === null && after1.status === 'pending');

const r2 = Core.applyCheckbox(Data.TODOS, plainTodo.id, NOW);
const after2 = r2.todos.find((t) => t.id === plainTodo.id);
log('  对照组 2（无必填表单）: ' + plainTodo.id + '「' + plainTodo.title + '」 formKey=' + plainTodo.formKey);
log('    decision=' + r2.result.action + '  route=' + r2.result.route + '  completedAt=' + after2.completedAt + '  status=' + after2.status);
check('无表单：直接完成（action=complete）', r2.result.action === 'complete' && r2.result.route === null);
check('无表单：写入完成时间，今日角标 6 -> 5', !!after2.completedAt && Core.segmentCounts(r2.todos, NOW).today === 5, 'today=' + Core.segmentCounts(r2.todos, NOW).today);

const execHtml = Views.renderExecutePage(formTodo, Data.FORMS[formTodo.formKey]);
check('执行页画板含 exec-page / exec-form / 必填标记', execHtml.includes('data-testid="exec-page"') && execHtml.includes('data-testid="exec-form"') && execHtml.includes('required aria-required="true"'));
const notFilled = Core.submitExecution(Data.TODOS, formTodo.id, {}, Data.FORMS[formTodo.formKey], NOW);
check('执行页必填未填时提交被拒', notFilled.ok === false && notFilled.errors.length > 0, notFilled.errors.join('；'));

/* ---------- (d) AC4 三态 ---------- */
head('(d) AC4 三态画板：今日已清空 / 加载中 / 报错');
const emptyHtml = Views.renderSegmentBody([], NOW, { seg: 'today', filters: Core.emptyFilters(), state: 'ready' });
const loadHtml = Views.renderSegmentBody([], NOW, { seg: 'today', state: 'loading' });
const errHtml = Views.renderSegmentBody([], NOW, { seg: 'today', state: 'error' });
check('空态命中「今日已清空」+ data-state=empty-today', emptyHtml.includes('今日已清空') && emptyHtml.includes('data-state="empty-today"'));
check('加载态命中「正在加载待办」+ aria-busy + 骨架行', loadHtml.includes('正在加载待办') && loadHtml.includes('aria-busy="true"') && loadHtml.includes('data-state="loading"'));
check('报错态命中「加载失败」+ 错误码 + 重试按钮', errHtml.includes('加载失败') && errHtml.includes('SOP_TODO_FETCH_FAILED') && errHtml.includes('data-testid="retry"'));
const cleared = Core.applyScenario(Data.TODOS, 'overdue-clear', NOW);
check('逾期为 0 场景可达（逾期角标 0 + 「逾期已清零」）', Core.segmentCounts(cleared, NOW).overdue === 0 && Views.renderSegmentBody([], NOW, { seg: 'overdue', filters: Core.emptyFilters() }).includes('逾期已清零'));
const todayClear = Core.applyScenario(Data.TODOS, 'today-clear', NOW);
check('今日已清空场景角标为 0', Core.segmentCounts(todayClear, NOW).today === 0);

/* ---------- (e) 转交 / 延期 ---------- */
head('(e) 转交与延期：字段、校验、状态流转');
const t9 = () => Data.TODOS.find((t) => t.id === 'T-3106-09');
const trModal = Views.renderTransferModal(t9(), Data.EMPLOYEES);
check('转交弹窗含选择员工 + 原因输入', trModal.includes('data-testid="transfer-employee"') && trModal.includes('data-testid="transfer-reason"'));
const trSubmit = trModal.slice(trModal.indexOf('data-testid="transfer-submit"')).slice(0, 120);
check('转交弹窗原因为空时提交按钮禁用', trSubmit.includes('disabled'));
const trBad = Core.validateTransfer({ toEmployee: 'E-02', reason: '   ' }, Data.EMPLOYEES, t9());
check('转交原因为空 -> 校验不通过', trBad.ok === false && trBad.errors.includes('转交原因不能为空'));
const trOk = Core.transferTodo(Data.TODOS, 'T-3106-09', { toEmployee: 'E-07', reason: '客户改约下周，请客户成功同事接手' }, Data.EMPLOYEES, NOW);
const trRow = trOk.ok && trOk.todos.find((t) => t.id === 'T-3106-09');
check('转交成功后指派人变更并留痕', trOk.ok === true && trRow.assignee === '陆清和' && !!trRow.transferReason, trOk.ok ? '新指派人=' + trRow.assignee : trOk.errors.join('；'));

const dfModal = Views.renderDeferModal(t9(), NOW);
check('延期弹窗含新截止时间 + 原因输入', dfModal.includes('data-testid="defer-due"') && dfModal.includes('data-testid="defer-reason"'));
check('延期弹窗原因为空时提交按钮禁用', dfModal.slice(dfModal.indexOf('data-testid="defer-submit"')).slice(0, 120).includes('disabled'));
const dfBad = Core.validateDefer({ newDueAt: '2026-12-15T10:00', reason: '' }, t9(), NOW);
check('延期原因为空 -> 校验不通过', dfBad.ok === false && dfBad.errors.includes('延期原因不能为空'));
const dfOk = Core.deferTodo(Data.TODOS, 'T-3106-09', { newDueAt: '2026-12-15T10:00', reason: '客户临时出差，改约下周' }, NOW);
const dfRow = dfOk.ok && dfOk.todos.find((t) => t.id === 'T-3106-09');
const dfRowHtml = Views.renderRow(dfRow, NOW);
check('延期提交后该行状态为「延期待批」', dfOk.ok === true && dfRow.status === 'deferred' && Core.statusLabel(dfRow) === '延期待批');
check('延期行渲染出「延期待批」徽标与「申请延至 12-15 10:00」', dfRowHtml.includes('延期待批') && dfRowHtml.includes('申请延至 12-15 10:00'));

/* ---------- 排序 ---------- */
head('(f) 排序规则：截止时间升序，同一截止时间按优先级 高->中->低');
const sorted = Core.sortTodos(Data.TODOS);
let sortOk = true;
for (let i = 1; i < sorted.length; i++) {
  const p = Core.toMs(sorted[i - 1].dueAt), c = Core.toMs(sorted[i].dueAt);
  if (p > c || (p === c && Core.priorityRank(sorted[i - 1].priority) > Core.priorityRank(sorted[i].priority))) sortOk = false;
}
check('全量排序稳定有序', sortOk);
log('  排序后前 6 条：' + sorted.slice(0, 6).map((t) => t.id + '/' + Core.formatDue(t.dueAt) + '/' + t.priority).join('  '));
check('逾期分段顺序固定为 T-3106-01..05', LISTS.overdue.map((t) => t.id).join(',') === 'T-3106-01,T-3106-02,T-3106-03,T-3106-04,T-3106-05');

/* ---------- 汇总 ---------- */
head('汇总');
const total = failed === 0 ? '全部通过' : failed + ' 项失败';
log('  断言结果：' + total + '（失败 ' + failed + ' 项）');
log('  分段角标：today=' + COUNTS.today + ' overdue=' + COUNTS.overdue + ' week=' + COUNTS.week + ' all=' + COUNTS.all);
log('  截图与画板清单见 docs/screenshots/，交互说明见 docs/interaction-spec.md');

const outDir = path.join(root, 'docs/checks');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'selftest.log'), lines.join('\n') + '\n', 'utf8');
process.exit(failed === 0 ? 0 : 1);
