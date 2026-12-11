# clawhunt-3106-sop-todo-proto

会员空间平台 · 员工工作台 SOP 待办列表（WB-SOP-TODO，`/sop/todos`）的可点击原型。
纯静态页面：HTML + CSS + 原生 JS + 内联 mock 数据，**没有后端、没有数据库、没有构建步骤**。

## 快速开始

```bash
# 1. 看原型：直接用浏览器打开
index.html

# 2. 跑单元测试（node >= 18，无第三方依赖）
node --test tests/

# 3. 跑自检（不依赖浏览器，逐条打印证据到 docs/checks/selftest.log）
node scripts/selftest.mjs

# 4.（可选）重新生成截图，需要 playwright-core 与本机 Chromium
npm install            # 只装 playwright-core，不下载浏览器
node scripts/capture-screenshots.mjs
```

> 截图脚本默认从 `node_modules/playwright-core` 找驱动，并自动探测本机 `ms-playwright` 缓存里的 Chromium。
> 若两者都不在默认位置，可用环境变量指定：`PLAYWRIGHT_CORE`（playwright-core 包目录）、`CHROMIUM_PATH`（浏览器可执行文件）。
> 截图不依赖任何服务端，页面以 file 协议直接打开。

## 目录结构

```
index.html                     原型入口（唯一页面，hash 路由）
assets/
  app.css                      全部样式（含无障碍对比度配比）
  mock-data.js                 24 条虚构待办 + 8 家企业 + 8 名员工 + 12 个表单定义
  core.js                      纯逻辑：时间/分段/筛选/排序/勾选分流/转交/延期校验
  views.js                     纯渲染：Tab、筛选、行、状态帧、弹窗、执行页
  app.js                       hash 路由与事件装配
tests/                         node:test 用例（30 条，覆盖 AC1-AC4 + 排序 + 数据卫生）
scripts/
  selftest.mjs                 无浏览器自检，输出 docs/checks/selftest.log
  run-tests.mjs                跑 node --test 并把原始输出写入 docs/checks/unit-tests.log
  capture-screenshots.mjs      无头 Chromium 逐画板截图，写 docs/checks/screenshots.log
  contrast.mjs                 配色与 WCAG 对比度计算
docs/
  interaction-spec.md          交互说明（状态流转、字段、排序、角标口径）
  screenshots/*.png            16 张画板截图
  checks/*.log                 自测与截图证据日志（UTF-8 无 BOM）
```

## 画板与截图

| 文件 | 内容 |
| --- | --- |
| `docs/screenshots/01-board-today.png` | 今日分段画板（角标 6 = 6 行） |
| `docs/screenshots/02-board-overdue.png` | 逾期分段画板（角标 5 = 5 行，均显示已逾期时长） |
| `docs/screenshots/03-board-week.png` | 本周分段画板（角标 8 = 8 行） |
| `docs/screenshots/04-board-all.png` | 全部分段画板（角标 24 = 24 行） |
| `docs/screenshots/05-modal-transfer.png` | 转交弹窗（原因为空，提交禁用） |
| `docs/screenshots/06-modal-transfer-filled.png` | 转交弹窗（选人 + 填原因后可提交） |
| `docs/screenshots/07-modal-defer.png` | 延期弹窗（新截止时间 + 原因，提交禁用） |
| `docs/screenshots/08-modal-defer-filled.png` | 延期弹窗（填齐两项） |
| `docs/screenshots/09-row-deferred.png` | 延期提交后的行：「延期待批」+「申请延至 12-15 10:00」 |
| `docs/screenshots/10-appendix-execute-page.png` | AC3 附录屏：含必填表单的待办勾选后跳执行页 |
| `docs/screenshots/11-appendix-execute-required.png` | AC3 附录屏：必填未填时提交被拒 |
| `docs/screenshots/12-state-empty-today.png` | 今日已清空空态 |
| `docs/screenshots/13-state-loading.png` | 加载中 |
| `docs/screenshots/14-state-error.png` | 加载失败 |
| `docs/screenshots/15-state-overdue-zero.png` | 逾期为 0 |
| `docs/screenshots/16-contrast-check.png` | 配色对比度自检 |

每张图的字节数见 `docs/checks/screenshots.log`（由截图脚本生成，与文件一一对应）。

## 验收对照

| AC | 验证方式 |
| --- | --- |
| AC1 四个分段画板，角标 = 列表条数 | `01`-`04` 截图；`tests/segments.test.cjs`；`docs/checks/selftest.log` 的 (a) 表 |
| AC2 ≥20 条，5 条显示逾期时长 | `docs/checks/selftest.log` 的 (b) 逐条清单；`02-board-overdue.png` |
| AC3 含必填表单勾选跳执行页而非直接完成 | `10`/`11` 附录屏；`tests/checkbox.test.cjs`；selftest (c) 对照组 |
| AC4 空态/加载/报错各一帧 | `12`/`13`/`14` 截图；`tests/states.test.cjs`；selftest (d) |

## 数据与边界

- 数据全部虚构：8 家企业、8 名员工、24 条待办，无真实主体或个人信息。
- 基准时间固定为 2026-12-11 10:00（周五，UTC+8），时间文案由该基准实时计算，保证任何时区打开结果一致。
- 原型不含后端、不做持久化：刷新页面即回到初始数据；转交/延期/完成只改变内存状态。
- 未覆盖：真实权限（谁可转交给谁）、审批流回调、消息通知、批量操作、导出、分页（24 条一次渲染）。
