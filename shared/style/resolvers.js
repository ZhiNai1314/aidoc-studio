/**
 * 前后端共用排版数值解析与单位换算器（cm/pt/lines -> OOXML twips & 预览 CSS）
 */

import {
  SHARED_COLOR_THEMES,
  SHARED_PAGE_MARGINS,
  SHARED_PARAGRAPH_SPACINGS,
  SHARED_HEADING_SCALES,
  SHARED_HEADING_SIZE_PRESETS,
} from './tokens.js';

/**
 * 校验并解析文档配色（支持内置配色 ID 与自定义 6 位十六进制色值 #RRGGBB，杜绝 XML/CSS 注入）
 */
export function resolveColorTheme(rawTheme, fallbackId = 'classic-black') {
  const fallback = SHARED_COLOR_THEMES[fallbackId] || SHARED_COLOR_THEMES['classic-black'];
  if (typeof rawTheme !== 'string') return fallback;
  const trimmed = rawTheme.trim();
  if (!trimmed) return fallback;

  if (Object.prototype.hasOwnProperty.call(SHARED_COLOR_THEMES, trimmed)) {
    return SHARED_COLOR_THEMES[trimmed];
  }

  const hexMatch = /^#?([0-9A-Fa-f]{6})$/.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1].toUpperCase();
    return {
      id: `#${hex}`,
      label: `#${hex}`,
      meta: '自定义标题色',
      swatch: `#${hex}`,
      bodyColor: '1F2937',
      headingColors: [hex, hex, '334155', '334155', '475569', '475569'],
      codeColor: hex,
      codeBg: 'F5F5F7',
      quoteBorder: hex,
    };
  }

  return fallback;
}

function clampMarginCm(raw, fallback = 2.54) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(6, Math.max(0.5, Math.round(num * 100) / 100));
}

function cmToTwips(cm) {
  return Math.round((cm / 2.54) * 1440);
}

function formatCmNum(val) {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

/**
 * 统一解析页边距（4 档 Word 预设 + 自定义上下左右厘米 cm），同步输出 OOXML twips 与预览留白。
 */
export function resolvePageMargins(rawId, rawCustom = null, fallbackId = 'normal') {
  const fallback = SHARED_PAGE_MARGINS[fallbackId] || SHARED_PAGE_MARGINS.normal;

  if (rawId === 'custom' && rawCustom && typeof rawCustom === 'object') {
    const top = clampMarginCm(rawCustom.top, 2.54);
    const bottom = clampMarginCm(rawCustom.bottom, 2.54);
    const left = clampMarginCm(rawCustom.left, 3.18);
    const right = clampMarginCm(rawCustom.right, 3.18);
    const tStr = formatCmNum(top);
    const bStr = formatCmNum(bottom);
    const lStr = formatCmNum(left);
    const rStr = formatCmNum(right);
    let shortLabel = `自定义 (${tStr}/${bStr}/${lStr}/${rStr}cm)`;
    if (top === bottom && left === right && top === left) {
      shortLabel = `自定义 (四周 ${tStr}cm)`;
    } else if (top === bottom && left === right) {
      shortLabel = `自定义 (${tStr}/${lStr}cm)`;
    }
    const px = (cm) => Math.min(96, Math.max(14, Math.round(cm * 17)));
    return {
      id: 'custom',
      label: '自定义',
      shortLabel,
      cm: { top, bottom, left, right },
      twips: {
        top: cmToTwips(top),
        right: cmToTwips(right),
        bottom: cmToTwips(bottom),
        left: cmToTwips(left),
      },
      previewPadding: `${px(top)}px ${px(right)}px ${px(bottom) + 8}px ${px(left)}px`,
    };
  }

  if (typeof rawId === 'string' && Object.prototype.hasOwnProperty.call(SHARED_PAGE_MARGINS, rawId)) {
    return SHARED_PAGE_MARGINS[rawId];
  }

  return fallback;
}

function clampSpacingValue(raw, unit, fallback = 0) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return fallback;
  if (unit === 'lines') {
    return Math.min(6, Math.round(num * 10) / 10);
  }
  return Math.min(72, Math.round(num * 2) / 2);
}

function formatSpacingNum(val) {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

/**
 * 统一解析段落间距（6 档 Word 预设 + 自定义段前/段后，支持磅 pt 与行 lines）
 * 同时输出 Word OOXML 换算值与浏览器 A4 预览 CSS 值，保证前后端严格同步。
 */
export function resolveParagraphSpacing(rawId, rawCustom = null, fallbackId = 'standard', fontSize = 12) {
  const fallback = SHARED_PARAGRAPH_SPACINGS[fallbackId] || SHARED_PARAGRAPH_SPACINGS.standard;
  const ptPerLine = Math.max(8, Number(fontSize) || 12) * 1.3;

  const toResolved = ({ id, label, shortLabel, before, after, unit }) => {
    const isLines = unit === 'lines';
    const beforePt = isLines ? Number((before * ptPerLine).toFixed(2)) : before;
    const afterPt = isLines ? Number((after * ptPerLine).toFixed(2)) : after;
    const beforeTwips = Math.round(beforePt * 20);
    const afterTwips = Math.round(afterPt * 20);
    const beforeLines = isLines ? Math.round(before * 100) : null;
    const afterLines = isLines ? Math.round(after * 100) : null;
    return {
      id,
      label,
      shortLabel,
      before,
      after,
      unit: isLines ? 'lines' : 'pt',
      beforeTwips,
      afterTwips,
      beforeLines,
      afterLines,
      previewBefore: `${beforePt}pt`,
      previewAfter: `${afterPt}pt`,
    };
  };

  if (rawId === 'custom' && rawCustom && typeof rawCustom === 'object') {
    const unit = rawCustom.unit === 'lines' ? 'lines' : 'pt';
    const before = clampSpacingValue(rawCustom.before, unit, 0);
    const after = clampSpacingValue(rawCustom.after, unit, unit === 'lines' ? 0.5 : 6);
    const unitLabel = unit === 'lines' ? '行' : '磅';
    const bStr = formatSpacingNum(before);
    const aStr = formatSpacingNum(after);
    return toResolved({
      id: 'custom',
      label: '自定义',
      shortLabel: `自定义 (${bStr}/${aStr}${unitLabel})`,
      before,
      after,
      unit,
    });
  }

  if (typeof rawId === 'string' && Object.prototype.hasOwnProperty.call(SHARED_PARAGRAPH_SPACINGS, rawId)) {
    return toResolved(SHARED_PARAGRAPH_SPACINGS[rawId]);
  }

  return toResolved(fallback);
}

const WORD_SIZE_NAME_MAP = new Map([
  [42, '初号'],
  [36, '小初'],
  [26, '一号'],
  [24, '小一'],
  [22, '二号'],
  [18, '小二'],
  [16, '三号'],
  [15, '小三'],
  [14, '四号'],
  [12, '小四'],
  [10.5, '五号'],
  [9, '小五'],
  [7.5, '六号'],
  [6.5, '小六'],
  [5.5, '七号'],
  [5, '八号'],
]);

/**
 * 将字号磅值格式化为简短 Word 中文号数（如 16 -> "三号"，非标准磅值如 13.5 -> "13.5pt"）
 */
export function formatWordSizeShort(pt) {
  const num = Math.round(Number(pt) * 2) / 2;
  if (!Number.isFinite(num)) return '12pt';
  return WORD_SIZE_NAME_MAP.get(num) || `${num}pt`;
}

function clampHeadingPt(raw, fallback) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 5 || num > 72) return fallback;
  return Math.round(num * 2) / 2;
}

/**
 * 统一解析 H1~H6 具体磅值（前后端单一事实源）
 */
export function resolveHeadingSizes({
  fontSize = 10.5,
  headingSizeMode = 'auto',
  headingSizesCustom = null,
  headingScale = 'standard',
} = {}) {
  const bodyPt = clampHeadingPt(fontSize, 10.5);
  const scaleDef = SHARED_HEADING_SCALES[headingScale] || SHARED_HEADING_SCALES.standard;
  const [o1, o2, o3, o4, o5, o6] = scaleDef.offsets;

  const autoSizes =
    bodyPt < 9
      ? [
          Number((bodyPt * (1.35 + o1 * 0.03)).toFixed(1)),
          Number((bodyPt * (1.2 + o2 * 0.03)).toFixed(1)),
          Number((bodyPt * (1.1 + o3 * 0.03)).toFixed(1)),
          Number((bodyPt * 1.05).toFixed(1)),
          bodyPt,
          bodyPt,
        ]
      : [
          Math.max(bodyPt + o1, 14),
          Math.max(bodyPt + o2, 12.5),
          Math.max(bodyPt + o3, 11.5),
          Math.max(bodyPt + o4, 11),
          bodyPt + o5,
          bodyPt + o6,
        ];

  const expandFromTop3 = (h1, h2, h3) => {
    const h4 = Math.max(bodyPt, Math.min(h3, Math.round((bodyPt + (h3 - bodyPt) * 0.5) * 2) / 2));
    return [h1, h2, h3, h4, bodyPt, bodyPt];
  };

  let mode = typeof headingSizeMode === 'string' ? headingSizeMode : 'auto';
  let sizes = autoSizes;

  if (mode === 'custom' && headingSizesCustom && typeof headingSizesCustom === 'object') {
    const h1 = clampHeadingPt(headingSizesCustom.h1, autoSizes[0]);
    const h2 = clampHeadingPt(headingSizesCustom.h2, autoSizes[1]);
    const h3 = clampHeadingPt(headingSizesCustom.h3, autoSizes[2]);
    sizes = expandFromTop3(h1, h2, h3);
  } else if (
    Object.prototype.hasOwnProperty.call(SHARED_HEADING_SIZE_PRESETS, mode) &&
    SHARED_HEADING_SIZE_PRESETS[mode].sizes
  ) {
    const [h1, h2, h3] = SHARED_HEADING_SIZE_PRESETS[mode].sizes;
    sizes = expandFromTop3(h1, h2, h3);
  } else {
    mode = 'auto';
    sizes = autoSizes;
  }

  const presetInfo = SHARED_HEADING_SIZE_PRESETS[mode];
  const shortSummary = `${formatWordSizeShort(sizes[0])}/${formatWordSizeShort(sizes[1])}/${formatWordSizeShort(sizes[2])}`;
  const label =
    mode === 'custom'
      ? `自定义 (${shortSummary})`
      : presetInfo
        ? `${presetInfo.label}`
        : '随正文自动';

  return {
    mode,
    label,
    shortSummary,
    sizes,
    top3: { h1: sizes[0], h2: sizes[1], h3: sizes[2] },
  };
}
