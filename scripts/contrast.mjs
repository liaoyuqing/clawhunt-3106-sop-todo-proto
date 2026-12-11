/**
 * contrast.mjs — 配色与 WCAG 2.1 对比度计算（对比度自检脚本与截图脚本共用）。
 * 这里的每一组色值都对应 assets/app.css 里真实使用的 CSS 变量/字面量，改色时两处一起改。
 */
export const THEMES = [
  { name: '正文 --text on 卡片白', fg: '#1A1D21', bg: '#FFFFFF', min: 4.5, usage: '待办标题、企业名、指派人' },
  { name: '次要文字 --text-2 on 卡片白', fg: '#414A57', bg: '#FFFFFF', min: 4.5, usage: '截止时间、步骤序号、剩余时间' },
  { name: '弱化文字 --text-3 on 页面底', fg: '#5C6573', bg: '#F2F4F7', min: 4.5, usage: '面包屑、表头、页脚说明' },
  { name: '弱化文字 --text-3 on 卡片白', fg: '#5C6573', bg: '#FFFFFF', min: 4.5, usage: '字段提示、选填标记' },
  { name: '高优先级 --danger on --danger-weak', fg: '#B42318', bg: '#FDECEA', min: 4.5, usage: '优先级高色标' },
  { name: '中优先级 --warn on --warn-weak', fg: '#8A4B08', bg: '#FCF0E3', min: 4.5, usage: '优先级中色标 / 需填表' },
  { name: '低优先级 --ok on --ok-weak', fg: '#146C43', bg: '#E6F4EC', min: 4.5, usage: '优先级低色标' },
  { name: '逾期时长 --danger on 卡片白', fg: '#B42318', bg: '#FFFFFF', min: 4.5, usage: '已逾期 x 天 y 小时' },
  { name: '主按钮 #FFFFFF on --primary', fg: '#FFFFFF', bg: '#0B57D0', min: 4.5, usage: '确认转交 / 提交延期申请' },
  { name: '禁用按钮 --text-3 on #E3E7EE', fg: '#5C6573', bg: '#E3E7EE', min: 4.5, usage: '原因为空时的禁用提交按钮' },
  { name: '延期待批 --primary-dark on --primary-weak', fg: '#0842A0', bg: '#E8F0FE', min: 4.5, usage: '延期待批徽标' },
  { name: '分段选中 #FFFFFF on --primary', fg: '#FFFFFF', bg: '#0B57D0', min: 4.5, usage: '选中的分段 Tab 与角标' }
];


export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function ratio(fg, bg) {
  const a = luminance(fg), b = luminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}
