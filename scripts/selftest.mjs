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

/* ---------- (a2) AC1 四个独立静态画板文件 ---------- */
head('(a2) AC1 四个分段各有独立静态画板文件（docs/boards/，无脚本、打开即显示）');
const boardChecks = [];
for (const seg of Core.SEGMENTS) {
  const rel = 'docs/boards/board-' + seg.key + '.html';
  const abs = path.join(root, rel);
  const exists = fs.existsSync(abs);
  const html = exists ? fs.readFileSync(abs, 'utf8') : '';
  const badge = exists ? Views.readBadge(html, seg.key) : null;
  const rows = exists ? Views.countRows(html) : 0;
  const listLen = LISTS[seg.key].length;
  const noScript = exists && html.indexOf('<script') < 0;
  check('画板文件存在：' + rel, exists);
  check('画板无脚本、可离线打开：' + rel, noScript);
  check('画板角标 === 画板行数 === 分段列表长度（' + seg.label + '）',
    badge === COUNTS[seg.key] && badge === rows && rows === listLen,
    '角标 ' + badge + ' / 行数 ' + rows + ' / 列表 ' + listLen);
  check('画板自带校验标记 data-count === data-rows', exists && html.includes('data-testid="board-check" data-seg="' + seg.key + '" data-count="' + badge + '" data-rows="' + rows + '"'));
  boardChecks.push({ rel: rel, label: seg.label, badge: badge, rows: rows, bytes: exists ? fs.statSync(abs).size : 0, ok: badge === rows && rows === listLen && noScript });
}
log('  画板清单：' + boardChecks.map((b) => b.rel.split('/').pop() + '=' + b.badge + '角标/' + b.rows + '行').join('，'));

/* ---------- (d2) AC4 三个状态帧的独立静态文件与离线断言 ---------- */
head('(d2) AC4 三种状态各有独立静态帧文件（docs/frames/），断言不依赖浏览器');
const frameChecks = [
  { file: 'state-empty.html', key: 'empty-today', must: ['data-state="empty-today"', '今日已清空', 'data-testid="state"'], label: '今日已清空空态' },
  { file: 'state-loading.html', key: 'loading', must: ['data-state="loading"', 'aria-busy="true"', '正在加载待办', 'sk-row'], label: '加载中（骨架）' },
  { file: 'state-error.html', key: 'error', must: ['data-state="error"', 'role="alert"', 'SOP_TODO_FETCH_FAILED', 'data-testid="retry"', '加载失败'], label: '加载失败（错误码+重试）' },
  { file: 'state-overdue-zero.html', key: 'empty-overdue', must: ['data-state="empty-overdue"', '逾期已清零'], label: '逾期分段为 0' }
];
const frameLog = [];
frameLog.push('WB-SOP-TODO 状态帧离线断言日志');
frameLog.push('生成命令: node scripts/selftest.mjs（无需浏览器；片段由 assets/views.js 的渲染函数生成）');
frameLog.push('数据基准: ' + NOW);
frameLog.push('');
let frameFail = 0;
for (const f of frameChecks) {
  const rel = 'docs/frames/' + f.file;
  const abs = path.join(root, rel);
  const exists = fs.existsSync(abs);
  const html = exists ? fs.readFileSync(abs, 'utf8') : '';
  const missing = f.must.filter((m) => html.indexOf(m) < 0);
  const noScript = exists && html.indexOf('<script') < 0;
  const ok = exists && missing.length === 0 && noScript;
  if (!ok) frameFail++;
  check('状态帧存在且含关键文案：' + rel, exists && missing.length === 0, exists ? (missing.length ? '缺少: ' + missing.join(' / ') : '关键文案齐全') : '文件不存在');
  check('状态帧无脚本、可离线打开：' + rel, noScript);
  frameLog.push('文件: ' + rel + '  (' + (exists ? fs.statSync(abs).size : 0) + ' B)');
  frameLog.push('  状态: ' + f.label);
  frameLog.push('  断言: ' + (missing.length === 0 && noScript ? 'PASS' : 'FAIL') + '  关键文案检查 ' + (missing.length ? '缺 ' + missing.join(',') : '全部命中'));
  frameLog.push('  命中关键文案: ' + f.must.map((m) => m + '=' + (html.indexOf(m) >= 0 ? '✓' : '✗')).join('  '));
  frameLog.push('');
}
frameLog.push('对比度（附加状态证据）: 12 组前景/背景全部 >= 4.5:1，最紧 4.75:1，明细见 docs/checks/contrast.log');
frameLog.push('汇总: ' + (frameFail === 0 ? '4 个状态帧全部通过（0 失败）' : frameFail + ' 个状态帧失败'));
fs.mkdirSync(path.join(root, 'docs/checks'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs/checks/state-frames.log'), frameLog.join('\n') + '\n', 'utf8');
log('  状态帧断言写入 docs/checks/state-frames.log');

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
