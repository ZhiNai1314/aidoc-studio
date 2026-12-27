/**
 * 排版样式配置统一归一化模块（从原 src/docx-postprocess.js 提升至共享内核层，解除 converter -> docx 反向依赖）
 */

import {
  SHARED_PRESET_DEFAULTS,
  SHARED_HEADING_SCALES,
  SHARED_HEADING_NUMBERINGS,
  SHARED_QUOTE_STYLES,
  SHARED_CODE_THEMES,
  SHARED_PAPER_SIZES,
  SHARED_PAGE_NUMBER_STYLES,
} from './tokens.js';
import {
  FONT_PAIR_MAP,
  sanitizeFontName,
  sanitizeHeaderText,
  parseWordFontSize,
  normalizeWordLineSpacing,
} from './fonts.js';
import {
  resolveHeadingSizes,
  resolvePageMargins,
  resolveParagraphSpacing,
  resolveColorTheme,
} from './resolvers.js';

export const STYLE_PRESETS = {
  general: {
    id: SHARED_PRESET_DEFAULTS.general.id,
    label: SHARED_PRESET_DEFAULTS.general.label,
    cnFont: SHARED_PRESET_DEFAULTS.general.fontFamily,
    enFont: SHARED_PRESET_DEFAULTS.general.enFont,
    headingCnFont: SHARED_PRESET_DEFAULTS.general.fontFamily,
    headingEnFont: SHARED_PRESET_DEFAULTS.general.enFont,
    fontSize: SHARED_PRESET_DEFAULTS.general.fontSize,
    lineSpacing: SHARED_PRESET_DEFAULTS.general.lineSpacing,
    firstLineIndent: SHARED_PRESET_DEFAULTS.general.firstLineIndent,
    pageNumber: SHARED_PRESET_DEFAULTS.general.pageNumber,
    bodyColor: '000000',
    headingColors: ['000000', '000000', '000000', '000000', '000000', '000000'],
    tableMode: SHARED_PRESET_DEFAULTS.general.threeLineTable ? 'three-line' : 'grid',
    tableBorderColor: 'CBD5E1',
    tableHeaderFill: 'F1F5F9',
    tableFontSize: 10,
  },
  academic: {
    id: SHARED_PRESET_DEFAULTS.academic.id,
    label: SHARED_PRESET_DEFAULTS.academic.label,
    cnFont: SHARED_PRESET_DEFAULTS.academic.fontFamily,
    enFont: SHARED_PRESET_DEFAULTS.academic.enFont,
    headingCnFont: '黑体',
    headingEnFont: SHARED_PRESET_DEFAULTS.academic.enFont,
    fontSize: SHARED_PRESET_DEFAULTS.academic.fontSize,
    lineSpacing: SHARED_PRESET_DEFAULTS.academic.lineSpacing,
    firstLineIndent: SHARED_PRESET_DEFAULTS.academic.firstLineIndent,
    pageNumber: SHARED_PRESET_DEFAULTS.academic.pageNumber,
    bodyColor: '000000',
    headingColors: ['000000', '000000', '000000', '000000', '000000', '000000'],
    tableMode: SHARED_PRESET_DEFAULTS.academic.threeLineTable ? 'three-line' : 'grid',
    tableBorderColor: '000000',
    tableHeaderFill: '',
    tableFontSize: 10.5, // 学术表格常用五号字
  },
  official: {
    id: SHARED_PRESET_DEFAULTS.official.id,
    label: SHARED_PRESET_DEFAULTS.official.label,
    cnFont: SHARED_PRESET_DEFAULTS.official.fontFamily,
    enFont: SHARED_PRESET_DEFAULTS.official.enFont,
    headingCnFont: '黑体',
    headingEnFont: SHARED_PRESET_DEFAULTS.official.enFont,
    fontSize: SHARED_PRESET_DEFAULTS.official.fontSize,
    lineSpacing: SHARED_PRESET_DEFAULTS.official.lineSpacing,
    firstLineIndent: SHARED_PRESET_DEFAULTS.official.firstLineIndent,
    pageNumber: SHARED_PRESET_DEFAULTS.official.pageNumber,
    bodyColor: '000000',
    headingColors: ['000000', '000000', '111827', '111827', '111827', '111827'],
    tableMode: SHARED_PRESET_DEFAULTS.official.threeLineTable ? 'three-line' : 'grid',
    tableBorderColor: '475569',
    tableHeaderFill: 'F8FAFC',
    tableFontSize: 10.5,
  },
};

/**
 * 解析并合并样式配置（预设默认值 + 用户微调参数）
 */
export function resolveStyleOptions(raw = {}) {
  const keyCandidate = raw.preset || raw.id;
  const presetKey = Object.prototype.hasOwnProperty.call(STYLE_PRESETS, keyCandidate)
    ? keyCandidate
    : 'general';
  const preset = STYLE_PRESETS[presetKey];

  const fontCandidate = sanitizeFontName(raw.fontFamily || raw.cnFont);
  let fontPair = null;
  if (fontCandidate) {
    if (Object.prototype.hasOwnProperty.call(FONT_PAIR_MAP, fontCandidate)) {
      fontPair = FONT_PAIR_MAP[fontCandidate];
    } else if (/[\u4e00-\u9fa5]/.test(fontCandidate)) {
      fontPair = { cnFont: fontCandidate, enFont: 'Times New Roman' };
    } else {
      fontPair = { cnFont: preset.cnFont, enFont: fontCandidate };
    }
  }
  const cnFont = fontPair ? fontPair.cnFont : preset.cnFont;
  const presetBase = SHARED_PRESET_DEFAULTS[presetKey];
  const rawEnOverride = typeof raw.enFontOverride === 'string' ? raw.enFontOverride.trim() : '';
  const enFontOverride =
    rawEnOverride === 'auto'
      ? 'auto'
      : sanitizeFontName(rawEnOverride) || presetBase.enFontOverride || 'auto';
  const enFont =
    enFontOverride !== 'auto'
      ? enFontOverride
      : fontPair
        ? fontPair.enFont
        : preset.enFont;

  const fontSize = parseWordFontSize(raw.fontSize, preset.fontSize);
  const lineSpacing = normalizeWordLineSpacing(raw.lineSpacing, preset.lineSpacing);

  const firstLineIndent =
    typeof raw.firstLineIndent === 'boolean' ? raw.firstLineIndent : preset.firstLineIndent;

  const pageNumber =
    typeof raw.pageNumber === 'boolean' ? raw.pageNumber : preset.pageNumber;

  const rawHeadingFont = typeof raw.headingFont === 'string' ? raw.headingFont.trim() : '';
  let headingFont = rawHeadingFont === 'auto' ? 'auto' : sanitizeFontName(rawHeadingFont);
  if (!headingFont) {
    headingFont = presetBase.headingFont || 'auto';
  }
  let headingCnFont = preset.headingCnFont;
  let headingEnFont = enFont;
  if (headingFont === 'auto') {
    headingCnFont = cnFont;
    headingEnFont = enFont;
  } else if (Object.prototype.hasOwnProperty.call(FONT_PAIR_MAP, headingFont)) {
    headingCnFont = FONT_PAIR_MAP[headingFont].cnFont;
    headingEnFont = enFontOverride !== 'auto' ? enFontOverride : FONT_PAIR_MAP[headingFont].enFont;
  } else if (/[\u4e00-\u9fa5]/.test(headingFont)) {
    headingCnFont = headingFont;
    headingEnFont = enFont;
  } else {
    headingCnFont = cnFont;
    headingEnFont = headingFont;
  }

  const headingScale = Object.prototype.hasOwnProperty.call(SHARED_HEADING_SCALES, raw.headingScale)
    ? raw.headingScale
    : presetBase.headingScale || 'standard';
  const rawHeadingSizeMode =
    typeof raw.headingSizeMode === 'string' && raw.headingSizeMode.trim()
      ? raw.headingSizeMode.trim()
      : raw.headingScale && !raw.headingSizeMode
        ? 'auto'
        : presetBase.headingSizeMode || 'auto';
  const headingSizesResolved = resolveHeadingSizes({
    fontSize,
    headingSizeMode: rawHeadingSizeMode,
    headingSizesCustom: raw.headingSizesCustom || raw.headingSizesResolved?.top3 || null,
    headingScale,
  });
  const headingSizeMode = headingSizesResolved.mode;
  const headingNumbering = Object.prototype.hasOwnProperty.call(
    SHARED_HEADING_NUMBERINGS,
    raw.headingNumbering
  )
    ? raw.headingNumbering
    : presetBase.headingNumbering || 'none';
  const rawTableFontSize = Number(raw.tableFontSize);
  const tableFontSize =
    Number.isFinite(rawTableFontSize) && rawTableFontSize >= 5 && rawTableFontSize <= 36
      ? Math.round(rawTableFontSize * 2) / 2
      : presetBase.tableFontSize || preset.tableFontSize;
  const quoteStyle = Object.prototype.hasOwnProperty.call(SHARED_QUOTE_STYLES, raw.quoteStyle)
    ? raw.quoteStyle
    : presetBase.quoteStyle || 'classic';
  const codeTheme = Object.prototype.hasOwnProperty.call(SHARED_CODE_THEMES, raw.codeTheme)
    ? raw.codeTheme
    : presetBase.codeTheme || 'light';
  const headerAlign =
    raw.headerAlign === 'left' || raw.headerAlign === 'right' || raw.headerAlign === 'center'
      ? raw.headerAlign
      : presetBase.headerAlign || 'center';
  const differentFirstPage =
    typeof raw.differentFirstPage === 'boolean'
      ? raw.differentFirstPage
      : Boolean(presetBase.differentFirstPage);
  const watermarkText = sanitizeHeaderText(raw.watermarkText).slice(0, 24);
  const includeToc =
    typeof raw.includeToc === 'boolean' ? raw.includeToc : Boolean(presetBase.includeToc);
  const repeatTableHeader =
    typeof raw.repeatTableHeader === 'boolean'
      ? raw.repeatTableHeader
      : presetBase.repeatTableHeader !== false;

  const bodyAlign =
    raw.bodyAlign === 'justify' || raw.bodyAlign === 'left'
      ? raw.bodyAlign
      : presetBase.bodyAlign || 'left';
  const paperSize = Object.prototype.hasOwnProperty.call(SHARED_PAPER_SIZES, raw.paperSize)
    ? raw.paperSize
    : presetBase.paperSize || 'a4';
  const pageNumberStyle = Object.prototype.hasOwnProperty.call(
    SHARED_PAGE_NUMBER_STYLES,
    raw.pageNumberStyle
  )
    ? raw.pageNumberStyle
    : presetBase.pageNumberStyle || 'dash';
  const pageBreakBeforeH1 =
    typeof raw.pageBreakBeforeH1 === 'boolean'
      ? raw.pageBreakBeforeH1
      : Boolean(presetBase.pageBreakBeforeH1);
  const footerText = sanitizeHeaderText(raw.footerText);

  const tableMode =
    typeof raw.threeLineTable === 'boolean'
      ? raw.threeLineTable
        ? 'three-line'
        : 'grid'
      : raw.tableMode === 'three-line' || raw.tableMode === 'grid'
        ? raw.tableMode
        : preset.tableMode;

  const colorTheme = resolveColorTheme(
    raw.colorTheme,
    SHARED_PRESET_DEFAULTS[presetKey].colorTheme
  );

  const pageMarginsResolved = resolvePageMargins(
    raw.pageMargins,
    raw.pageMarginsCustom || raw.pageMarginsResolved?.cm,
    presetBase.pageMargins || 'normal'
  );
  const pageMargins = pageMarginsResolved.id;
  const pageOrientation = raw.pageOrientation === 'landscape' ? 'landscape' : 'portrait';
  const paraSpacingResolved = resolveParagraphSpacing(
    raw.paragraphSpacing,
    raw.paragraphSpacingCustom || raw.paragraphSpacingResolved,
    presetBase.paragraphSpacing || 'standard',
    fontSize
  );
  const paragraphSpacing = paraSpacingResolved.id;
  const centerH1 = typeof raw.centerH1 === 'boolean' ? raw.centerH1 : Boolean(presetBase.centerH1);
  const headerText = sanitizeHeaderText(raw.headerText);

  const tableBorderColor =
    tableMode === 'grid' && presetKey === 'academic' ? '94A3B8' : preset.tableBorderColor;
  const tableHeaderFill =
    tableMode === 'grid' && !preset.tableHeaderFill ? 'F1F5F9' : preset.tableHeaderFill;

  return {
    ...preset,
    cnFont,
    enFont,
    enFontOverride,
    headingCnFont,
    headingEnFont,
    headingFont,
    fontFamily: fontPair ? fontCandidate : preset.cnFont,
    fontSize,
    lineSpacing,
    headingScale,
    headingSizeMode,
    headingSizesCustom:
      headingSizeMode === 'custom' ? { ...headingSizesResolved.top3 } : null,
    headingSizesResolved,
    headingNumbering,
    tableFontSize,
    quoteStyle,
    codeTheme,
    bodyAlign,
    colorTheme: colorTheme.id,
    bodyColor: colorTheme.bodyColor,
    headingColors: colorTheme.headingColors,
    codeColor: colorTheme.codeColor,
    codeBg: colorTheme.codeBg,
    quoteBorder: colorTheme.quoteBorder,
    paperSize,
    pageMargins,
    pageMarginsCustom:
      pageMargins === 'custom' ? { ...pageMarginsResolved.cm } : null,
    pageMarginsResolved,
    pageOrientation,
    paragraphSpacing,
    paragraphSpacingCustom:
      paragraphSpacing === 'custom'
        ? {
            before: paraSpacingResolved.before,
            after: paraSpacingResolved.after,
            unit: paraSpacingResolved.unit,
          }
        : null,
    paragraphSpacingResolved: paraSpacingResolved,
    headerAlign,
    differentFirstPage,
    watermarkText,
    centerH1,
    pageBreakBeforeH1,
    includeToc,
    repeatTableHeader,
    headerText,
    footerText,
    firstLineIndent,
    pageNumber,
    pageNumberStyle,
    tableMode,
    threeLineTable: tableMode === 'three-line',
    tableBorderColor,
    tableHeaderFill,
  };
}
