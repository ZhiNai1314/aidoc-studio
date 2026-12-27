/**
 * 前端工作台单一状态容器与纯样式状态读写辅助（零 DOM 依赖）
 */

import { SHARED_PRESET_DEFAULTS } from '/shared/style/tokens.js';
import {
  resolveColorTheme,
  resolveHeadingSizes,
  resolvePageMargins,
  resolveParagraphSpacing,
} from '/shared/style/resolvers.js';

export const PRESET_DEFAULTS = Object.fromEntries(
  Object.entries(SHARED_PRESET_DEFAULTS).map(([key, cfg]) => [
    key,
    {
      fontFamily: cfg.fontFamily,
      headingFont: cfg.headingFont || 'auto',
      enFontOverride: cfg.enFontOverride || 'auto',
      fontSize: String(cfg.fontSize),
      lineSpacing: cfg.lineSpacing,
      headingScale: cfg.headingScale || 'standard',
      headingSizeMode: cfg.headingSizeMode || 'auto',
      headingNumbering: cfg.headingNumbering || 'none',
      tableFontSize: String(cfg.tableFontSize || 10.5),
      quoteStyle: cfg.quoteStyle || 'classic',
      codeTheme: cfg.codeTheme || 'light',
      bodyAlign: cfg.bodyAlign || 'left',
      colorTheme: cfg.colorTheme,
      paperSize: cfg.paperSize || 'a4',
      pageMargins: cfg.pageMargins || 'normal',
      pageOrientation: cfg.pageOrientation || 'portrait',
      paragraphSpacing: cfg.paragraphSpacing || 'standard',
      headerAlign: cfg.headerAlign || 'center',
      differentFirstPage: Boolean(cfg.differentFirstPage),
      centerH1: Boolean(cfg.centerH1),
      pageBreakBeforeH1: Boolean(cfg.pageBreakBeforeH1),
      includeToc: Boolean(cfg.includeToc),
      repeatTableHeader: cfg.repeatTableHeader !== false,
      threeLineTable: cfg.threeLineTable,
      firstLineIndent: cfg.firstLineIndent,
      pageNumber: cfg.pageNumber,
      pageNumberStyle: cfg.pageNumberStyle || 'dash',
    },
  ])
);

export function createAppState() {
  return {
    preset: 'general',
    fontFamily: '微软雅黑',
    headingFont: 'auto',
    enFontOverride: 'auto',
    fontSize: '10.5',
    lineSpacing: '1.35',
    headingScale: 'standard',
    headingSizeMode: 'auto',
    headingSizesCustom: { h1: 16, h2: 14, h3: 12 },
    headingNumbering: 'none',
    tableFontSize: '10',
    quoteStyle: 'classic',
    codeTheme: 'light',
    bodyAlign: 'left',
    colorTheme: 'classic-black',
    paperSize: 'a4',
    pageMargins: 'normal',
    pageMarginsCustom: { top: 2.54, bottom: 2.54, left: 3.18, right: 3.18 },
    pageOrientation: 'portrait',
    paragraphSpacing: 'standard',
    paragraphSpacingCustom: { before: 0, after: 8, unit: 'pt' },
    headerAlign: 'center',
    differentFirstPage: false,
    watermarkText: '',
    centerH1: false,
    pageBreakBeforeH1: false,
    includeToc: false,
    repeatTableHeader: true,
    headerText: '',
    footerText: '',
    threeLineTable: false,
    firstLineIndent: false,
    pageNumber: false,
    pageNumberStyle: 'plain',
    stripThinking: true,
    stripCitations: true,
    stripWatermark: true,
    paperZoom: 100,
    isConverting: false,
    isDemoContent: false,
    isAutoFilename: true,
    activeCustomPresetName: '',
    sampleIndex: 0,
    lastPasteFallback: null,
    lastUndoSnapshot: null,
    lastCleanDetails: [],
    draftOversizeNotified: false,
    pendingClearStorageConfirm: false,
  };
}

export function getCleanOptions(state) {
  return {
    stripThinking: state.stripThinking,
    stripCitations: state.stripCitations,
    stripWatermark: state.stripWatermark,
  };
}

export function getCurrentHeadingSizesResolved(state) {
  return resolveHeadingSizes({
    fontSize: Number(state.fontSize),
    headingSizeMode: state.headingSizeMode,
    headingSizesCustom: state.headingSizesCustom,
    headingScale: state.headingScale,
  });
}

export function getStyleOptions(state) {
  return {
    preset: state.preset,
    fontFamily: state.fontFamily,
    headingFont: state.headingFont,
    enFontOverride: state.enFontOverride,
    fontSize: Number(state.fontSize),
    lineSpacing: state.lineSpacing,
    headingScale: state.headingScale,
    headingSizeMode: state.headingSizeMode,
    headingSizesCustom:
      state.headingSizeMode === 'custom' ? { ...state.headingSizesCustom } : null,
    headingNumbering: state.headingNumbering,
    tableFontSize: Number(state.tableFontSize),
    quoteStyle: state.quoteStyle,
    codeTheme: state.codeTheme,
    bodyAlign: state.bodyAlign,
    colorTheme: state.colorTheme,
    paperSize: state.paperSize,
    pageMargins: state.pageMargins,
    pageMarginsCustom: state.pageMargins === 'custom' ? { ...state.pageMarginsCustom } : null,
    pageOrientation: state.pageOrientation,
    paragraphSpacing: state.paragraphSpacing,
    paragraphSpacingCustom:
      state.paragraphSpacing === 'custom' ? { ...state.paragraphSpacingCustom } : null,
    headerAlign: state.headerAlign,
    differentFirstPage: state.differentFirstPage,
    watermarkText: state.watermarkText,
    centerH1: state.centerH1,
    pageBreakBeforeH1: state.pageBreakBeforeH1,
    includeToc: state.includeToc,
    repeatTableHeader: state.repeatTableHeader,
    headerText: state.headerText,
    footerText: state.footerText,
    threeLineTable: state.threeLineTable,
    firstLineIndent: state.firstLineIndent,
    pageNumber: state.pageNumber,
    pageNumberStyle: state.pageNumberStyle,
  };
}

/**
 * 将预设默认值写入 state（纯状态变更，不触发 DOM 副作用）
 */
export function applyPresetDefaultsToState(state, presetKey) {
  const cfg = PRESET_DEFAULTS[presetKey] || PRESET_DEFAULTS.general;
  state.preset = presetKey;
  state.fontFamily = cfg.fontFamily;
  state.headingFont = cfg.headingFont;
  state.enFontOverride = cfg.enFontOverride;
  state.fontSize = cfg.fontSize;
  state.lineSpacing = cfg.lineSpacing;
  state.headingScale = cfg.headingScale;
  state.headingSizeMode = cfg.headingSizeMode || 'auto';
  const presetHeadingRes = resolveHeadingSizes({
    fontSize: Number(cfg.fontSize),
    headingSizeMode: state.headingSizeMode,
    headingScale: state.headingScale,
  });
  state.headingSizesCustom = { ...presetHeadingRes.top3 };
  state.headingNumbering = cfg.headingNumbering || 'none';
  state.tableFontSize = cfg.tableFontSize || '10.5';
  state.quoteStyle = cfg.quoteStyle || 'classic';
  state.codeTheme = cfg.codeTheme;
  state.bodyAlign = cfg.bodyAlign;
  state.colorTheme = cfg.colorTheme;
  state.paperSize = cfg.paperSize;
  state.pageMargins = cfg.pageMargins;
  state.pageMarginsCustom = { ...resolvePageMargins(cfg.pageMargins).cm };
  state.pageOrientation = cfg.pageOrientation;
  state.paragraphSpacing = cfg.paragraphSpacing;
  const presetPara = resolveParagraphSpacing(cfg.paragraphSpacing);
  state.paragraphSpacingCustom = {
    before: presetPara.before,
    after: presetPara.after,
    unit: 'pt',
  };
  state.headerAlign = cfg.headerAlign;
  state.differentFirstPage = cfg.differentFirstPage;
  state.centerH1 = cfg.centerH1;
  state.pageBreakBeforeH1 = cfg.pageBreakBeforeH1;
  state.includeToc = cfg.includeToc;
  state.repeatTableHeader = cfg.repeatTableHeader;
  state.threeLineTable = cfg.threeLineTable;
  state.firstLineIndent = cfg.firstLineIndent;
  state.pageNumber = cfg.pageNumber;
  state.pageNumberStyle = cfg.pageNumberStyle;
}

/**
 * 将序列化样式对象合并回 state（用于恢复模板、撤销快照、恢复偏好）
 */
export function applyStyleObjectToState(state, s, cleanObj = null) {
  if (!s || typeof s !== 'object') return;
  const presetKey = Object.prototype.hasOwnProperty.call(PRESET_DEFAULTS, s.preset) ? s.preset : 'general';
  applyPresetDefaultsToState(state, presetKey);
  if (typeof s.fontFamily === 'string' && s.fontFamily.trim()) state.fontFamily = s.fontFamily.trim();
  if (typeof s.headingFont === 'string' && s.headingFont.trim()) state.headingFont = s.headingFont.trim();
  if (typeof s.enFontOverride === 'string' && s.enFontOverride.trim()) state.enFontOverride = s.enFontOverride.trim();
  if (s.fontSize != null) state.fontSize = String(s.fontSize);
  if (typeof s.lineSpacing === 'string') state.lineSpacing = s.lineSpacing;
  if (typeof s.headingScale === 'string') state.headingScale = s.headingScale;
  if (s.headingSizesCustom) state.headingSizesCustom = { ...s.headingSizesCustom };
  if (typeof s.headingSizeMode === 'string') state.headingSizeMode = s.headingSizeMode;
  if (typeof s.headingNumbering === 'string') state.headingNumbering = s.headingNumbering;
  if (s.tableFontSize != null) state.tableFontSize = String(s.tableFontSize);
  if (typeof s.quoteStyle === 'string') state.quoteStyle = s.quoteStyle;
  if (typeof s.codeTheme === 'string') state.codeTheme = s.codeTheme;
  if (typeof s.bodyAlign === 'string') state.bodyAlign = s.bodyAlign;
  if (typeof s.colorTheme === 'string') state.colorTheme = resolveColorTheme(s.colorTheme).id;
  if (typeof s.paperSize === 'string') state.paperSize = s.paperSize;
  if (typeof s.pageMargins === 'string') state.pageMargins = s.pageMargins;
  if (s.pageMarginsCustom) state.pageMarginsCustom = { ...s.pageMarginsCustom };
  if (typeof s.pageOrientation === 'string') state.pageOrientation = s.pageOrientation;
  if (typeof s.paragraphSpacing === 'string') state.paragraphSpacing = s.paragraphSpacing;
  if (s.paragraphSpacingCustom) state.paragraphSpacingCustom = { ...s.paragraphSpacingCustom };
  if (typeof s.headerAlign === 'string') state.headerAlign = s.headerAlign;
  if (typeof s.differentFirstPage === 'boolean') state.differentFirstPage = s.differentFirstPage;
  if (typeof s.watermarkText === 'string') state.watermarkText = s.watermarkText.slice(0, 24);
  if (typeof s.headerText === 'string') state.headerText = s.headerText.slice(0, 60);
  if (typeof s.footerText === 'string') state.footerText = s.footerText.slice(0, 60);
  if (typeof s.centerH1 === 'boolean') state.centerH1 = s.centerH1;
  if (typeof s.pageBreakBeforeH1 === 'boolean') state.pageBreakBeforeH1 = s.pageBreakBeforeH1;
  if (typeof s.includeToc === 'boolean') state.includeToc = s.includeToc;
  if (typeof s.repeatTableHeader === 'boolean') state.repeatTableHeader = s.repeatTableHeader;
  if (typeof s.threeLineTable === 'boolean') state.threeLineTable = s.threeLineTable;
  if (typeof s.firstLineIndent === 'boolean') state.firstLineIndent = s.firstLineIndent;
  if (typeof s.pageNumber === 'boolean') state.pageNumber = s.pageNumber;
  if (typeof s.pageNumberStyle === 'string') state.pageNumberStyle = s.pageNumberStyle;
  if (cleanObj && typeof cleanObj === 'object') {
    if (typeof cleanObj.stripThinking === 'boolean') state.stripThinking = cleanObj.stripThinking;
    if (typeof cleanObj.stripCitations === 'boolean') state.stripCitations = cleanObj.stripCitations;
    if (typeof cleanObj.stripWatermark === 'boolean') state.stripWatermark = cleanObj.stripWatermark;
  }
}
