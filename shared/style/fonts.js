/**
 * Microsoft Word 中文版标准字体配对、字号与行距单一事实源（前后端共用）
 *
 * 合并原前端 public/word-options.js 与后端 src/docx-postprocess.js 中的双份字体/字号/行距规范，
 * 避免中英文字体配对和校验边界漂移。
 */

export const WORD_FONTS = [
  // Word 核心中文字体
  { value: '等线', label: '等线', cnFont: '等线', enFont: 'Calibri', group: 'Word 常用中文字体', keywords: 'dx dengxian office 默认', stack: '"Calibri", "DengXian", "Microsoft YaHei", sans-serif' },
  { value: '等线 Light', label: '等线 Light', cnFont: '等线 Light', enFont: 'Calibri', group: 'Word 常用中文字体', keywords: 'dxl dengxian light 细', stack: '"Calibri Light", "DengXian Light", "DengXian", sans-serif' },
  { value: '宋体', label: '宋体', cnFont: '宋体', enFont: 'Times New Roman', group: 'Word 常用中文字体', keywords: 'st songti simsun 论文 正文', stack: '"Times New Roman", "Songti SC", "SimSun", serif' },
  { value: '新宋体', label: '新宋体', cnFont: '新宋体', enFont: 'Times New Roman', group: 'Word 常用中文字体', keywords: 'xst xinsongti nsimsun', stack: '"Times New Roman", "NSimSun", "SimSun", serif' },
  { value: '黑体', label: '黑体', cnFont: '黑体', enFont: 'Times New Roman', group: 'Word 常用中文字体', keywords: 'ht heiti simhei 标题', stack: '"Times New Roman", "Heiti SC", "SimHei", sans-serif' },
  { value: '微软雅黑', label: '微软雅黑', cnFont: '微软雅黑', enFont: 'Calibri', group: 'Word 常用中文字体', keywords: 'wryh yh yahei microsoft', stack: '"Calibri", "Microsoft YaHei", "PingFang SC", sans-serif' },
  { value: '微软雅黑 Light', label: '微软雅黑 Light', cnFont: '微软雅黑 Light', enFont: 'Calibri', group: 'Word 常用中文字体', keywords: 'wryhl yahei light 细', stack: '"Calibri Light", "Microsoft YaHei Light", "Microsoft YaHei", sans-serif' },
  { value: '仿宋', label: '仿宋', cnFont: '仿宋', enFont: 'Times New Roman', group: 'Word 常用中文字体', keywords: 'fs fangsong 公文', stack: '"Times New Roman", "STFangsong", "FangSong", serif' },
  { value: '仿宋_GB2312', label: '仿宋_GB2312', cnFont: '仿宋_GB2312', enFont: 'Times New Roman', group: 'Word 常用中文字体', keywords: 'fs gb2312 fangsong 公文 国标', stack: '"Times New Roman", "FangSong_GB2312", "STFangsong", "FangSong", serif' },
  { value: '楷体', label: '楷体', cnFont: '楷体', enFont: 'Times New Roman', group: 'Word 常用中文字体', keywords: 'kt kaiti', stack: '"Times New Roman", "STKaiti", "KaiTi", serif' },
  { value: '楷体_GB2312', label: '楷体_GB2312', cnFont: '楷体_GB2312', enFont: 'Times New Roman', group: 'Word 常用中文字体', keywords: 'kt gb2312 kaiti 公文', stack: '"Times New Roman", "KaiTi_GB2312", "STKaiti", "KaiTi", serif' },
  { value: '隶书', label: '隶书', cnFont: '隶书', enFont: 'Times New Roman', group: 'Word 常用中文字体', keywords: 'ls lisu', stack: '"Times New Roman", "LiSu", "STLiti", serif' },
  { value: '幼圆', label: '幼圆', cnFont: '幼圆', enFont: 'Calibri', group: 'Word 常用中文字体', keywords: 'yy youyuan', stack: '"Calibri", "YouYuan", "PingFang SC", sans-serif' },

  // 公文与华文印刷字体
  { value: '方正小标宋简体', label: '方正小标宋简体', cnFont: '方正小标宋简体', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'fzxbs xiaobiaosong 红头 公文 标题', stack: '"Times New Roman", "FZXiaoBiaoSong-B05S", "STZhongsong", "SimSun", serif' },
  { value: '华文宋体', label: '华文宋体', cnFont: '华文宋体', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'hwst stsong', stack: '"Times New Roman", "STSong", "Songti SC", "SimSun", serif' },
  { value: '华文中宋', label: '华文中宋', cnFont: '华文中宋', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'hwzs stzhongsong', stack: '"Times New Roman", "STZhongsong", "Songti SC", "SimSun", serif' },
  { value: '华文仿宋', label: '华文仿宋', cnFont: '华文仿宋', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'hwfs stfangsong', stack: '"Times New Roman", "STFangsong", "FangSong", serif' },
  { value: '华文楷体', label: '华文楷体', cnFont: '华文楷体', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'hwkt stkaiti', stack: '"Times New Roman", "STKaiti", "KaiTi", serif' },
  { value: '华文细黑', label: '华文细黑', cnFont: '华文细黑', enFont: 'Calibri', group: '公文与华文印刷字体', keywords: 'hwxh stxihei', stack: '"Calibri", "STXihei", "Heiti SC", sans-serif' },
  { value: '华文黑体', label: '华文黑体', cnFont: '华文黑体', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'hwht stheiti', stack: '"Times New Roman", "STHeiti", "SimHei", sans-serif' },
  { value: '华文行楷', label: '华文行楷', cnFont: '华文行楷', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'hwxk stxingkai', stack: '"Times New Roman", "STXingkai", "KaiTi", serif' },
  { value: '华文隶书', label: '华文隶书', cnFont: '华文隶书', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'hwls stliti', stack: '"Times New Roman", "STLiti", "LiSu", serif' },
  { value: '华文新魏', label: '华文新魏', cnFont: '华文新魏', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'hwxw stxinwei', stack: '"Times New Roman", "STXinwei", "SimSun", serif' },
  { value: '方正舒体', label: '方正舒体', cnFont: '方正舒体', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'fzst shuti', stack: '"Times New Roman", "FZShuTi", "KaiTi", serif' },
  { value: '方正姚体', label: '方正姚体', cnFont: '方正姚体', enFont: 'Times New Roman', group: '公文与华文印刷字体', keywords: 'fzyt yaoti', stack: '"Times New Roman", "FZYaoti", "SimSun", serif' },

  // Word 常用英文字体
  { value: 'Times New Roman', label: 'Times New Roman', cnFont: '宋体', enFont: 'Times New Roman', group: 'Word 常用英文字体', keywords: 'tnr times 英文 论文', stack: '"Times New Roman", "Songti SC", "SimSun", serif' },
  { value: 'Calibri', label: 'Calibri', cnFont: '微软雅黑', enFont: 'Calibri', group: 'Word 常用英文字体', keywords: 'calibri office 英文', stack: '"Calibri", "Microsoft YaHei", "PingFang SC", sans-serif' },
  { value: 'Aptos', label: 'Aptos', cnFont: '等线', enFont: 'Aptos', group: 'Word 常用英文字体', keywords: 'aptos 365 新默认 英文', stack: '"Aptos", "Calibri", "DengXian", "Microsoft YaHei", sans-serif' },
  { value: 'Arial', label: 'Arial', cnFont: '微软雅黑', enFont: 'Arial', group: 'Word 常用英文字体', keywords: 'arial 英文 无衬线', stack: '"Arial", "Microsoft YaHei", "PingFang SC", sans-serif' },
  { value: 'Cambria', label: 'Cambria', cnFont: '宋体', enFont: 'Cambria', group: 'Word 常用英文字体', keywords: 'cambria math 英文', stack: '"Cambria", "Songti SC", "SimSun", serif' },
  { value: 'Georgia', label: 'Georgia', cnFont: '宋体', enFont: 'Georgia', group: 'Word 常用英文字体', keywords: 'georgia 英文 衬线', stack: '"Georgia", "Songti SC", "SimSun", serif' },
  { value: 'Verdana', label: 'Verdana', cnFont: '微软雅黑', enFont: 'Verdana', group: 'Word 常用英文字体', keywords: 'verdana 英文', stack: '"Verdana", "Microsoft YaHei", sans-serif' },
  { value: 'Consolas', label: 'Consolas', cnFont: '微软雅黑', enFont: 'Consolas', group: 'Word 常用英文字体', keywords: 'consolas 等宽 代码', stack: '"Consolas", "Microsoft YaHei", monospace' },
  { value: 'Courier New', label: 'Courier New', cnFont: '宋体', enFont: 'Courier New', group: 'Word 常用英文字体', keywords: 'courier 等宽 代码', stack: '"Courier New", "SimSun", monospace' },
];

export const FONT_PAIR_MAP = Object.fromEntries(
  WORD_FONTS.map((f) => [f.value, { cnFont: f.cnFont, enFont: f.enFont }])
);

// 严格按 Word 中文版原生顺序：先初号 → 八号（全部 16 档），后常用数字磅值
export const WORD_FONT_SIZES = [
  { value: '42', label: '初号', meta: '42pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'chuhao ch 42' },
  { value: '36', label: '小初', meta: '36pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'xiaochu xc 36' },
  { value: '26', label: '一号', meta: '26pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'yihao yh 26' },
  { value: '24', label: '小一', meta: '24pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'xiaoyi xy 24' },
  { value: '22', label: '二号', meta: '22pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'erhao eh 22' },
  { value: '18', label: '小二', meta: '18pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'xiaoer xe 18' },
  { value: '16', label: '三号', meta: '16pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'sanhao sh 16' },
  { value: '15', label: '小三', meta: '15pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'xiaosan xs 15' },
  { value: '14', label: '四号', meta: '14pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'sihao sh 14 公文' },
  { value: '12', label: '小四', meta: '12pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'xiaosi xs 12 论文 正文' },
  { value: '10.5', label: '五号', meta: '10.5pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'wuhao wh 10.5 默认 正文' },
  { value: '9', label: '小五', meta: '9pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'xiaowu xw 9 表格 注释' },
  { value: '7.5', label: '六号', meta: '7.5pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'liuhao lh 7.5' },
  { value: '6.5', label: '小六', meta: '6.5pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'xiaoliu xl 6.5' },
  { value: '5.5', label: '七号', meta: '5.5pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'qihao qh 5.5' },
  { value: '5', label: '八号', meta: '5pt', group: 'Word 中文字号（初号 → 八号）', keywords: 'bahao bh 5' },

  { value: '8', label: '8', meta: '8pt', group: 'Word 常用磅值', keywords: '8pt 8磅' },
  { value: '10', label: '10', meta: '10pt', group: 'Word 常用磅值', keywords: '10pt 10磅' },
  { value: '11', label: '11', meta: '11pt', group: 'Word 常用磅值', keywords: '11pt 11磅 word英文默认' },
  { value: '13', label: '13', meta: '13pt', group: 'Word 常用磅值', keywords: '13pt 13磅' },
  { value: '20', label: '20', meta: '20pt', group: 'Word 常用磅值', keywords: '20pt 20磅' },
  { value: '28', label: '28', meta: '28pt', group: 'Word 常用磅值', keywords: '28pt 28磅' },
  { value: '48', label: '48', meta: '48pt', group: 'Word 常用磅值', keywords: '48pt 48磅' },
  { value: '72', label: '72', meta: '72pt', group: 'Word 常用磅值', keywords: '72pt 72磅 一英寸' },
];

// 严格按 Word 段落行距规则：倍数（auto）+ 固定值（exact）+ 最小值（atLeast）
export const WORD_LINE_SPACINGS = [
  { value: '1.0', label: '单倍行距', meta: '1.0 倍', group: 'Word 倍数行距', keywords: 'danbei 1 1.0 单倍' },
  { value: '1.15', label: '1.15 倍', meta: 'Word 默认', group: 'Word 倍数行距', keywords: '1.15 默认' },
  { value: '1.25', label: '1.25 倍', meta: '紧凑正文', group: 'Word 倍数行距', keywords: '1.25 紧凑' },
  { value: '1.35', label: '1.35 倍', meta: '日常推荐', group: 'Word 倍数行距', keywords: '1.35 日常' },
  { value: '1.5', label: '1.5 倍行距', meta: '论文常用', group: 'Word 倍数行距', keywords: '1.5 论文' },
  { value: '1.75', label: '1.75 倍', meta: '宽松阅读', group: 'Word 倍数行距', keywords: '1.75' },
  { value: '2.0', label: '2 倍行距', meta: '双倍', group: 'Word 倍数行距', keywords: '2 2.0 双倍 shuangbei' },
  { value: '2.5', label: '2.5 倍', meta: '多倍行距', group: 'Word 倍数行距', keywords: '2.5' },
  { value: '3.0', label: '3 倍', meta: '多倍行距', group: 'Word 倍数行距', keywords: '3 3.0 三倍' },

  { value: 'fixed16', label: '固定值 16 磅', meta: '16pt', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 16 磅' },
  { value: 'fixed18', label: '固定值 18 磅', meta: '18pt', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 18 磅' },
  { value: 'fixed20', label: '固定值 20 磅', meta: '论文高频', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 20 磅 论文' },
  { value: 'fixed22', label: '固定值 22 磅', meta: '论文高频', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 22 磅 论文' },
  { value: 'fixed24', label: '固定值 24 磅', meta: '24pt', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 24 磅' },
  { value: 'fixed25', label: '固定值 25 磅', meta: '25pt', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 25 磅' },
  { value: 'fixed26', label: '固定值 26 磅', meta: '26pt', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 26 磅' },
  { value: 'fixed28', label: '固定值 28 磅', meta: '公文国标', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 28 磅 公文 国标' },
  { value: 'fixed30', label: '固定值 30 磅', meta: '30pt', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 30 磅' },
  { value: 'fixed32', label: '固定值 32 磅', meta: '32pt', group: 'Word 固定值（论文 / 公文）', keywords: 'guding fixed 32 磅' },

  { value: 'atleast20', label: '最小值 20 磅', meta: '不切公式', group: 'Word 最小值（兼容高公式）', keywords: 'zuixiao atleast 20 磅 公式' },
  { value: 'atleast22', label: '最小值 22 磅', meta: '不切公式', group: 'Word 最小值（兼容高公式）', keywords: 'zuixiao atleast 22 磅 公式' },
  { value: 'atleast24', label: '最小值 24 磅', meta: '不切公式', group: 'Word 最小值（兼容高公式）', keywords: 'zuixiao atleast 24 磅 公式' },
  { value: 'atleast28', label: '最小值 28 磅', meta: '公文含公式', group: 'Word 最小值（兼容高公式）', keywords: 'zuixiao atleast 28 磅 公式 公文' },
];

const FONT_BY_VALUE = new Map(WORD_FONTS.map((f) => [f.value, f]));
const SIZE_BY_VALUE = new Map(WORD_FONT_SIZES.map((s) => [s.value, s]));
const SPACING_BY_VALUE = new Map(WORD_LINE_SPACINGS.map((l) => [l.value, l]));

/**
 * 校验并净化自定义字体名（防 XML 注入，允许中英文、数字、空格、下划线与连字符）
 */
export function sanitizeFontName(name) {
  if (typeof name !== 'string') return '';
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 40) return '';
  if (!/^[\u4e00-\u9fa5A-Za-z0-9 _-]+$/.test(trimmed)) return '';
  return trimmed;
}

export function sanitizeHeaderText(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\u0000-\u001F]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 60);
}

/**
 * 解析 Word 标准字号（支持 5~72pt 任意 0.5pt 精度，覆盖初号~八号全部中文字号与数字磅值）
 */
export function parseWordFontSize(rawVal, fallback) {
  const num = Number(rawVal);
  if (!Number.isFinite(num) || num < 5 || num > 72) return fallback;
  return Math.round(num * 2) / 2;
}

/**
 * 校验并标准化 Word 行距标识（倍数 auto / 固定值 fixed / 最小值 atleast）
 */
export function normalizeWordLineSpacing(rawVal, fallback) {
  const str = String(rawVal ?? '').trim();
  if (!str) return fallback;

  const fixedMatch = /^fixed(\d+(?:\.\d+)?)$/i.exec(str);
  if (fixedMatch) {
    const pt = Math.round(Number(fixedMatch[1]) * 2) / 2;
    if (Number.isFinite(pt) && pt >= 12 && pt <= 60) return `fixed${pt}`;
    return fallback;
  }

  const atLeastMatch = /^atleast(\d+(?:\.\d+)?)$/i.exec(str);
  if (atLeastMatch) {
    const pt = Math.round(Number(atLeastMatch[1]) * 2) / 2;
    if (Number.isFinite(pt) && pt >= 12 && pt <= 60) return `atleast${pt}`;
    return fallback;
  }

  const mult = Number(str);
  if (Number.isFinite(mult) && mult >= 0.8 && mult <= 4.0) {
    const rounded = Math.round(mult * 100) / 100;
    return rounded === Math.floor(rounded) ? rounded.toFixed(1) : String(rounded);
  }

  return fallback;
}

export function getFontCssStack(fontFamily) {
  const found = FONT_BY_VALUE.get(fontFamily);
  if (found) return found.stack;
  const safe = String(fontFamily || '微软雅黑').replace(/["'\\]/g, '');
  return `"${safe}", "Times New Roman", "Microsoft YaHei", sans-serif`;
}

export function getFontSizeDisplay(val) {
  const str = String(val);
  const found = SIZE_BY_VALUE.get(str);
  if (!found) return `${str}pt`;
  return /^\d/.test(found.label) ? `${found.label}pt` : `${found.label} (${found.meta})`;
}

export function getLineSpacingDisplay(val) {
  const str = String(val);
  const found = SPACING_BY_VALUE.get(str);
  if (found) return found.label;
  const fixedMatch = /^fixed(\d+(?:\.\d+)?)$/i.exec(str);
  if (fixedMatch) return `固定值 ${fixedMatch[1]} 磅`;
  const atLeastMatch = /^atleast(\d+(?:\.\d+)?)$/i.exec(str);
  if (atLeastMatch) return `最小值 ${atLeastMatch[1]} 磅`;
  return `${str} 倍`;
}

export function getLineSpacingCssValue(val) {
  const str = String(val || '1.35');
  const fixedMatch = /^fixed(\d+(?:\.\d+)?)$/i.exec(str);
  if (fixedMatch) return `${fixedMatch[1]}pt`;
  const atLeastMatch = /^atleast(\d+(?:\.\d+)?)$/i.exec(str);
  if (atLeastMatch) return `${atLeastMatch[1]}pt`;
  const mult = Number(str);
  if (Number.isFinite(mult) && mult >= 0.8 && mult <= 4.0) {
    // 贴近 Word 单倍行距在中文/西文混排下的视觉行高比例
    return String(Number((mult * 1.28).toFixed(2)));
  }
  return '1.73';
}

export function parseCustomFontInput(query) {
  const trimmed = String(query || '').trim();
  if (!trimmed || trimmed.length > 40) return null;
  if (!/^[\u4e00-\u9fa5A-Za-z0-9 _-]+$/.test(trimmed)) return null;
  if (FONT_BY_VALUE.has(trimmed)) return null;
  return {
    value: trimmed,
    label: trimmed,
    meta: '自定义字体',
    stack: getFontCssStack(trimmed),
  };
}

export function parseCustomSizeInput(query) {
  const cleaned = String(query || '').trim().replace(/(pt|磅)$/i, '').trim();
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Math.round(Number(cleaned) * 2) / 2;
  if (!Number.isFinite(num) || num < 5 || num > 72) return null;
  const val = String(num);
  if (SIZE_BY_VALUE.has(val)) return null;
  return { value: val, label: `${val}pt`, meta: 'Word 任意半磅值' };
}

export function parseCustomSpacingInput(query) {
  const q = String(query || '').trim();
  if (!q) return null;

  const atLeast = /^(?:最小值?|atleast|>=)\s*(\d+(?:\.\d+)?)\s*(?:pt|磅)?$/i.exec(q);
  if (atLeast) {
    const pt = Math.round(Number(atLeast[1]) * 2) / 2;
    if (pt >= 12 && pt <= 60) {
      const value = `atleast${pt}`;
      if (SPACING_BY_VALUE.has(value)) return null;
      return { value, label: `最小值 ${pt} 磅`, meta: '自定义最小值' };
    }
  }

  const fixed =
    /^(?:固定值?|fixed)?\s*(\d+(?:\.\d+)?)\s*(?:pt|磅)$/i.exec(q) ||
    /^固定值?\s*(\d+(?:\.\d+)?)$/i.exec(q);
  if (fixed) {
    const pt = Math.round(Number(fixed[1]) * 2) / 2;
    if (pt >= 12 && pt <= 60) {
      const value = `fixed${pt}`;
      if (SPACING_BY_VALUE.has(value)) return null;
      return { value, label: `固定值 ${pt} 磅`, meta: '自定义固定值' };
    }
  }

  const multMatch = /^(\d+(?:\.\d+)?)\s*(?:倍|x)?$/i.exec(q);
  if (multMatch) {
    const mult = Math.round(Number(multMatch[1]) * 100) / 100;
    if (mult >= 0.8 && mult <= 4.0) {
      const value = mult === Math.floor(mult) ? mult.toFixed(1) : String(mult);
      if (SPACING_BY_VALUE.has(value)) return null;
      return { value, label: `${value} 倍`, meta: '自定义倍数' };
    }
  }

  return null;
}
