/**
 * 前端可搜索下拉选项列表适配器与自定义输入解析器（消费共享层单一事实源）
 */

import {
  SHARED_COLOR_THEME_LIST,
  SHARED_EN_FONTS,
  SHARED_HEADING_SIZE_PRESETS,
  SHARED_HEADING_SIZE_PRESET_LIST,
  SHARED_HEADING_NUMBERINGS,
  SHARED_HEADING_NUMBERING_LIST,
  SHARED_CODE_THEMES,
  SHARED_CODE_THEME_LIST,
  SHARED_PAPER_SIZES,
  SHARED_PAPER_SIZE_LIST,
  SHARED_PAGE_MARGIN_LIST,
  SHARED_PARAGRAPH_SPACING_LIST,
} from '/shared/style/tokens.js';
import {
  resolveColorTheme,
  resolvePageMargins,
  resolveParagraphSpacing,
} from '/shared/style/resolvers.js';
import {
  WORD_FONTS,
  WORD_FONT_SIZES,
  WORD_LINE_SPACINGS,
  parseCustomFontInput,
  parseCustomSizeInput,
  parseCustomSpacingInput,
} from '/shared/style/fonts.js';
import { getCurrentHeadingSizesResolved } from './state.js';

const EN_FONT_ITEMS = SHARED_EN_FONTS.map((f) => ({
  value: f.id,
  label: f.label,
  meta: f.meta,
  group: 'Word 常用英文字体（数字与英文同步生效）',
  keywords: f.keywords,
}));

const HEADING_FONT_ITEMS = [
  {
    value: 'auto',
    label: '跟随正文',
    meta: '与正文保持一致',
    group: '快捷选项',
    keywords: 'auto gensui moren 跟随 正文 默认',
  },
  ...WORD_FONTS,
];

const HEADING_SIZE_MODE_ITEMS = SHARED_HEADING_SIZE_PRESET_LIST.map((p) => ({
  value: p.id,
  label: p.label,
  meta: p.meta,
  group: 'Word 标题字号规范（可点击下方单独微调）',
  keywords: p.keywords,
}));

const HEADING_NUMBERING_ITEMS = SHARED_HEADING_NUMBERING_LIST.map((n) => ({
  value: n.id,
  label: n.label,
  meta: n.meta,
  group: '多级章节自动编号（自动跳过代码块）',
  keywords: n.keywords,
}));

const TABLE_FONT_SIZE_ITEMS = [
  { value: '12', label: '小四', meta: '12pt（与论文正文同大）', group: 'Word 常用表格字号', keywords: 'xiaosi 12 小四' },
  { value: '10.5', label: '五号', meta: '10.5pt（论文/公文标准）', group: 'Word 常用表格字号', keywords: 'wuhao 10.5 五号 论文 标准' },
  { value: '10', label: '10pt', meta: '10pt（日常紧凑推荐）', group: 'Word 常用表格字号', keywords: '10 10pt 日常' },
  { value: '9', label: '小五', meta: '9pt（大表/数据表首选）', group: 'Word 常用表格字号', keywords: 'xiaowu 9 小五 数据' },
  { value: '7.5', label: '六号', meta: '7.5pt（超宽多列表格）', group: 'Word 常用表格字号', keywords: 'liuhao 7.5 六号 超宽' },
  { value: '6.5', label: '小六', meta: '6.5pt（极密附表）', group: 'Word 常用表格字号', keywords: 'xiaoliu 6.5 小六' },
];

const PAPER_SIZE_ITEMS = SHARED_PAPER_SIZE_LIST.map((p) => ({
  value: p.id,
  label: p.label,
  meta: p.meta,
  group: 'Word 常用纸张规格',
  keywords: p.keywords,
}));

const COLOR_THEME_ITEMS = SHARED_COLOR_THEME_LIST.map((t) => ({
  value: t.id,
  label: t.label,
  meta: t.meta,
  group: '12 套精选 Word 文档配色（预览与导出同步）',
  keywords: t.keywords,
  swatch: t.swatch,
}));

const CODE_THEME_ITEMS = SHARED_CODE_THEME_LIST.map((c) => ({
  value: c.id,
  label: c.label,
  meta: c.meta,
  group: '6 套 Word 代码块底框风格',
  keywords: c.keywords,
  swatch: c.swatch,
}));

const PAGE_MARGIN_ITEMS = [
  ...SHARED_PAGE_MARGIN_LIST.map((m) => ({
    value: m.id,
    label: m.label,
    meta: m.meta,
    group: 'Word 常用页边距（预览与导出完全同步）',
    keywords: m.keywords,
  })),
  {
    value: 'custom',
    label: '自定义上下左右…',
    meta: '按厘米 (cm) 精确设置',
    group: '精确微调',
    keywords: 'custom zidingyi 自定义 页边距 上下左右 厘米 cm',
  },
];

const PARA_SPACING_ITEMS = [
  ...SHARED_PARAGRAPH_SPACING_LIST.map((p) => ({
    value: p.id,
    label: p.label,
    meta: p.meta,
    group: 'Word 常用段距（预览与导出完全同步）',
    keywords: p.keywords,
  })),
  {
    value: 'custom',
    label: '自定义段前 / 段后…',
    meta: '按磅或行精确设置',
    group: '精确微调',
    keywords: 'custom zidingyi 自定义 段前 段后 磅 行 精确',
  },
];

function parseCustomPageMarginInput(query) {
  const nums = String(query || '').match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  const vals = nums.map(Number);
  if (vals.some((n) => !Number.isFinite(n) || n < 0.5 || n > 6)) return null;
  let top;
  let bottom;
  let left;
  let right;
  if (vals.length === 1) {
    top = bottom = left = right = vals[0];
  } else if (vals.length === 2) {
    top = bottom = vals[0];
    left = right = vals[1];
  } else if (vals.length >= 4) {
    [top, bottom, left, right] = vals;
  } else {
    [top, left, bottom] = vals;
    right = left;
  }
  const resolved = resolvePageMargins('custom', { top, bottom, left, right });
  const c = resolved.cm;
  return {
    value: `custom:${c.top}:${c.bottom}:${c.left}:${c.right}`,
    label: `自定义：上${c.top} 下${c.bottom} 左${c.left} 右${c.right} cm`,
    meta: '按回车立即应用',
  };
}

function parseCustomParaSpacingInput(query) {
  const raw = String(query || '').trim();
  if (!raw) return null;
  const isLines = /行|lines?/i.test(raw);
  const nums = raw.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  const unit = isLines ? 'lines' : 'pt';
  const maxVal = isLines ? 6 : 72;
  const before = nums.length >= 2 ? Number(nums[0]) : 0;
  const after = nums.length >= 2 ? Number(nums[1]) : Number(nums[0]);
  if (!Number.isFinite(before) || !Number.isFinite(after) || before < 0 || after < 0) return null;
  if (before > maxVal || after > maxVal) return null;
  const resolved = resolveParagraphSpacing('custom', { before, after, unit });
  const unitText = unit === 'lines' ? '行' : '磅';
  return {
    value: `custom:${resolved.unit}:${resolved.before}:${resolved.after}`,
    label: `自定义：段前 ${resolved.before} / 段后 ${resolved.after} ${unitText}`,
    meta: '按回车立即应用',
  };
}

function parseCustomColorInput(query) {
  const m = /^#?([0-9A-Fa-f]{6})$/.exec(String(query || '').trim());
  if (!m) return null;
  const hex = `#${m[1].toUpperCase()}`;
  return {
    value: hex,
    label: hex,
    meta: '自定义标题色',
    swatch: hex,
  };
}

function parseCustomEnFontInput(query) {
  const trimmed = String(query || '').trim();
  if (!trimmed || trimmed.length > 40) return null;
  if (/[\u4e00-\u9fa5]/.test(trimmed)) return null;
  if (!/^[A-Za-z0-9 _-]+$/.test(trimmed)) return null;
  return parseCustomFontInput(trimmed);
}

/**
 * 按当前 state 与 DOM 引用构建全部 ComboBox 配置表
 */
export function buildComboConfigs(state, els) {
  return {
    fontFamily: {
      trigger: () => els.comboFontFamily,
      placeholder: '搜字体或拼音（仿宋 / st / Times）',
      items: WORD_FONTS,
      getValue: () => state.fontFamily,
      setValue: (v) => {
        state.fontFamily = v;
      },
      parseCustom: parseCustomFontInput,
      previewFont: true,
    },
    headingFont: {
      trigger: () => els.comboHeadingFont,
      placeholder: '搜标题字体（跟随 / 黑体 / 方正小标宋）',
      items: HEADING_FONT_ITEMS,
      getValue: () => state.headingFont,
      setValue: (v) => {
        state.headingFont = v;
      },
      parseCustom: parseCustomFontInput,
      previewFont: true,
    },
    headingSizeMode: {
      trigger: () => els.comboHeadingSizeMode,
      placeholder: '搜标题字号方案（论文 / 公文 / 汇报 / 自动）',
      items: HEADING_SIZE_MODE_ITEMS,
      getValue: () => state.headingSizeMode,
      setValue: (v) => {
        if (Object.prototype.hasOwnProperty.call(SHARED_HEADING_SIZE_PRESETS, v)) {
          state.headingSizeMode = v;
          const resolved = getCurrentHeadingSizesResolved(state);
          state.headingSizesCustom = { ...resolved.top3 };
        }
      },
      parseCustom: () => null,
      previewFont: false,
    },
    headingH1Size: {
      trigger: () => els.comboH1Size,
      placeholder: '搜一级标题字号（二号 / 三号 / 18）',
      items: WORD_FONT_SIZES,
      getValue: () => String(getCurrentHeadingSizesResolved(state).top3.h1),
      setValue: (v) => {
        const num = Number(v);
        if (!Number.isFinite(num)) return;
        const cur = getCurrentHeadingSizesResolved(state).top3;
        state.headingSizesCustom = { ...cur, h1: num };
        state.headingSizeMode = 'custom';
      },
      parseCustom: parseCustomSizeInput,
      previewFont: false,
    },
    headingH2Size: {
      trigger: () => els.comboH2Size,
      placeholder: '搜二级标题字号（三号 / 四号 / 14）',
      items: WORD_FONT_SIZES,
      getValue: () => String(getCurrentHeadingSizesResolved(state).top3.h2),
      setValue: (v) => {
        const num = Number(v);
        if (!Number.isFinite(num)) return;
        const cur = getCurrentHeadingSizesResolved(state).top3;
        state.headingSizesCustom = { ...cur, h2: num };
        state.headingSizeMode = 'custom';
      },
      parseCustom: parseCustomSizeInput,
      previewFont: false,
    },
    headingH3Size: {
      trigger: () => els.comboH3Size,
      placeholder: '搜三级标题字号（四号 / 小四 / 五号）',
      items: WORD_FONT_SIZES,
      getValue: () => String(getCurrentHeadingSizesResolved(state).top3.h3),
      setValue: (v) => {
        const num = Number(v);
        if (!Number.isFinite(num)) return;
        const cur = getCurrentHeadingSizesResolved(state).top3;
        state.headingSizesCustom = { ...cur, h3: num };
        state.headingSizeMode = 'custom';
      },
      parseCustom: parseCustomSizeInput,
      previewFont: false,
    },
    headingNumbering: {
      trigger: () => els.comboHeadingNumbering,
      placeholder: '搜编号样式（数字 1.1 / 中文 一、 / 保持原文）',
      items: HEADING_NUMBERING_ITEMS,
      getValue: () => state.headingNumbering,
      setValue: (v) => {
        if (Object.prototype.hasOwnProperty.call(SHARED_HEADING_NUMBERINGS, v)) {
          state.headingNumbering = v;
        }
      },
      parseCustom: () => null,
      previewFont: false,
    },
    tableFontSize: {
      trigger: () => els.comboTableFontSize,
      placeholder: '搜表格字号或输磅值（五号 / 小五 / 9.5）',
      items: TABLE_FONT_SIZE_ITEMS,
      getValue: () => state.tableFontSize,
      setValue: (v) => {
        const num = Number(v);
        if (Number.isFinite(num) && num >= 5 && num <= 36) {
          state.tableFontSize = String(Math.round(num * 2) / 2);
        }
      },
      parseCustom: parseCustomSizeInput,
      previewFont: false,
    },
    enFontOverride: {
      trigger: () => els.comboEnFont,
      placeholder: '搜英文字体（Times / Arial / Calibri）',
      items: EN_FONT_ITEMS,
      getValue: () => state.enFontOverride,
      setValue: (v) => {
        state.enFontOverride = v;
      },
      parseCustom: parseCustomEnFontInput,
      previewFont: false,
    },
    paperSize: {
      trigger: () => els.comboPaperSize,
      placeholder: '搜纸张规格（A4 / B5 / A5 / Letter）',
      items: PAPER_SIZE_ITEMS,
      getValue: () => state.paperSize,
      setValue: (v) => {
        if (Object.prototype.hasOwnProperty.call(SHARED_PAPER_SIZES, v)) {
          state.paperSize = v;
        }
      },
      parseCustom: () => null,
      previewFont: false,
    },
    fontSize: {
      trigger: () => els.comboFontSize,
      placeholder: '搜字号或输磅值（小四 / 13.5）',
      items: WORD_FONT_SIZES,
      getValue: () => state.fontSize,
      setValue: (v) => {
        state.fontSize = v;
      },
      parseCustom: parseCustomSizeInput,
      previewFont: false,
    },
    lineSpacing: {
      trigger: () => els.comboLineSpacing,
      placeholder: '搜行距或输数值（20磅 / 1.6）',
      items: WORD_LINE_SPACINGS,
      getValue: () => state.lineSpacing,
      setValue: (v) => {
        state.lineSpacing = v;
      },
      parseCustom: parseCustomSpacingInput,
      previewFont: false,
    },
    colorTheme: {
      trigger: () => els.comboColorTheme,
      placeholder: '搜 12 套配色或输色值（纯黑 / 靛紫 / #1E3A5F）',
      items: COLOR_THEME_ITEMS,
      getValue: () => state.colorTheme,
      setValue: (v) => {
        state.colorTheme = resolveColorTheme(v).id;
      },
      parseCustom: parseCustomColorInput,
      previewFont: false,
    },
    codeTheme: {
      trigger: () => els.comboCodeTheme,
      placeholder: '搜代码块风格（浅灰 / 淡蓝 / 暖纸 / 暗色 / 终端）',
      items: CODE_THEME_ITEMS,
      getValue: () => state.codeTheme,
      setValue: (v) => {
        if (Object.prototype.hasOwnProperty.call(SHARED_CODE_THEMES, v)) {
          state.codeTheme = v;
        }
      },
      parseCustom: () => null,
      previewFont: false,
    },
    paragraphSpacing: {
      trigger: () => els.comboParaSpacing,
      placeholder: '搜段距或直接输（无 / 8磅 / 0.5行）',
      items: PARA_SPACING_ITEMS,
      getValue: () => state.paragraphSpacing,
      setValue: (v) => {
        if (typeof v === 'string' && v.startsWith('custom:')) {
          const [, unit, beforeStr, afterStr] = v.split(':');
          const resolved = resolveParagraphSpacing('custom', {
            unit,
            before: Number(beforeStr),
            after: Number(afterStr),
          });
          state.paragraphSpacing = 'custom';
          state.paragraphSpacingCustom = {
            before: resolved.before,
            after: resolved.after,
            unit: resolved.unit,
          };
        } else if (v === 'custom') {
          state.paragraphSpacing = 'custom';
        } else {
          const resolved = resolveParagraphSpacing(v);
          state.paragraphSpacing = resolved.id;
          state.paragraphSpacingCustom = {
            before: resolved.before,
            after: resolved.after,
            unit: 'pt',
          };
        }
      },
      parseCustom: parseCustomParaSpacingInput,
      previewFont: false,
    },
    pageMargins: {
      trigger: () => els.comboPageMargins,
      placeholder: '搜边距或直接输厘米（窄 / 2.5 3 / 3.7 3.5 2.8 2.6）',
      items: PAGE_MARGIN_ITEMS,
      getValue: () => state.pageMargins,
      setValue: (v) => {
        if (typeof v === 'string' && v.startsWith('custom:')) {
          const [, t, b, l, r] = v.split(':');
          const resolved = resolvePageMargins('custom', {
            top: Number(t),
            bottom: Number(b),
            left: Number(l),
            right: Number(r),
          });
          state.pageMargins = 'custom';
          state.pageMarginsCustom = { ...resolved.cm };
        } else if (v === 'custom') {
          state.pageMargins = 'custom';
        } else {
          const resolved = resolvePageMargins(v);
          state.pageMargins = resolved.id;
          state.pageMarginsCustom = { ...resolved.cm };
        }
      },
      parseCustom: parseCustomPageMarginInput,
      previewFont: false,
    },
  };
}
