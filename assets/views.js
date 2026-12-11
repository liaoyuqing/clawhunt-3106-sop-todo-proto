/*!
 * views.js — WB-SOP-TODO 渲染层
 *
 * 所有 HTML 片段都由纯函数产出（输入数据 → 字符串），因此 node --test 不需要浏览器
 * 就能断言「角标数字 === 列表行数」「空态文案」「弹窗字段与禁用态」等界面事实。
 * 依赖 core.js（浏览器需先加载 core.js）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(require('./core.js')); }
  else { root.SopViews = factory(root.SopCore); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core) {
  'use strict';

  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function sopName(todo) { return Core.SOP_LABEL[todo.sopType] || todo.sopType; }

  function renderTabs(counts, activeSeg) {
    var html = ['<div class="tabs" role="tablist" aria-label="待办分段">'];
    for (var i = 0; i < Core.SEGMENTS.length; i++) {
      var seg = Core.SEGMENTS[i];
      var n = counts[seg.key] || 0;
      var on = seg.key === activeSeg;
      html.push(
        '<button type="button" class="tab' + (on ? ' is-active' : '') + '"' +
        ' role="tab" data-seg="' + seg.key + '" data-act="switch-seg"' +
        ' aria-selected="' + (on ? 'true' : 'false') + '" title="' + esc(seg.desc) + '">' +
        '<span class="tab-label">' + esc(seg.label) + '</span>' +
        '<span class="tab-badge' + (seg.key === 'overdue' && n > 0 ? ' is-alert' : '') + '"' +
        ' data-testid="seg-badge" data-seg="' + seg.key + '" data-count="' + n + '">' + n + '</span>' +
        '</button>'
      );
    }
    html.push('</div>');
    return html.join('');
  }

  function selectOpts(items, value, keyName, labelName) {
    var out = ['<option value="">全部</option>'];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var v = typeof it === 'string' ? it : it[keyName];
      var l = typeof it === 'string' ? it : it[labelName];
      out.push('<option value="' + esc(v) + '"' + (v === value ? ' selected' : '') + '>' + esc(l) + '</option>');
    }
    return out.join('');
  }

  function renderFilters(filters, opts) {
    var f = filters || Core.emptyFilters();
    var active = Core.hasActiveFilters(f);
    return [
      '<div class="filters" data-testid="filters">',
      '<div class="field-inline"><span class="fl">SOP 类型</span>',
      '<select data-filter="sopType" data-testid="filter-sopType">',
      selectOpts(opts.sopTypes, f.sopType, 'key', 'label'),
      '</select></div>',
      '<div class="field-inline"><span class="fl">关联会员企业</span>',
      '<select data-filter="company" data-testid="filter-company">',
      selectOpts(opts.companies, f.company),
      '</select></div>',
      '<div class="field-inline"><span class="fl">优先级</span>',
      '<select data-filter="priority" data-testid="filter-priority">',
      selectOpts(opts.priorities, f.priority, 'key', 'label'),
      '</select></div>',
      '<div class="field-inline"><span class="fl">来源</span>',
      '<select data-filter="source" data-testid="filter-source">',
      selectOpts(opts.sources, f.source, 'key', 'label'),
      '</select></div>',
      '<button type="button" class="btn btn-text" data-act="clear-filters"' + (active ? '' : ' disabled') + '>重置筛选</button>',
      '</div>'
    ].join('');
  }

  function renderCheck(todo) {
    return '<label class="check" title="勾选完成">' +
      '<input type="checkbox" data-testid="todo-check" data-id="' + esc(todo.id) + '"' +
      ' aria-label="完成待办：' + esc(todo.title) + '">' +
      '<span class="check-box" aria-hidden="true"></span></label>';
  }

  function renderRow(todo, now) {
    var remain = Core.formatRemaining(todo.dueAt, Core.toMs(now));
    var seg = Core.segmentOf(todo, now) || 'all';
    var deferred = todo.status === 'deferred';
    var chips = [];
    if (todo.hasRequiredForm) chips.push('<span class="chip chip-form" title="该步骤含必填表单，勾选会跳转执行页">需填表</span>');
    if (deferred) chips.push('<span class="chip chip-defer" data-testid="chip-deferred">延期待批</span>');

    return [
      '<tr class="row" data-testid="todo-row" data-id="' + esc(todo.id) + '"' +
      ' data-seg="' + esc(seg) + '" data-priority="' + esc(todo.priority) + '"',
      ' data-status="' + esc(todo.status) + '">',
      '<td class="cell-check">' + renderCheck(todo) + '</td>',
      '<td class="cell-main">',
      '<div class="row-title">' + esc(todo.title) + chips.join('') + '</div>',
      '<div class="row-meta">',
      '<span class="sop">' + esc(sopName(todo)) + ' · 步骤 ' + todo.stepIndex + '/' + (todo.stepTotal || 0) + '</span>',
      '<span class="sep">·</span>',
      '<span class="company" data-testid="row-company">' + esc(todo.company) + '</span>',
      '<span class="sep">·</span>',
      '<span class="src">' + esc(Core.SOURCE_LABEL[todo.source] || todo.source) + '</span>',
      '</div></td>',
      '<td class="cell-due">',
      '<div class="due">' + esc(Core.formatDue(todo.dueAt, true)) + '</div>',
      '<div class="remain ' + (remain.kind === 'overdue' ? 'is-overdue' : 'is-remaining') + '" data-testid="row-remain">' + esc(remain.text) + '</div>',
      deferred && todo.deferTo ? '<div class="defer-note">申请延至 ' + esc(Core.formatDue(todo.deferTo, false)) + '</div>' : '',
      '</td>',
      '<td class="cell-pri"><span class="pri pri-' + esc(todo.priority) + '">' + esc(Core.PRIORITY_LABEL[todo.priority] || todo.priority) + '</span></td>',
      '<td class="cell-owner" data-testid="row-owner">' + esc(todo.assignee) + '</td>',
      '<td class="cell-act">',
      '<button type="button" class="btn-ghost" data-act="transfer" data-id="' + esc(todo.id) + '">转交</button>',
      '<button type="button" class="btn-ghost" data-act="defer" data-id="' + esc(todo.id) + '">延期</button>',
      '</td>',
      '</tr>'
    ].join('');
  }

  function renderTable(list, now) {
    var rows = [];
    for (var i = 0; i < list.length; i++) rows.push(renderRow(list[i], now));
    return [
      '<div class="table-wrap">',
      '<table class="todo-table" data-testid="todo-table">',
      '<thead><tr>',
      '<th class="col-check">完成</th>',
      '<th class="col-main">待办</th>',
      '<th class="col-due">截止时间 / 剩余</th>',
      '<th class="col-pri">优先级</th>',
      '<th class="col-owner">指派人</th>',
      '<th class="col-act">操作</th>',
      '</tr></thead>',
      '<tbody data-testid="todo-tbody">',
      rows.join(''),
      '</tbody></table></div>',
      '<div class="table-foot" data-testid="table-foot">共 <b>' + list.length + '</b> 条 · 排序：截止时间升序，同一时间按优先级 高 → 中 → 低</div>'
    ].join('');
  }

  function renderLoading() {
    var sk = [];
    for (var i = 0; i < 5; i++) {
      sk.push('<div class="sk-row"><span class="sk sk-check"></span><span class="sk sk-main"></span>' +
        '<span class="sk sk-due"></span><span class="sk sk-pri"></span></div>');
    }
    return '<div class="state state-loading" data-testid="state" data-state="loading" aria-busy="true">' +
      '<div class="state-title">正在加载待办…</div>' +
      '<div class="state-desc">GET /api/v1/sop/todos?segment=today&amp;page=1</div>' +
      '<div class="sk-wrap">' + sk.join('') + '</div></div>';
  }

  function renderError() {
    return '<div class="state state-error" data-testid="state" data-state="error" role="alert">' +
      '<div class="state-icon" aria-hidden="true">!</div>' +
      '<div class="state-title">加载失败，请稍后重试</div>' +
      '<div class="state-desc">错误码 <code data-testid="error-code">SOP_TODO_FETCH_FAILED</code> · 请求 ID req-3106-demo-0815</div>' +
      '<div class="state-actions"><button type="button" class="btn btn-primary" data-act="retry" data-testid="retry">重试</button>' +
      '<button type="button" class="btn" data-act="switch-seg" data-seg="all">查看全部待办</button></div></div>';
  }

  function renderEmptyToday() {
    return '<div class="state state-empty" data-testid="state" data-state="empty-today">' +
      '<div class="state-icon is-ok" aria-hidden="true">✓</div>' +
      '<div class="state-title" data-testid="empty-title">今日已清空</div>' +
      '<div class="state-desc">今天到期且未逾期的待办都已处理完毕。逾期待办请到「逾期」分段继续处理。</div>' +
      '<div class="state-actions"><button type="button" class="btn btn-primary" data-act="switch-seg" data-seg="overdue">查看逾期待办</button>' +
      '<button type="button" class="btn" data-act="switch-seg" data-seg="week">查看本周待办</button></div></div>';
  }

  function renderEmptyOverdue() {
    return '<div class="state state-empty" data-testid="state" data-state="empty-overdue">' +
      '<div class="state-icon is-ok" aria-hidden="true">✓</div>' +
      '<div class="state-title" data-testid="empty-title">逾期已清零</div>' +
      '<div class="state-desc">当前没有超过截止时间仍未完成的待办，逾期分段数量为 0。</div>' +
      '<div class="state-actions"><button type="button" class="btn btn-primary" data-act="switch-seg" data-seg="today">返回今日待办</button></div></div>';
  }

  function renderEmptyFiltered(filters) {
    var bits = [];
    if (filters) {
      if (filters.sopType) bits.push('SOP 类型');
      if (filters.company) bits.push('关联企业');
      if (filters.priority) bits.push('优先级');
      if (filters.source) bits.push('来源');
    }
    return '<div class="state state-empty state-filtered" data-testid="state" data-state="empty-filtered">' +
      '<div class="state-icon" aria-hidden="true">⌕</div>' +
      '<div class="state-title" data-testid="empty-title">没有符合筛选条件的待办</div>' +
      '<div class="state-desc">已按 ' + esc(bits.join(' / ')) + ' 筛选，当前分段没有命中项。</div>' +
      '<div class="state-actions"><button type="button" class="btn btn-primary" data-act="clear-filters">清除筛选条件</button></div></div>';
  }

  /* 分段主体：状态优先于数据，数据为空再分「今日 / 逾期 / 筛选」三种空态。 */
  function renderSegmentBody(list, now, opts) {
    var o = opts || {};
    if (o.state === 'loading') return renderLoading();
    if (o.state === 'error') return renderError();
    if (!list || list.length === 0) {
      if (o.seg === 'today') return renderEmptyToday();
      if (o.seg === 'overdue') return renderEmptyOverdue();
      return renderEmptyFiltered(o.filters);
    }
    return renderTable(list, now);
  }

  function renderField(fd) {
    var id = 'f-' + fd.key;
    var req = fd.required ? ' required aria-required="true"' : '';
    var star = fd.required ? '<i class="req">*</i>' : '';
    var control;
    if (fd.type === 'textarea') {
      control = '<textarea id="' + id + '" data-field="' + esc(fd.key) + '" rows="3"' + req + '></textarea>';
    } else if (fd.type === 'select') {
      var os = ['<option value="">请选择</option>'];
      for (var i = 0; i < fd.options.length; i++) {
        os.push('<option value="' + esc(fd.options[i]) + '">' + esc(fd.options[i]) + '</option>');
      }
      control = '<select id="' + id + '" data-field="' + esc(fd.key) + '"' + req + '>' + os.join('') + '</select>';
    } else {
      control = '<input id="' + id + '" type="' + esc(fd.type) + '" data-field="' + esc(fd.key) + '"' + req + '>';
    }
    return '<label class="field" for="' + id + '"><span class="field-label">' + esc(fd.label) + star +
      (fd.required ? '' : '<em class="opt">选填</em>') + '</span>' + control + '</label>';
  }

  function renderTransferModal(todo, employees) {
    var opts = ['<option value="">请选择员工</option>'];
    for (var i = 0; i < employees.length; i++) {
      var e = employees[i];
      opts.push('<option value="' + esc(e.id) + '"' + (e.name === todo.assignee ? ' disabled' : '') + '>' +
        esc(e.name) + ' · ' + esc(e.role) + (e.self ? '（本人）' : '') + '</option>');
    }
    return [
      '<div class="modal-mask" data-testid="modal-transfer" data-state="open">',
      '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="tf-title">',
      '<div class="modal-head"><h3 id="tf-title">转交待办</h3>',
      '<button type="button" class="modal-x" data-act="close-modal" aria-label="关闭">×</button></div>',
      '<div class="modal-body">',
      '<p class="modal-sub">待办：<b>' + esc(todo.title) + '</b><br>当前指派人：' + esc(todo.assignee) + ' · 截止 ' + esc(Core.formatDue(todo.dueAt, true)) + '</p>',
      '<label class="field" for="tf-emp"><span class="field-label">转交对象<i class="req">*</i></span>',
      '<select id="tf-emp" data-testid="transfer-employee" data-field="toEmployee">' + opts.join('') + '</select></label>',
      '<label class="field" for="tf-reason"><span class="field-label">转交原因<i class="req">*</i></span>',
      '<textarea id="tf-reason" data-testid="transfer-reason" data-field="reason" rows="3" placeholder="说明为什么要转交，接收人会在工作台收到通知"></textarea>',
      '<span class="field-hint">必填，不超过 200 字</span></label>',
      '<div class="modal-err" data-testid="modal-error" hidden></div>',
      '</div>',
      '<div class="modal-foot">',
      '<button type="button" class="btn" data-act="close-modal">取消</button>',
      '<button type="button" class="btn btn-primary" data-testid="transfer-submit" data-act="submit-transfer" disabled>确认转交</button>',
      '</div></div></div>'
    ].join('');
  }

  function renderDeferModal(todo, now) {
    var guess = new Date(Core.toMs(todo.dueAt) + 2 * 86400000);
    var g = Core.parts(guess.getTime());
    var guessStr = g.y + '-' + (g.mo < 10 ? '0' : '') + g.mo + '-' + (g.d < 10 ? '0' : '') + g.d +
      'T' + (g.h < 10 ? '0' : '') + g.h + ':' + (g.mi < 10 ? '0' : '') + g.mi;
    return [
      '<div class="modal-mask" data-testid="modal-defer" data-state="open">',
      '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="df-title">',
      '<div class="modal-head"><h3 id="df-title">申请延期</h3>',
      '<button type="button" class="modal-x" data-act="close-modal" aria-label="关闭">×</button></div>',
      '<div class="modal-body">',
      '<p class="modal-sub">待办：<b>' + esc(todo.title) + '</b><br>原截止时间：' + esc(Core.formatDue(todo.dueAt, true)) + '</p>',
      '<label class="field" for="df-due"><span class="field-label">新的截止时间<i class="req">*</i></span>',
      '<input id="df-due" type="datetime-local" data-testid="defer-due" data-field="newDueAt" value="' + guessStr + '">',
      '<span class="field-hint">必须晚于当前时间和原截止时间；当前时间 ' + esc(Core.formatDue(now, true)) + '</span></label>',
      '<label class="field" for="df-reason"><span class="field-label">延期原因<i class="req">*</i></span>',
      '<textarea id="df-reason" data-testid="defer-reason" data-field="reason" rows="3" placeholder="说明延期原因，提交后状态变为「延期待批」，待主管批准"></textarea>',
      '<span class="field-hint">必填，不超过 200 字</span></label>',
      '<div class="modal-err" data-testid="modal-error" hidden></div>',
      '</div>',
      '<div class="modal-foot">',
      '<button type="button" class="btn" data-act="close-modal">取消</button>',
      '<button type="button" class="btn btn-primary" data-testid="defer-submit" data-act="submit-defer" disabled>提交延期申请</button>',
      '</div></div></div>'
    ].join('');
  }

  function renderExecutePage(todo, form) {
    var fields = [];
    var fl = (form && form.fields) || [];
    for (var i = 0; i < fl.length; i++) fields.push(renderField(fl[i]));
    return [
      '<div class="exec" data-testid="exec-page" data-todo="' + esc(todo.id) + '">',
      '<a class="crumb" href="#/sop/todos?seg=today" data-act="back">← 返回 SOP 待办</a>',
      '<div class="exec-banner" data-testid="exec-banner">该步骤含必填表单：在列表里勾选不会直接完成，必须在本页填写并提交。</div>',
      '<div class="exec-head">',
      '<h2>' + esc(todo.title) + '</h2>',
      '<p>' + esc(sopName(todo)) + ' SOP · 步骤 ' + todo.stepIndex + '/' + (todo.stepTotal || 0) +
      ' · ' + esc(todo.company) + ' · 截止 ' + esc(Core.formatDue(todo.dueAt, true)) + '</p>',
      '</div>',
      '<form class="exec-form" data-testid="exec-form" novalidate>',
      fields.join(''),
      '<div class="modal-err" data-testid="exec-error" hidden></div>',
      '<div class="exec-actions">',
      '<button type="button" class="btn" data-act="back">取消</button>',
      '<button type="submit" class="btn btn-primary" data-testid="exec-submit">提交并完成</button>',
      '</div></form></div>'
    ].join('');
  }

  function renderToast(text, kind) {
    return '<div class="toast' + (kind ? ' toast-' + kind : '') + '" data-testid="toast" role="status">' + esc(text) + '</div>';
  }

  function countRows(html) {
    var n = 0; var i = 0;
    while (true) {
      var k = html.indexOf('data-testid="todo-row"', i);
      if (k < 0) break;
      n++; i = k + 1;
    }
    return n;
  }

  function readBadge(html, seg) {
    var key = 'data-testid="seg-badge" data-seg="' + seg + '" data-count="';
    var k = html.indexOf(key);
    if (k < 0) return null;
    var start = k + key.length;
    var end = html.indexOf('"', start);
    return Number(html.slice(start, end));
  }

  return {
    esc: esc,
    sopName: sopName,
    renderTabs: renderTabs,
    renderFilters: renderFilters,
    renderRow: renderRow,
    renderTable: renderTable,
    renderLoading: renderLoading,
    renderError: renderError,
    renderEmptyToday: renderEmptyToday,
    renderEmptyOverdue: renderEmptyOverdue,
    renderEmptyFiltered: renderEmptyFiltered,
    renderSegmentBody: renderSegmentBody,
    renderTransferModal: renderTransferModal,
    renderDeferModal: renderDeferModal,
    renderExecutePage: renderExecutePage,
    renderToast: renderToast,
    renderField: renderField,
    countRows: countRows,
    readBadge: readBadge
  };
});
