/*!
 * core.js — WB-SOP-TODO 纯逻辑层（无 DOM、无框架）
 *
 * 页面、自检脚本、node --test 用例共用这一份实现，避免「页面一套、测试另一套」。
 * 时区固定 UTC+8（Asia/Shanghai，无夏令时），所有日界/周边界都在毫秒上算，
 * 不依赖运行机器本地时区，因此同一份数据在任何机器上结论一致。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.SopCore = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TZ_MS = 8 * 3600 * 1000;
  var DAY_MS = 86400000;

  var SEGMENTS = [
    { key: 'today', label: '今日', desc: '今天到期、尚未逾期' },
    { key: 'overdue', label: '逾期', desc: '已过截止时间仍未完成' },
    { key: 'week', label: '本周', desc: '今天之后、本周内到期' },
    { key: 'all', label: '全部', desc: '全部未完成待办' }
  ];

  var PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
  var PRIORITY_LABEL = { high: '高', medium: '中', low: '低' };
  var SOURCE_LABEL = { system: '系统触发', manager: '主管指派', self: '自建' };
  var STATUS_LABEL = { pending: '待处理', in_progress: '执行中', deferred: '延期待批', done: '已完成' };
  var SOP_LABEL = {
    onboarding: '新会员入驻', renewal: '续约跟进', event: '活动执行',
    resource: '资源对接', exit: '退租交接'
  };

  function toMs(v) {
    if (typeof v === 'number') return v;
    var n = Date.parse(String(v));
    if (isNaN(n)) throw new Error('无法解析时间: ' + v);
    return n;
  }

  function dayIndex(ms) { return Math.floor((ms + TZ_MS) / DAY_MS); }

  /* 当天 23:59:59.999（UTC+8）的时间戳 */
  function endOfDay(ms) { return (dayIndex(ms) + 1) * DAY_MS - TZ_MS - 1; }

  /* 0=周日 … 6=周六 */
  function weekday(ms) { return ((dayIndex(ms) + 4) % 7 + 7) % 7; }

  /* 本周（周一 00:00 起、周日 23:59:59.999 止）的最后时刻 */
  function endOfWeek(ms) {
    var di = dayIndex(ms);
    var mondayOffset = (weekday(ms) + 6) % 7;
    return (di - mondayOffset + 7) * DAY_MS - TZ_MS - 1;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* 把 UTC+8 的毫秒拆成可读字段 */
  function parts(ms) {
    var d = new Date(ms + TZ_MS);
    return {
      y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(),
      h: d.getUTCHours(), mi: d.getUTCMinutes(), w: d.getUTCDay()
    };
  }

  function formatDue(ms, withYear) {
    var p = parts(toMs(ms));
    var base = pad(p.mo) + '-' + pad(p.d) + ' ' + pad(p.h) + ':' + pad(p.mi);
    return withYear ? (p.y + '-' + base) : base;
  }

  function formatDate(ms) {
    var p = parts(toMs(ms));
    return p.y + '-' + pad(p.mo) + '-' + pad(p.d);
  }

  function humanSpan(ms) {
    var mins = Math.floor(Math.abs(ms) / 60000);
    var days = Math.floor(mins / 1440);
    var hours = Math.floor((mins % 1440) / 60);
    var rest = mins % 60;
    if (days > 0) return days + ' 天' + (hours > 0 ? ' ' + hours + ' 小时' : '');
    if (hours > 0) return hours + ' 小时' + (rest > 0 ? ' ' + rest + ' 分' : '');
    if (rest > 0) return rest + ' 分';
    return '不足 1 分';
  }

  /* 剩余时间 / 已逾期时长。逾期文案固定以「已逾期」开头，供 AC2 统计。 */
  function formatRemaining(dueAt, now) {
    var diff = toMs(dueAt) - toMs(now);
    if (diff < 0) return { kind: 'overdue', text: '已逾期 ' + humanSpan(diff) };
    if (diff === 0) return { kind: 'due-now', text: '今天到期' };
    return { kind: 'remaining', text: '剩余 ' + humanSpan(diff) };
  }

  function isCompleted(todo) { return !!(todo && todo.completedAt); }

  function segmentOf(todo, now) {
    if (!todo || isCompleted(todo)) return null;
    var nowMs = toMs(now);
    var due = toMs(todo.dueAt);
    if (due < nowMs) return 'overdue';
    if (due <= endOfDay(nowMs)) return 'today';
    if (due <= endOfWeek(nowMs)) return 'week';
    return 'beyond';
  }

  function priorityRank(p) {
    return Object.prototype.hasOwnProperty.call(PRIORITY_ORDER, p) ? PRIORITY_ORDER[p] : 3;
  }

  /* 排序：截止时间升序 → 优先级 高/中/低 → 编号，保证稳定且可断言 */
  function sortTodos(list) {
    return list.slice().sort(function (a, b) {
      var d = toMs(a.dueAt) - toMs(b.dueAt);
      if (d !== 0) return d;
      var p = priorityRank(a.priority) - priorityRank(b.priority);
      if (p !== 0) return p;
      return String(a.id) < String(b.id) ? -1 : (String(a.id) > String(b.id) ? 1 : 0);
    });
  }

  /* 四个分段：today / overdue / week 互斥；all 覆盖全部未完成（含 beyond）。 */
  function segmentLists(todos, now) {
    var out = { today: [], overdue: [], week: [], all: [] };
    for (var i = 0; i < todos.length; i++) {
      var todo = todos[i];
      if (isCompleted(todo)) continue;
      out.all.push(todo);
      var seg = segmentOf(todo, now);
      if (seg === 'today' || seg === 'overdue' || seg === 'week') out[seg].push(todo);
    }
    for (var k = 0; k < SEGMENTS.length; k++) out[SEGMENTS[k].key] = sortTodos(out[SEGMENTS[k].key]);
    return out;
  }

  function segmentCounts(todos, now) {
    var s = segmentLists(todos, now);
    var c = {};
    for (var i = 0; i < SEGMENTS.length; i++) c[SEGMENTS[i].key] = s[SEGMENTS[i].key].length;
    return c;
  }

  function emptyFilters() {
    return { sopType: '', company: '', priority: '', source: '' };
  }

  function hasActiveFilters(f) {
    if (!f) return false;
    return !!(f.sopType || f.company || f.priority || f.source);
  }

  function matchesFilters(todo, f) {
    if (!f) return true;
    if (f.sopType && todo.sopType !== f.sopType) return false;
    if (f.company && todo.company !== f.company) return false;
    if (f.priority && todo.priority !== f.priority) return false;
    if (f.source && todo.source !== f.source) return false;
    return true;
  }

  function filterTodos(list, f) {
    if (!hasActiveFilters(f)) return sortTodos(list);
    return sortTodos(list.filter(function (t) { return matchesFilters(t, f); }));
  }

  /* 点击勾选：含必填表单 → 跳执行页；否则就地完成。 */
  function decideCheckbox(todo) {
    if (!todo) return { action: 'error', message: '待办不存在' };
    if (isCompleted(todo)) return { action: 'noop', message: '该待办已完成' };
    if (todo.hasRequiredForm) {
      return {
        action: 'navigate',
        route: executeRoute(todo.id),
        reason: 'required_form',
        message: '该步骤含必填表单，已跳转执行页，填写并提交后才会置为完成'
      };
    }
    return { action: 'complete', route: null, reason: 'no_required_form', message: '已标记完成' };
  }

  function executeRoute(id) { return '#/sop/todos/' + id + '/execute'; }

  /* 就地执行勾选。含表单时返回原数组（不产生完成），并给出跳转路由。 */
  function applyCheckbox(todos, id, now) {
    var idx = -1;
    for (var i = 0; i < todos.length; i++) { if (todos[i].id === id) { idx = i; break; } }
    if (idx < 0) return { todos: todos, result: { action: 'error', message: '待办不存在: ' + id } };
    var todo = todos[idx];
    var decision = decideCheckbox(todo);
    if (decision.action !== 'complete') return { todos: todos, result: decision };
    var next = todos.slice();
    var patch = { completedAt: new Date(toMs(now)).toISOString(), status: 'done', completedVia: 'list-checkbox' };
    next[idx] = Object.assign({}, todo, patch);
    return { todos: next, result: decision };
  }

  /* 执行页提交：校验必填 → 置完成 */
  function submitExecution(todos, id, values, form, now) {
    var errs = [];
    var fields = (form && form.fields) || [];
    for (var i = 0; i < fields.length; i++) {
      var fd = fields[i];
      if (!fd.required) continue;
      var v = values ? values[fd.key] : '';
      if (v === undefined || v === null || String(v).trim() === '') errs.push(fd.label + '为必填项');
    }
    if (errs.length) return { ok: false, errors: errs, todos: todos };
    var next = todos.map(function (t) {
      if (t.id !== id) return t;
      return Object.assign({}, t, {
        status: 'done',
        completedAt: new Date(toMs(now)).toISOString(),
        completedVia: 'execute-page'
      });
    });
    return { ok: true, errors: [], todos: next };
  }

  function employeeById(employees, id) {
    for (var i = 0; i < employees.length; i++) { if (employees[i].id === id) return employees[i]; }
    return null;
  }

  /* 转交：必须选员工 + 填原因；员工不能是当前指派给自己 */
  function validateTransfer(payload, employees, todo) {
    var errs = [];
    var p = payload || {};
    var emp = p.toEmployee ? employeeById(employees, p.toEmployee) : null;
    if (!emp) errs.push('请选择转交对象');
    var reason = (p.reason || '').trim();
    if (!reason) errs.push('转交原因不能为空');
    if (reason.length > 200) errs.push('转交原因不超过 200 字');
    if (emp && todo && emp.name === todo.assignee) errs.push('不能转交给自己');
    return { ok: errs.length === 0, errors: errs, employee: emp };
  }

  function transferTodo(todos, id, payload, employees, now) {
    var idx = -1;
    for (var i = 0; i < todos.length; i++) { if (todos[i].id === id) { idx = i; break; } }
    if (idx < 0) return { ok: false, errors: ['待办不存在'], todos: todos };
    var v = validateTransfer(payload, employees, todos[idx]);
    if (!v.ok) return { ok: false, errors: v.errors, todos: todos };
    var next = todos.slice();
    next[idx] = Object.assign({}, todos[idx], {
      assignee: v.employee.name,
      transferTo: v.employee.id,
      transferReason: String(payload.reason).trim(),
      transferredAt: new Date(toMs(now)).toISOString()
    });
    return { ok: true, errors: [], todos: next, employee: v.employee };
  }

  /* 延期：新截止时间必须晚于当前时间、且晚于原截止时间；原因必填。提交后状态 = 延期待批。 */
  function validateDefer(payload, todo, now) {
    var errs = [];
    var p = payload || {};
    var reason = (p.reason || '').trim();
    if (!reason) errs.push('延期原因不能为空');
    if (reason.length > 200) errs.push('延期原因不超过 200 字');
    if (!p.newDueAt) errs.push('请选择新的截止时间');
    else {
      var t = Date.parse(String(p.newDueAt));
      if (isNaN(t)) errs.push('新的截止时间格式不正确');
      else {
        if (t <= toMs(now)) errs.push('新的截止时间必须晚于当前时间');
        if (todo && t <= toMs(todo.dueAt)) errs.push('新的截止时间必须晚于原截止时间');
      }
    }
    return { ok: errs.length === 0, errors: errs };
  }

  function deferTodo(todos, id, payload, now) {
    var idx = -1;
    for (var i = 0; i < todos.length; i++) { if (todos[i].id === id) { idx = i; break; } }
    if (idx < 0) return { ok: false, errors: ['待办不存在'], todos: todos };
    var v = validateDefer(payload, todos[idx], now);
    if (!v.ok) return { ok: false, errors: v.errors, todos: todos };
    var next = todos.slice();
    next[idx] = Object.assign({}, todos[idx], {
      status: 'deferred',
      deferTo: String(payload.newDueAt),
      deferReason: String(payload.reason).trim(),
      deferredAt: new Date(toMs(now)).toISOString()
    });
    return { ok: true, errors: [], todos: next };
  }

  function statusLabel(todo) {
    if (isCompleted(todo)) return STATUS_LABEL.done;
    return STATUS_LABEL[todo.status] || STATUS_LABEL.pending;
  }

  /* 场景快照：把某分段的待办全部置为已完成，用于「今日已清空 / 逾期已清零」两帧 */
  function applyScenario(todos, scenarioKey, now) {
    if (!scenarioKey) return todos.slice();
    var segMap = { 'today-clear': 'today', 'overdue-clear': 'overdue' };
    var seg = segMap[scenarioKey];
    if (!seg) return todos.slice();
    var lists = segmentLists(todos, now);
    var ids = {};
    lists[seg].forEach(function (t) { ids[t.id] = true; });
    return todos.map(function (t) {
      if (!ids[t.id]) return t;
      return Object.assign({}, t, {
        status: 'done',
        completedAt: new Date(toMs(now)).toISOString(),
        completedVia: 'seed-snapshot'
      });
    });
  }

  return {
    TZ_MS: TZ_MS,
    SEGMENTS: SEGMENTS,
    PRIORITY_ORDER: PRIORITY_ORDER,
    PRIORITY_LABEL: PRIORITY_LABEL,
    SOURCE_LABEL: SOURCE_LABEL,
    STATUS_LABEL: STATUS_LABEL,
    SOP_LABEL: SOP_LABEL,
    toMs: toMs,
    dayIndex: dayIndex,
    endOfDay: endOfDay,
    endOfWeek: endOfWeek,
    weekday: weekday,
    parts: parts,
    formatDue: formatDue,
    formatDate: formatDate,
    humanSpan: humanSpan,
    formatRemaining: formatRemaining,
    isCompleted: isCompleted,
    segmentOf: segmentOf,
    priorityRank: priorityRank,
    sortTodos: sortTodos,
    segmentLists: segmentLists,
    segmentCounts: segmentCounts,
    emptyFilters: emptyFilters,
    hasActiveFilters: hasActiveFilters,
    matchesFilters: matchesFilters,
    filterTodos: filterTodos,
    decideCheckbox: decideCheckbox,
    executeRoute: executeRoute,
    applyCheckbox: applyCheckbox,
    submitExecution: submitExecution,
    validateTransfer: validateTransfer,
    transferTodo: transferTodo,
    validateDefer: validateDefer,
    deferTodo: deferTodo,
    statusLabel: statusLabel,
    applyScenario: applyScenario,
    employeeById: employeeById
  };
});
