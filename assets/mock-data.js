/*!
 * mock-data.js — WB-SOP-TODO 员工工作台 SOP 待办列表 · 虚构样例数据
 *
 * 数据口径（见 docs/interaction-spec.md 「样例数据口径」）：
 *   - 所有企业名、人名、编号、金额均为虚构，与任何真实主体无关；
 *   - 时间基准 NOW 固定为 2026-12-11T10:00:00+08:00（周五），
 *     因此「今日 / 逾期 / 本周」的判定与「剩余时间 / 已逾期时长」的文案都完全可复现；
 *   - 24 条未完成待办：逾期 5 条、今日 6 条、本周 8 条、下下周 5 条（「全部」= 24）；
 *   - 逾期 5 条各自的已逾期时长见 core.formatRemaining 的输出。
 *
 * 浏览器里挂到 window.SopData；Node 里 require() 拿到同一个对象。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.SopData = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var NOW = '2026-12-11T10:00:00+08:00';

  var SOP_TYPES = [
    { key: 'onboarding', label: '新会员入驻', steps: 6, code: 'SOP-ONB' },
    { key: 'renewal', label: '续约跟进', steps: 5, code: 'SOP-REN' },
    { key: 'event', label: '活动执行', steps: 7, code: 'SOP-EVT' },
    { key: 'resource', label: '资源对接', steps: 4, code: 'SOP-RSC' },
    { key: 'exit', label: '退租交接', steps: 6, code: 'SOP-EXT' }
  ];

  var PRIORITIES = [
    { key: 'high', label: '高' },
    { key: 'medium', label: '中' },
    { key: 'low', label: '低' }
  ];

  var SOURCES = [
    { key: 'system', label: '系统触发' },
    { key: 'manager', label: '主管指派' },
    { key: 'self', label: '自建' }
  ];

  var COMPANIES = [
    '青禾云创科技有限公司',
    '木棉空间设计工作室',
    '远帆数据服务有限公司',
    '拾光文化传媒有限公司',
    '常青藤管理咨询有限公司',
    '星野智能装备有限公司',
    '澜川供应链管理有限公司',
    '屿见文化科技有限公司'
  ];

  var EMPLOYEES = [
    { id: 'E-01', name: '林向阳', role: '会员运营', self: true },
    { id: 'E-02', name: '沈知微', role: '会员运营' },
    { id: 'E-03', name: '周砚', role: '活动策划' },
    { id: 'E-04', name: '苏晚晴', role: '资源对接' },
    { id: 'E-05', name: '顾北辰', role: '客户成功' },
    { id: 'E-06', name: '何予安', role: '会员运营' },
    { id: 'E-07', name: '陆清和', role: '客户成功' },
    { id: 'E-08', name: '江浔', role: '活动策划' }
  ];

  /* 步骤表单：仅 formKey 非空的步骤是「含必填表单的步骤」，
     这类待办在列表里的勾选必须跳转执行页，不能就地完成。 */
  var FORMS = {
    'onboarding-1': {
      title: '资料建档',
      fields: [
        { key: 'credit_code', label: '统一社会信用代码', type: 'text', required: true },
        { key: 'contact', label: '联系人姓名', type: 'text', required: true },
        { key: 'phone', label: '联系人电话', type: 'text', required: true },
        { key: 'scope', label: '经营范围摘要', type: 'textarea', required: false }
      ]
    },
    'onboarding-2': {
      title: '资质核验',
      fields: [
        { key: 'license_no', label: '营业执照编号', type: 'text', required: true },
        { key: 'result', label: '核验结论', type: 'select', required: true, options: ['通过', '需补件', '不通过'] },
        { key: 'note', label: '核验说明', type: 'textarea', required: false }
      ]
    },
    'onboarding-4': {
      title: '入驻方案确认',
      fields: [
        { key: 'plan_version', label: '方案版本', type: 'text', required: true },
        { key: 'seats', label: '工位数', type: 'number', required: true },
        { key: 'effect_date', label: '生效日期', type: 'date', required: true },
        { key: 'note', label: '备注', type: 'textarea', required: false }
      ]
    },
    'onboarding-5': {
      title: '合同签署',
      fields: [
        { key: 'contract_no', label: '合同编号', type: 'text', required: true },
        { key: 'sign_date', label: '签署日期', type: 'date', required: true },
        { key: 'amount_fen', label: '合同金额（分）', type: 'number', required: true }
      ]
    },
    'onboarding-6': {
      title: '入驻交接',
      fields: [
        { key: 'handover_date', label: '交接日期', type: 'date', required: true },
        { key: 'key_count', label: '钥匙数量', type: 'number', required: true },
        { key: 'handler', label: '交接人', type: 'text', required: true }
      ]
    },
    'renewal-2': {
      title: '续约意向回访',
      fields: [
        { key: 'channel', label: '回访方式', type: 'select', required: true, options: ['电话', '上门', '线上会议'] },
        { key: 'intent', label: '续约意向', type: 'select', required: true, options: ['明确续约', '考虑中', '不再续约'] },
        { key: 'minutes', label: '回访纪要', type: 'textarea', required: true }
      ]
    },
    'renewal-3': {
      title: '方案与报价',
      fields: [
        { key: 'plan', label: '报价方案', type: 'text', required: true },
        { key: 'amount_fen', label: '折后金额（分）', type: 'number', required: true },
        { key: 'valid_until', label: '有效期至', type: 'date', required: true }
      ]
    },
    'renewal-4': {
      title: '合同续签',
      fields: [
        { key: 'contract_no', label: '新合同编号', type: 'text', required: true },
        { key: 'years', label: '续签年限', type: 'number', required: true },
        { key: 'sign_date', label: '续签日期', type: 'date', required: true }
      ]
    },
    'event-2': {
      title: '场地排期',
      fields: [
        { key: 'room', label: '使用场地', type: 'text', required: true },
        { key: 'start_at', label: '开始时间', type: 'datetime-local', required: true },
        { key: 'end_at', label: '结束时间', type: 'datetime-local', required: true }
      ]
    },
    'exit-1': {
      title: '退租申请',
      fields: [
        { key: 'reason', label: '退租原因', type: 'textarea', required: true },
        { key: 'plan_date', label: '计划退租日期', type: 'date', required: true }
      ]
    },
    'exit-2': {
      title: '费用清算',
      fields: [
        { key: 'receivable_fen', label: '应收金额（分）', type: 'number', required: true },
        { key: 'received_fen', label: '已收金额（分）', type: 'number', required: true },
        { key: 'note', label: '清算说明', type: 'textarea', required: false }
      ]
    },
    'exit-3': {
      title: '设施查验',
      fields: [
        { key: 'result', label: '查验结论', type: 'select', required: true, options: ['完好', '需维修', '需赔偿'] },
        { key: 'detail', label: '查验明细', type: 'textarea', required: true }
      ]
    }
  };

  function sopSteps(key) {
    for (var i = 0; i < SOP_TYPES.length; i++) { if (SOP_TYPES[i].key === key) return SOP_TYPES[i].steps; }
    return 0;
  }

  function t(id, title, company, sopType, step, dueAt, priority, source, assignee, formKey) {
    return {
      id: id,
      title: title,
      company: company,
      sopType: sopType,
      stepIndex: step,
      stepTotal: sopSteps(sopType),
      dueAt: dueAt,
      priority: priority,
      source: source,
      assignee: assignee,
      formKey: formKey || null,
      hasRequiredForm: !!formKey,
      status: 'pending',
      completedAt: null,
      deferTo: null,
      deferReason: null,
      transferTo: null
    };
  }

  var TODOS = [
    /* —— 逾期 5 条（截止时间早于 NOW） —— */
    t('T-3106-01', '资质核验：营业执照与经营范围复核', '青禾云创科技有限公司', 'onboarding', 2, '2026-12-08T18:00:00+08:00', 'high', 'system', '林向阳', 'onboarding-2'),
    t('T-3106-02', '续约方案与报价：三年期折扣测算', '木棉空间设计工作室', 'renewal', 3, '2026-12-09T12:00:00+08:00', 'high', 'manager', '沈知微', 'renewal-3'),
    t('T-3106-03', '活动现场执行：签到与动线值守', '远帆数据服务有限公司', 'event', 5, '2026-12-10T09:30:00+08:00', 'medium', 'system', '周砚', null),
    t('T-3106-04', '资源对接撮合：供应链金融专场', '拾光文化传媒有限公司', 'resource', 3, '2026-12-10T20:00:00+08:00', 'medium', 'self', '苏晚晴', null),
    t('T-3106-05', '退租费用清算：水电与物业分摊', '常青藤管理咨询有限公司', 'exit', 2, '2026-12-11T08:15:00+08:00', 'high', 'manager', '顾北辰', 'exit-2'),

    /* —— 今日 6 条（今天到期、未逾期） —— */
    t('T-3106-06', '入驻方案确认：工位数与生效日期', '星野智能装备有限公司', 'onboarding', 4, '2026-12-11T11:30:00+08:00', 'medium', 'manager', '林向阳', 'onboarding-4'),
    t('T-3106-07', '续约意向回访：到期前 30 天首次触达', '澜川供应链管理有限公司', 'renewal', 2, '2026-12-11T13:00:00+08:00', 'high', 'system', '沈知微', 'renewal-2'),
    t('T-3106-08', '活动物料准备：主视觉与桌卡清点', '屿见文化科技有限公司', 'event', 3, '2026-12-11T15:00:00+08:00', 'medium', 'self', '周砚', null),
    t('T-3106-09', '资源匹配：三家候选供应商对齐', '青禾云创科技有限公司', 'resource', 2, '2026-12-11T17:30:00+08:00', 'high', 'manager', '苏晚晴', null),
    t('T-3106-10', '合同签署：年度会员合同用印', '木棉空间设计工作室', 'onboarding', 5, '2026-12-11T19:00:00+08:00', 'high', 'system', '顾北辰', 'onboarding-5'),
    t('T-3106-11', '钥匙交接：门禁卡与备用钥匙登记', '远帆数据服务有限公司', 'exit', 4, '2026-12-11T22:00:00+08:00', 'medium', 'self', '何予安', null),

    /* —— 本周 8 条（今天之后、本周日 23:59 之前） —— */
    t('T-3106-12', '场地排期：年终路演厅档期锁定', '拾光文化传媒有限公司', 'event', 2, '2026-12-12T09:30:00+08:00', 'high', 'system', '周砚', 'event-2'),
    t('T-3106-13', '合同续签：两年期续签文本确认', '常青藤管理咨询有限公司', 'renewal', 4, '2026-12-12T10:30:00+08:00', 'high', 'manager', '沈知微', 'renewal-4'),
    t('T-3106-14', '需求登记：智能制造产线改造诉求', '星野智能装备有限公司', 'resource', 1, '2026-12-12T14:00:00+08:00', 'low', 'self', '苏晚晴', null),
    t('T-3106-15', '资料建档：会员档案基础信息补录', '澜川供应链管理有限公司', 'onboarding', 1, '2026-12-12T16:00:00+08:00', 'medium', 'system', '何予安', 'onboarding-1'),
    t('T-3106-16', '报名征集：会员开放日名单确认', '屿见文化科技有限公司', 'event', 4, '2026-12-12T18:00:00+08:00', 'medium', 'manager', '江浔', null),
    t('T-3106-17', '设施查验：工位与会议室设备巡检', '青禾云创科技有限公司', 'exit', 3, '2026-12-13T10:00:00+08:00', 'high', 'manager', '顾北辰', 'exit-3'),
    t('T-3106-18', '结果回访：撮合结果两周后回访', '木棉空间设计工作室', 'resource', 4, '2026-12-13T11:30:00+08:00', 'low', 'self', '苏晚晴', null),
    t('T-3106-19', '到期提醒：会员到期前 60 天触达', '远帆数据服务有限公司', 'renewal', 1, '2026-12-13T15:30:00+08:00', 'medium', 'system', '沈知微', null),

    /* —— 下周及以后 5 条（只出现在「全部」） —— */
    t('T-3106-20', '入驻交接：工位与网络账号交付', '拾光文化传媒有限公司', 'onboarding', 6, '2026-12-15T10:00:00+08:00', 'medium', 'system', '何予安', 'onboarding-6'),
    t('T-3106-21', '复盘采集：活动满意度问卷回收', '常青藤管理咨询有限公司', 'event', 6, '2026-12-16T14:00:00+08:00', 'low', 'self', '江浔', null),
    t('T-3106-22', '需求登记：跨境物流资源诉求', '屿见文化科技有限公司', 'resource', 1, '2026-12-18T09:00:00+08:00', 'medium', 'manager', '苏晚晴', null),
    t('T-3106-23', '退租申请：工位缩减退租受理', '星野智能装备有限公司', 'exit', 1, '2026-12-21T15:00:00+08:00', 'high', 'manager', '顾北辰', 'exit-1'),
    t('T-3106-24', '续约归档：续签材料归档入库', '澜川供应链管理有限公司', 'renewal', 5, '2026-12-23T11:00:00+08:00', 'low', 'system', '沈知微', null)
  ];

  /* 状态帧用的数据快照：模拟「今日待办已全部处理」「逾期待办已全部处理」后的库快照。
     它们只改 completedAt，不改任何一条待办的其它字段，因此角标与列表天然一致。 */
  var SCENARIOS = {
    'today-clear': { label: '今日已清空', completeSegments: ['today'] },
    'overdue-clear': { label: '逾期已清零', completeSegments: ['overdue'] }
  };

  return {
    NOW: NOW,
    SOP_TYPES: SOP_TYPES,
    PRIORITIES: PRIORITIES,
    SOURCES: SOURCES,
    COMPANIES: COMPANIES,
    EMPLOYEES: EMPLOYEES,
    FORMS: FORMS,
    TODOS: TODOS,
    SCENARIOS: SCENARIOS
  };
});
