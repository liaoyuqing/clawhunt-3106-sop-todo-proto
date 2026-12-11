/*!
 * app.js — WB-SOP-TODO 页面装配与交互（原生 JS，无框架、无构建）
 *
 * 路由（hash）：
 *   #/sop/todos                        待办列表
 *   #/sop/todos?seg=today|overdue|week|all
 *   #/sop/todos?state=loading|error    评审用状态帧直达
 *   #/sop/todos?scenario=today-clear|overdue-clear
 *   #/sop/todos/<id>/execute           SOP 步骤执行页（含必填表单的步骤从这里完成）
 */
(function () {
  'use strict';

  var Core = window.SopCore;
  var Views = window.SopViews;
  var Data = window.SopData;
  var NOW = Data.NOW;

  var state = {
    seg: 'today',
    filters: Core.emptyFilters(),
    todos: Data.TODOS.slice(),
    uiState: 'ready',
    forced: null,
    scenario: null,
    modal: null,
    execId: null,
    toast: null,
    booted: false,
    booting: true
  };

  var elTabs = document.getElementById('tabs');
  var elFilters = document.getElementById('filters');
  var elList = document.getElementById('list');
  var elTitle = document.getElementById('list-title');
  var elListPage = document.getElementById('page-list');
  var elExecPage = document.getElementById('page-exec');
  var elModalRoot = document.getElementById('modal-root');
  var elToastRoot = document.getElementById('toast-root');

  var FILTER_OPTS = {
    sopTypes: Data.SOP_TYPES,
    companies: Data.COMPANIES,
    priorities: Data.PRIORITIES,
    sources: Data.SOURCES
  };

  var SEG_TITLE = { today: '今日待办', overdue: '逾期待办', week: '本周待办', all: '全部待办' };

  function parseHash() {
    var raw = String(location.hash || '').replace(/^#/, '');
    if (!raw) return { path: '/sop/todos', query: {} };
    var qi = raw.indexOf('?');
    var p = qi < 0 ? raw : raw.slice(0, qi);
    var qs = qi < 0 ? '' : raw.slice(qi + 1);
    var query = {};
    qs.split('&').forEach(function (pair) {
      if (!pair) return;
      var i = pair.indexOf('=');
      var k = i < 0 ? pair : pair.slice(0, i);
      var val = i < 0 ? '' : pair.slice(i + 1);
      query[decodeURIComponent(k)] = decodeURIComponent(val);
    });
    return { path: p, query: query };
  }

  function route() {
    var r = parseHash();
    var m = r.path.match(/^\/sop\/todos\/(.+)\/execute$/);
    if (m) {
      state.execId = decodeURIComponent(m[1]);
      render();
      return;
    }
    state.execId = null;
    if (r.query.seg && SEG_TITLE[r.query.seg]) state.seg = r.query.seg;
    state.forced = r.query.state || null;
    state.scenario = r.query.scenario || null;
    /* 加载/报错帧由 URL 决定；普通路由（含场景快照）一律回到 ready，
       否则从报错帧点到空态帧会残留上一帧状态。 */
    state.uiState = state.forced || (state.booting ? 'loading' : 'ready');
    render();
  }

  function goList(params) {
    var q = [];
    var seg = params && params.seg ? params.seg : state.seg;
    if (seg && seg !== 'today') q.push('seg=' + seg);
    else if (params && params.seg) q.push('seg=' + seg);
    if (state.forced) q.push('state=' + state.forced);
    if (state.scenario) q.push('scenario=' + state.scenario);
    location.hash = '#/sop/todos' + (q.length ? '?' + q.join('&') : '');
  }

  function visibleTodos() {
    return state.scenario ? Core.applyScenario(state.todos, state.scenario, NOW) : state.todos;
  }

  function computeView() {
    var lists = Core.segmentLists(visibleTodos(), NOW);
    var counts = {};
    var filtered = {};
    Core.SEGMENTS.forEach(function (s) {
      filtered[s.key] = Core.filterTodos(lists[s.key], state.filters);
      counts[s.key] = filtered[s.key].length;
    });
    return { counts: counts, filtered: filtered, lists: lists };
  }

  function render() {
    if (state.execId) { renderExec(); return; }
    elListPage.hidden = false;
    elExecPage.hidden = true;
    var view = computeView();
    elTitle.textContent = SEG_TITLE[state.seg] || '待办';
    elTabs.innerHTML = Views.renderTabs(view.counts, state.seg);
    elFilters.innerHTML = Views.renderFilters(state.filters, FILTER_OPTS);
    elList.innerHTML = Views.renderSegmentBody(view.filtered[state.seg], NOW, {
      seg: state.seg,
      filters: state.filters,
      state: state.uiState
    });
    document.body.setAttribute('data-seg', state.seg);
    document.body.setAttribute('data-ui-state', state.uiState);
    renderModal();
    renderToast();
  }

  function renderExec() {
    var todo = null;
    for (var i = 0; i < state.todos.length; i++) {
      if (state.todos[i].id === state.execId) { todo = state.todos[i]; break; }
    }
    elListPage.hidden = true;
    elExecPage.hidden = false;
    if (!todo) {
      elExecPage.innerHTML = Views.renderError();
      return;
    }
    var form = todo.formKey ? Data.FORMS[todo.formKey] : null;
    elExecPage.innerHTML = Views.renderExecutePage(todo, form);
    var first = elExecPage.querySelector('[data-field]');
    if (first) first.focus();
  }

  function renderModal() {
    if (!state.modal) { elModalRoot.innerHTML = ''; return; }
    var id = state.modal.id;
    var todo = null;
    for (var i = 0; i < state.todos.length; i++) { if (state.todos[i].id === id) { todo = state.todos[i]; break; } }
    if (!todo) { state.modal = null; elModalRoot.innerHTML = ''; return; }
    elModalRoot.innerHTML = state.modal.type === 'transfer'
      ? Views.renderTransferModal(todo, Data.EMPLOYEES)
      : Views.renderDeferModal(todo, NOW);
  }

  function renderToast() {
    if (!state.toast) { elToastRoot.innerHTML = ''; return; }
    elToastRoot.innerHTML = Views.renderToast(state.toast.text, state.toast.kind);
  }

  var toastTimer = null;
  function toast(text, kind) {
    state.toast = { text: text, kind: kind || 'ok' };
    renderToast();
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { state.toast = null; renderToast(); }, 3200);
  }

  function setModalError(msg) {
    var box = elModalRoot.querySelector('[data-testid="modal-error"]');
    if (!box) return;
    box.hidden = !msg;
    box.textContent = msg || '';
  }

  function modalPayload() {
    var root = elModalRoot;
    var out = {};
    root.querySelectorAll('[data-field]').forEach(function (el) { out[el.getAttribute('data-field')] = el.value; });
    return out;
  }

  function syncModalButtons() {
    var p = modalPayload();
    if (state.modal && state.modal.type === 'transfer') {
      var b = elModalRoot.querySelector('[data-testid="transfer-submit"]');
      if (b) b.disabled = !(p.toEmployee && String(p.reason || '').trim());
    } else if (state.modal && state.modal.type === 'defer') {
      var d = elModalRoot.querySelector('[data-testid="defer-submit"]');
      if (d) d.disabled = !(p.newDueAt && String(p.reason || '').trim());
    }
  }

  function openModal(type, id) {
    state.modal = { type: type, id: id };
    renderModal();
    var first = elModalRoot.querySelector('[data-field]');
    if (first) first.focus();
  }

  function closeModal() {
    state.modal = null;
    elModalRoot.innerHTML = '';
  }

  function handleCheckbox(id) {
    var r = Core.applyCheckbox(state.todos, id, NOW);
    state.todos = r.todos;
    if (r.result.action === 'navigate') {
      toast(r.result.message, 'warn');
      location.hash = r.result.route;
      return;
    }
    if (r.result.action === 'complete') {
      toast('已完成：' + shortTitle(id));
      render();
      return;
    }
    toast(r.result.message || '无法完成该待办', 'warn');
  }

  function shortTitle(id) {
    for (var i = 0; i < state.todos.length; i++) {
      if (state.todos[i].id === id) return state.todos[i].title;
    }
    return id;
  }

  function submitTransfer() {
    var p = modalPayload();
    var r = Core.transferTodo(state.todos, state.modal.id, p, Data.EMPLOYEES, NOW);
    if (!r.ok) { setModalError(r.errors.join('；')); return; }
    state.todos = r.todos;
    closeModal();
    render();
    toast('已转交给 ' + r.employee.name + '，等待对方确认');
  }

  function submitDefer() {
    var p = modalPayload();
    var r = Core.deferTodo(state.todos, state.modal.id, p, NOW);
    if (!r.ok) { setModalError(r.errors.join('；')); return; }
    state.todos = r.todos;
    closeModal();
    render();
    toast('延期申请已提交，该待办状态变为「延期待批」');
  }

  function submitExec() {
    var formEl = elExecPage.querySelector('[data-testid="exec-form"]');
    var todo = null;
    for (var i = 0; i < state.todos.length; i++) { if (state.todos[i].id === state.execId) { todo = state.todos[i]; break; } }
    if (!todo) return;
    var values = {};
    formEl.querySelectorAll('[data-field]').forEach(function (el) {
      values[el.getAttribute('data-field')] = el.value;
    });
    var form = todo.formKey ? Data.FORMS[todo.formKey] : null;
    var r = Core.submitExecution(state.todos, todo.id, values, form, NOW);
    if (!r.ok) {
      var box = elExecPage.querySelector('[data-testid="exec-error"]');
      box.hidden = false;
      box.textContent = r.errors.join('；');
      return;
    }
    state.todos = r.todos;
    state.execId = null;
    location.hash = '#/sop/todos?seg=' + state.seg;
    render();
    toast('已提交并完成：' + todo.title);
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    var actEl = t && t.closest ? t.closest('[data-act]') : null;
    if (!actEl) return;
    var act = actEl.getAttribute('data-act');
    var id = actEl.getAttribute('data-id');

    if (act === 'switch-seg') {
      var seg = actEl.getAttribute('data-seg') || 'today';
      state.seg = seg;
      state.uiState = state.forced || 'ready';
      render();
      var q = ['seg=' + seg];
      if (state.forced) q.push('state=' + state.forced);
      if (state.scenario) q.push('scenario=' + state.scenario);
      history.replaceState(null, '', '#/sop/todos?' + q.join('&'));
      return;
    }
    if (act === 'transfer') { openModal('transfer', id); return; }
    if (act === 'defer') { openModal('defer', id); return; }
    if (act === 'close-modal') { closeModal(); return; }
    if (act === 'submit-transfer') { submitTransfer(); return; }
    if (act === 'submit-defer') { submitDefer(); return; }
    if (act === 'clear-filters') { state.filters = Core.emptyFilters(); render(); return; }
    if (act === 'retry') { state.uiState = 'ready'; state.forced = null; render(); toast('已重新加载', 'ok'); return; }
    if (act === 'back') { state.execId = null; location.hash = '#/sop/todos?seg=' + state.seg; render(); return; }
    if (act === 'dev') {
      var mode = actEl.getAttribute('data-dev');
      if (mode === 'normal') { state.forced = null; state.scenario = null; state.uiState = 'ready'; }
      else if (mode === 'loading' || mode === 'error') { state.forced = mode; state.scenario = null; state.uiState = mode; }
      else { state.forced = null; state.scenario = mode; state.uiState = 'ready'; }
      render();
      return;
    }
  });

  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el && el.getAttribute && el.getAttribute('data-act') === 'switch-seg') return;
    if (el && el.getAttribute && el.getAttribute('data-id') && el.getAttribute('data-testid') === 'todo-check') {
      el.checked = false;
      handleCheckbox(el.getAttribute('data-id'));
      return;
    }
    if (el && el.getAttribute && el.getAttribute('data-filter')) {
      state.filters[el.getAttribute('data-filter')] = el.value;
      render();
      return;
    }
    if (el && el.closest && el.closest('[data-testid="modal-transfer"]')) { syncModalButtons(); return; }
    if (el && el.closest && el.closest('[data-testid="modal-defer"]')) { syncModalButtons(); return; }
    if (el && el.getAttribute && el.getAttribute('data-seg')) {
      state.seg = el.getAttribute('data-seg');
      render();
    }
  });

  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (el.closest && (el.closest('[data-testid="modal-transfer"]') || el.closest('[data-testid="modal-defer"]'))) syncModalButtons();
  });

  document.addEventListener('submit', function (ev) {
    if (ev.target && ev.target.getAttribute('data-testid') === 'exec-form') {
      ev.preventDefault();
      submitExec();
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && state.modal) closeModal();
  });

  window.addEventListener('hashchange', route);

  function boot() {
    if (!state.booted) {
      state.booted = true;
      state.uiState = 'loading';
      render();
      setTimeout(function () {
        state.booting = false;
        if (state.uiState === 'loading' && !state.forced) {
          state.uiState = 'ready';
          render();
        }
      }, 650);
    }
    route();
  }

  boot();

  window.__sop = {
    state: state,
    data: Data,
    core: Core,
    views: Views,
    handleCheckbox: handleCheckbox,
    openModal: openModal,
    submitTransfer: submitTransfer,
    submitDefer: submitDefer,
    toast: toast
  };
})();
