#!/usr/bin/env node
/**
 * record-ac3.mjs — AC3 真实操作录屏：含必填表单的 T-3106-07 勾选 → 执行页（未完成），
 * 返回列表后无表单的 T-3106-08 勾选 → 直接完成、今日角标 6 → 5。
 *
 * 做法：有头 Chromium 以 file 协议真实打开 index.html，由 ffmpeg gdigrab 采集浏览器窗口所在的桌面区域。
 * 录屏文件写入 docs/recordings/3106-ac3-checkbox-required-form.mp4；同时把逐步 DOM/状态读数、ffprobe 结果
 * 写入 docs/checks/ac3-recording.log 与 docs/checks/ac3-recording.json（均由本脚本运行时生成，UTF-8 无 BOM）。
 *
 * 用法：node scripts/record-ac3.mjs
 * 需要：playwright-core（npm install 后可用）、本机 Chromium、ffmpeg 与 ffprobe（可用 FFMPEG / FFPROBE 指定路径）。
 * 环境变量：PLAYWRIGHT_CORE（playwright-core 目录）、CHROMIUM_PATH（浏览器可执行文件）、FFMPEG、FFPROBE。
 */
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = path.join(root, 'docs/recordings');
const checkDir = path.join(root, 'docs/checks');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(checkDir, { recursive: true });
const VIDEO_REL = 'docs/recordings/3106-ac3-checkbox-required-form.mp4';
const VIDEO = path.join(root, VIDEO_REL);
const INDEX = 'file:///' + path.join(root, 'index.html').replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/');

function loadPlaywright() {
  const dirs = [
    process.env.PLAYWRIGHT_CORE,
    path.join(root, 'node_modules', 'playwright-core'),
    path.join(root, '..', 'node_modules', 'playwright-core')
  ].filter(Boolean);
  for (const d of dirs) {
    const entry = path.join(d, 'index.js');
    if (fs.existsSync(entry)) return import('file:///' + entry.replace(/\\/g, '/').replace(/^\/?/, ''));
  }
  return null;
}

function findChromium() {
  const explicit = process.env.CHROMIUM_PATH || process.env.PLAYWRIGHT_CHROMIUM;
  if (explicit && fs.existsSync(explicit)) return explicit;
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const cache = path.join(base, 'ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  const builds = fs.readdirSync(cache).filter((n) => n.startsWith('chromium-')).sort().reverse();
  const rels = ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'];
  for (const b of builds) for (const rel of rels) {
    const p = path.join(cache, b, rel);
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pw = await loadPlaywright();
if (!pw) { console.error('未找到 playwright-core：请 npm install 或设置 PLAYWRIGHT_CORE。'); process.exit(2); }
const chromium = pw.chromium || (pw.default && pw.default.chromium);
const browser = await chromium.launch({
  headless: false,
  executablePath: findChromium(),
  args: ['--window-position=0,0', '--window-size=1660,900', '--force-device-scale-factor=1', '--force-color-profile=srgb', '--no-first-run', '--no-default-browser-check']
});
const context = await browser.newContext({ viewport: null, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => { pageErrors.push(String(e.message)); console.error('页面脚本错误：' + e.message); });

/* ---- ffprobe 工具 ---- */
function ffprobe(video) {
  const r = spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_read_frames:format=duration,size,format_name', '-of', 'json', video], { encoding: 'utf8' });
  if (r.status !== 0) return { error: (r.stderr || r.error && r.error.message || 'ffprobe 失败').trim() };
  const j = JSON.parse(r.stdout);
  const s = (j.streams || [])[0] || {}; const f = j.format || {};
  return { codec: s.codec_name, width: s.width, height: s.height, pixFmt: s.pix_fmt, fps: s.r_frame_rate, frames: Number(s.nb_read_frames), duration: Number(f.duration), bytes: Number(f.size), container: f.format_name };
}

/* ---- 开录：先让页面就绪，再把窗口置前，启动 ffmpeg gdigrab 采桌面 ---- */
const started = new Date();
const log = [];
const events = [];
let t0 = 0;
const stamp = () => { const t = (Date.now() - t0) / 1000; const m = String(Math.floor(t / 60)).padStart(2, '0'); const s = (t % 60).toFixed(2).padStart(5, '0'); return m + ':' + s; };
const say = (s) => { log.push(s); console.log(s); };
const step = (title) => { events.push({ at: stamp(), title }); say('[' + stamp() + '] STEP ' + title); };
const note = (k, v) => say('          ' + k + ': ' + v);
const checks = [];
function check(ok, label) { checks.push({ ok: !!ok, label }); say('          ' + (ok ? 'PASS' : 'FAIL') + ' ' + label); return !!ok; }
async function stateOf(id) {
  return page.evaluate((tid) => { const s = window.__sop.state; const t = s.todos.find((x) => x.id === tid); return t ? { id: t.id, title: t.title, hasRequiredForm: !!t.hasRequiredForm, status: t.status, completedAt: t.completedAt === undefined ? null : t.completedAt, completedVia: t.completedVia || null, dueAt: t.dueAt } : null; }, id);
}
async function badge(seg) { return page.getAttribute('[data-testid="seg-badge"][data-seg="' + seg + '"]', 'data-count'); }
async function domRow(id) { return page.locator('[data-testid="todo-row"][data-id="' + id + '"]').count(); }
async function moveTo(loc, steps = 24) {
  const b = await loc.boundingBox();
  if (!b) throw new Error('目标元素不可见，无法移动鼠标');
  await page.mouse.move(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2), { steps });
  await sleep(180);
  return b;
}
async function clickAt(b) {
  await page.mouse.down(); await sleep(120); await page.mouse.up();
}

let ff = null; let region = null; let exit = 0;
try {
  await page.goto(INDEX + '#/sop/todos?seg=today', { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="todo-row"][data-id="T-3106-07"]', { timeout: 15000 });
  await page.waitForTimeout(1200);
  await page.bringToFront(); await sleep(350);
  const metric = await page.evaluate(() => ({ x: window.screenX, y: window.screenY, outerW: window.outerWidth, outerH: window.outerHeight, innerW: window.innerWidth, innerH: window.innerHeight, availW: screen.availWidth, availH: screen.availHeight, dpr: window.devicePixelRatio }));
  region = { x: Math.max(0, metric.x), y: Math.max(0, metric.y), w: Math.min(metric.outerW, metric.availW - Math.max(0, metric.x)) & ~1, h: Math.min(metric.outerH, metric.availH - Math.max(0, metric.y)) & ~1, metric };
  if (region.w < 800 || region.h < 500) throw new Error('浏览器窗口过小：' + JSON.stringify(region));
  const ffArgs = ['-hide_banner', '-nostats', '-loglevel', 'error', '-f', 'gdigrab', '-framerate', '25', '-draw_mouse', '1', '-offset_x', String(region.x), '-offset_y', String(region.y), '-video_size', region.w + 'x' + region.h, '-i', 'desktop', '-t', '90', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', '-y', VIDEO];
  ff = spawn(process.env.FFMPEG || 'ffmpeg', ffArgs, { stdio: ['pipe', 'pipe', 'pipe'] });
  let ffErr = ''; ff.stderr.on('data', (d) => { ffErr += String(d); });
  ff.on('error', (e) => { ffErr += String(e.message); });
  t0 = Date.now();
  await sleep(1400);
  if (ffErr) throw new Error('ffmpeg 启动失败：' + ffErr.trim());
  say('WB-SOP-TODO AC3 真实操作录屏 — 逐步实证（脚本运行时自动生成，UTF-8 无 BOM）');
  say('生成命令: node scripts/record-ac3.mjs');
  say('录制方式: 有头 Chromium 真实打开原型 index.html（file 协议，无服务端），ffmpeg gdigrab 采集浏览器窗口所在桌面区域');
  say('浏览器窗口: outer=' + metric.outerW + 'x' + metric.outerH + ' at (' + metric.x + ',' + metric.y + '), inner=' + metric.innerW + 'x' + metric.innerH + ', dpr=' + metric.dpr + '；采集区域: ' + region.w + 'x' + region.h + ' at (' + region.x + ',' + region.y + '), 25 fps, draw_mouse=1');
  say('数据基准: 2026-12-11T10:00:00+08:00（原型内固定）');
  say('录屏文件: ' + VIDEO_REL);
  say('');

  /* STEP 1 今日列表 */
  step('今日列表已加载：地址 hash 为 #/sop/todos?seg=today，今日角标 6，可见 T-3106-07 与 T-3106-08 两行');
  const h1 = await page.evaluate(() => location.hash);
  note('location.hash', h1);
  note('today badge', await badge('today'));
  note('rendered rows', await page.locator('[data-testid="todo-row"]').count());
  const s07a = await stateOf('T-3106-07'); const s08a = await stateOf('T-3106-08');
  note('T-3106-07', JSON.stringify(s07a));
  note('T-3106-08', JSON.stringify(s08a));
  check(h1 === '#/sop/todos?seg=today', '今日列表 hash=#/sop/todos?seg=today');
  check((await badge('today')) === '6', '今日角标初始 6');
  check(s07a.hasRequiredForm === true, 'T-3106-07 hasRequiredForm=true（含必填表单）');
  check((await page.locator('[data-testid="todo-row"][data-id="T-3106-07"] .chip-form').count()) === 1, 'T-3106-07 行内可见「需填表」标签');
  check(s08a.hasRequiredForm === false, 'T-3106-08 hasRequiredForm=false（无必填表单）');
  check((await page.locator('[data-testid="todo-row"][data-id="T-3106-08"] .chip-form').count()) === 0, 'T-3106-08 行内无「需填表」标签');

  /* STEP 2 hover + click checkbox of T-3106-07 */
  const row07 = page.locator('[data-testid="todo-row"][data-id="T-3106-07"]');
  await moveTo(row07.locator('.row-title'), 30); await sleep(650);
  step('鼠标悬停在 T-3106-07「续约意向回访：到期前 30 天首次触达」的标题行（标题旁有「需填表」标签），再移到行首自绘勾选框');
  const box07 = await moveTo(row07.locator('.check-box'), 20); await sleep(450);
  await clickAt(box07);
  await page.waitForSelector('[data-testid="exec-page"]', { timeout: 8000 });
  await sleep(500);

  /* STEP 3 after navigate */
  step('点击 T-3106-07 勾选框后：浏览器地址栏 hash 变为 #/sop/todos/T-3106-07/execute，画面出现执行页（横幅「该步骤含必填表单：在列表里勾选不会直接完成，必须在本页填写并提交。」与必填表单），未进入完成态');
  const h3 = await page.evaluate(() => location.hash);
  const s07b = await stateOf('T-3106-07');
  const execVisible = await page.locator('[data-testid="exec-page"]').isVisible();
  const listHidden = await page.locator('#page-list').evaluate((el) => el.hidden);
  const banner = (await page.textContent('[data-testid="exec-banner"]')).trim();
  const todayAfterNav = await page.evaluate(() => window.__sop.core.segmentCounts(window.__sop.state.todos, window.__sop.data.NOW).today);
  note('location.hash', h3);
  note('exec page visible', execVisible);
  note('list hidden', listHidden);
  note('banner', banner);
  note('T-3106-07', JSON.stringify(s07b));
  note('segmentCounts.today (内存状态)', todayAfterNav);
  check(h3 === '#/sop/todos/T-3106-07/execute', '勾选后 location.hash=#/sop/todos/T-3106-07/execute');
  check(execVisible === true && listHidden === true, '执行页可见、列表页隐藏');
  check(banner.includes('该步骤含必填表单') && banner.includes('不会直接完成'), '执行页横幅声明含必填表单，勾选不会直接完成');
  check(s07b.status === 'pending' && s07b.completedAt === null, 'T-3106-07 仍为 status=pending / completedAt=null（未被完成）');
  check(todayAfterNav === 6, '今日计数仍为 6（待办未被完成）');
  await sleep(1400);
  /* 逐步滚动展示执行页表单与必填标记 */
  const formInfo = await page.evaluate(() => { const f = document.querySelector('[data-testid="exec-form"]'); const req = f ? f.querySelectorAll('[required][aria-required="true"]').length : 0; const h = f ? f.getBoundingClientRect().height : 0; return { required: req, height: Math.round(h), labels: f ? [...f.querySelectorAll('.field-label')].slice(0, 4).map((x) => x.textContent.replace(/\s+/g, ' ').trim()) : [] }; });
  note('exec form', JSON.stringify(formInfo));
  await page.mouse.move(Math.round(region.w * 0.42), Math.round(region.metric.innerH * 0.66), { steps: 24 }); await sleep(500);
  await page.mouse.move(Math.round(region.w * 0.62), Math.round(region.metric.innerH * 0.78), { steps: 24 }); await sleep(950);
  check(formInfo.required >= 2, '执行页表单含必填字段（required + aria-required）数量 ' + formInfo.required);

  /* STEP 4 back to list */
  step('点击执行页「← 返回 SOP 待办」回到今日列表（未填写、未提交），复核 T-3106-07 仍在列表且状态待处理、今日角标仍为 6');
  const backEl = page.locator('[data-act="back"]').first();
  const backBox = await moveTo(backEl, 22); await sleep(350);
  await clickAt(backBox);
  await page.waitForSelector('[data-testid="todo-row"][data-id="T-3106-07"]', { timeout: 8000 });
  await sleep(700);
  const h4 = await page.evaluate(() => location.hash);
  const s07c = await stateOf('T-3106-07');
  const row07Attr = await page.getAttribute('[data-testid="todo-row"][data-id="T-3106-07"]', 'data-status');
  const badge4 = await badge('today');
  note('location.hash', h4);
  note('today badge', badge4);
  note('T-3106-07 in DOM', await domRow('T-3106-07'));
  note('T-3106-07 row data-status', row07Attr);
  note('T-3106-07', JSON.stringify(s07c));
  check(h4.indexOf('#/sop/todos?seg=today') === 0, '返回列表 hash=#/sop/todos?seg=today');
  check((await domRow('T-3106-07')) === 1 && row07Attr === 'pending', '返回后 T-3106-07 仍在 DOM，data-status=pending');
  check(s07c.status === 'pending' && s07c.completedAt === null, '返回后 T-3106-07 仍 status=pending / completedAt=null');
  check(badge4 === '6', '返回后今日角标仍为 6（含必填表单未直接完成）');
  const row08 = page.locator('[data-testid="todo-row"][data-id="T-3106-08"]');
  await moveTo(row08.locator('.row-title'), 28); await sleep(600);

  /* STEP 5 hover 08 then click */
  step('鼠标悬停 T-3106-08「活动物料准备：主视觉与桌卡清点」标题行（无「需填表」标签），移到该行行首勾选框并点击');
  const box08 = await moveTo(row08.locator('.check-box'), 18); await sleep(450);
  await clickAt(box08);
  await page.waitForSelector('[data-testid="todo-row"][data-id="T-3106-08"]', { state: 'detached', timeout: 8000 });
  await sleep(300);
  const toastText = (await page.textContent('[data-testid="toast"]').catch(() => '')).trim();
  const badge5 = await badge('today');
  const rows5 = await page.locator('[data-testid="todo-row"]').count();
  const s08b = await stateOf('T-3106-08'); const s07d = await stateOf('T-3106-07');
  const h5 = await page.evaluate(() => location.hash);
  await sleep(350);

  /* STEP 6 show toast & badge */
  step('勾选 T-3106-08 后：该行直接从今日列表消失（渲染行数 6 → 5），顶部今日角标从 6 变为 5，出现 toast「' + toastText + '」，地址保持今日列表；T-3106-08 状态 done、写入 completedAt；T-3106-07 仍在列表未完成');
  note('location.hash', h5);
  note('today badge', badge5);
  note('rendered rows', rows5);
  note('toast', toastText);
  note('T-3106-08', JSON.stringify(s08b));
  note('T-3106-07 still in DOM', await domRow('T-3106-07'));
  note('T-3106-07', JSON.stringify(s07d));
  check(toastText.indexOf('已完成') === 0, 'toast 提示已完成（实测「' + toastText + '」）');
  check((await domRow('T-3106-08')) === 0, 'T-3106-08 行已从列表移除');
  check(rows5 === 5 && badge5 === '5', '今日渲染行数 6→5、角标 6→5，两者一致');
  check(s08b.status === 'done' && !!s08b.completedAt, 'T-3106-08 status=done 且写入 completedAt');
  check(s07d.status === 'pending' && s07d.completedAt === null && (await domRow('T-3106-07')) === 1, '对照：T-3106-07 仍为 pending / completedAt=null 且仍在列表');
  const badgeEl = page.locator('[data-testid="seg-badge"][data-seg="today"]');
  await moveTo(badgeEl, 26); await sleep(800);
  /* 把鼠标略移到该行下方空白，避免遮住角标数字，停留展示 toast 与角标 */
  await page.mouse.move(900, 700, { steps: 16 }); await sleep(1300);
  step('收尾：保持画面在今日列表（今日角标 5、5 行，T-3106-07 可见且待处理）');

  /* 结束录制：向 ffmpeg 发 q 正常收尾写 moov */
  await sleep(400);
  say(''); say('== 关闭浏览器与 ffmpeg（q 正常结束） ==');
  await browser.close();
  await new Promise((resolve) => {
    let done = false; const finish = () => { if (!done) { done = true; resolve(); } };
    ff.on('close', (code) => { exit = code; finish(); });
    try { ff.stdin.write('q\n'); } catch (e) { try { ff.kill(); } catch (e2) {} }
    setTimeout(() => { if (!done) { try { ff.kill(); } catch (e) {} } }, 8000);
  });
  await sleep(600);
  if (exit !== 0) throw new Error('ffmpeg 退出码非 0：' + exit);
  say('ffmpeg 退出码: ' + exit);
  if (pageErrors.length) throw new Error('页面出现脚本错误：' + pageErrors.join('; '));
  if (!fs.existsSync(VIDEO) || fs.statSync(VIDEO).size < 10000) throw new Error('录屏文件不存在或过小');
  const probe = ffprobe(VIDEO);
  say(''); say('== ffprobe 实测（可解码帧数、容器时长、编码、分辨率；由脚本运行时现算） ==');
  for (const k of ['container', 'codec', 'width', 'height', 'pixFmt', 'fps', 'frames', 'duration', 'bytes']) say('  ' + k + ': ' + probe[k]);
  check(!probe.error, 'ffprobe 可读（无错误）');
  check(probe.codec === 'h264' && probe.width >= 800 && probe.height >= 500, '视频为 H.264 真实画面 ' + probe.width + 'x' + probe.height);
  check(probe.duration > 3, '时长 ' + probe.duration + ' 秒 > 3 秒');
  check(probe.frames > 0, '可解码帧数 ' + probe.frames + ' > 0');
  check(probe.bytes === fs.statSync(VIDEO).size, 'ffprobe 容器字节数与文件大小一致：' + probe.bytes);
  const failed = checks.filter((c) => !c.ok);
  say(''); say('== 断言汇总 ==');
  for (const c of checks) say((c.ok ? 'PASS ' : 'FAIL ') + c.label);
  say('共 ' + checks.length + ' 项断言，PASS ' + (checks.length - failed.length) + '，FAIL ' + failed.length);
  say('RESULT: ' + (failed.length ? 'FAIL' : 'PASS'));
  fs.writeFileSync(path.join(checkDir, 'ac3-recording.log'), log.join('\n') + '\n', 'utf8');
  fs.writeFileSync(path.join(checkDir, 'ac3-recording.json'), JSON.stringify({ video: VIDEO_REL, generatedAt: started.toISOString(), capture: { method: 'Chromium headed file:// prototype + ffmpeg gdigrab desktop region', drawMouse: true, fps: 25, region: { width: region.w, height: region.h } }, probe, assertions: { total: checks.length, passed: checks.length - failed.length, failed: failed.length }, checks, events, sourceState: { requiredFormTodo: { id: 'T-3106-07', before: s07a, atExecPage: s07b, afterBackToList: s07c, final: s07d }, directCompleteTodo: { id: 'T-3106-08', before: s08a, final: s08b } }, toast: toastText }, null, 2) + '\n', 'utf8');
  console.log('已写出 ' + VIDEO_REL + '：' + probe.bytes + ' 字节，时长 ' + probe.duration + ' 秒，' + probe.width + 'x' + probe.height + '，' + probe.frames + ' 帧，断言 ' + checks.length + ' 项（FAIL ' + failed.length + '）');
  if (failed.length) process.exitCode = 1;
} catch (err) {
  console.error('录制失败：' + (err && err.stack || err));
  try { await browser.close(); } catch (e) {}
  if (ff && ff.exitCode === null) { try { ff.stdin.write('q\n'); } catch (e) {} }
  process.exitCode = 1;
}
