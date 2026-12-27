/**
 * 浏览器本地持久化服务（localStorage 草稿防丢、排版偏好记忆、个人自定义模板 CRUD）
 */

import {
  SHARED_CODE_THEMES,
  SHARED_HEADING_NUMBERINGS,
  SHARED_HEADING_SCALES,
  SHARED_HEADING_SIZE_PRESETS,
  SHARED_PAGE_MARGINS,
  SHARED_PAGE_NUMBER_STYLES,
  SHARED_PAPER_SIZES,
  SHARED_PARAGRAPH_SPACINGS,
  SHARED_QUOTE_STYLES,
} from '/shared/style/tokens.js';
import {
  resolveColorTheme,
  resolveHeadingSizes,
  resolvePageMargins,
  resolveParagraphSpacing,
} from '/shared/style/resolvers.js';
import { SAMPLE_FILENAMES } from './dom.js';
import {
  PRESET_DEFAULTS,
  applyStyleObjectToState,
  getCleanOptions,
  getStyleOptions,
} from './state.js';

export const DRAFT_STORAGE_KEY = 'ai2word_draft_v2';
export const STYLE_PREFS_STORAGE_KEY = 'ai2word_style_prefs_v1';
export const CUSTOM_PRESETS_STORAGE_KEY = 'ai2word_custom_presets_v1';
export const MAX_CUSTOM_PRESETS = 6;
const DRAFT_MAX_BYTES = 500 * 1024;

export function saveStylePrefsToStorage(state) {
  try {
    localStorage.setItem(
      STYLE_PREFS_STORAGE_KEY,
      JSON.stringify({ style: getStyleOptions(state), clean: getCleanOptions(state) })
    );
  } catch {
    // 忽略隐私模式
  }
}

export function restoreStylePrefsFromStorage(state) {
  try {
    const raw = localStorage.getItem(STYLE_PREFS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.style) return false;
    applyStyleObjectToState(state, parsed.style, parsed.clean || null);
    return true;
  } catch {
    return false;
  }
}

export function saveDraftToStorage(state, { markdown, filename, onOversize } = {}) {
  saveStylePrefsToStorage(state);
  if (state.isDemoContent) return;
  try {
    if (!String(markdown || '').trim()) {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      state.draftOversizeNotified = false;
      return;
    }

    const payload = JSON.stringify({
      v: 2,
      markdown,
      filename,
      preset: state.preset,
      fontFamily: state.fontFamily,
      headingFont: state.headingFont,
      enFontOverride: state.enFontOverride,
      fontSize: state.fontSize,
      lineSpacing: state.lineSpacing,
      headingScale: state.headingScale,
      headingSizeMode: state.headingSizeMode,
      headingSizesCustom: state.headingSizesCustom,
      headingNumbering: state.headingNumbering,
      tableFontSize: state.tableFontSize,
      quoteStyle: state.quoteStyle,
      codeTheme: state.codeTheme,
      bodyAlign: state.bodyAlign,
      colorTheme: state.colorTheme,
      paperSize: state.paperSize,
      pageMargins: state.pageMargins,
      pageMarginsCustom: state.pageMarginsCustom,
      pageOrientation: state.pageOrientation,
      paragraphSpacing: state.paragraphSpacing,
      paragraphSpacingCustom: state.paragraphSpacingCustom,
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
      stripThinking: state.stripThinking,
      stripCitations: state.stripCitations,
      stripWatermark: state.stripWatermark,
    });

    if (new Blob([payload]).size > DRAFT_MAX_BYTES) {
      if (!state.draftOversizeNotified) {
        state.draftOversizeNotified = true;
        onOversize?.('内容超过 500KB，已暂停本机自动保存（单次导出上限约 950KB）');
      }
      return;
    }

    state.draftOversizeNotified = false;
    localStorage.setItem(DRAFT_STORAGE_KEY, payload);
  } catch {
    // 隐私模式或配额满时静默降级
  }
}

export function restoreDraftFromStorage(state, { applyPreset, setFilenameValue } = {}) {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.markdown !== 'string' || !data.markdown.trim()) return null;

    const presetKey = Object.prototype.hasOwnProperty.call(PRESET_DEFAULTS, data.preset)
      ? data.preset
      : 'general';
    applyPreset(presetKey);

    if (typeof data.fontFamily === 'string' && data.fontFamily.trim().length > 0 && data.fontFamily.length <= 40) {
      state.fontFamily = data.fontFamily.trim();
    }
    if (typeof data.headingFont === 'string' && data.headingFont.trim().length > 0 && data.headingFont.length <= 40) {
      state.headingFont = data.headingFont.trim();
    }
    if (typeof data.enFontOverride === 'string' && data.enFontOverride.trim().length > 0 && data.enFontOverride.length <= 40) {
      state.enFontOverride = data.enFontOverride.trim();
    }
    if (Object.prototype.hasOwnProperty.call(SHARED_HEADING_SCALES, data.headingScale)) {
      state.headingScale = data.headingScale;
    }
    if (data.headingSizesCustom && typeof data.headingSizesCustom === 'object') {
      const resolvedCustomHeadings = resolveHeadingSizes({
        fontSize: Number(data.fontSize) || Number(state.fontSize),
        headingSizeMode: 'custom',
        headingSizesCustom: data.headingSizesCustom,
        headingScale: state.headingScale,
      });
      state.headingSizesCustom = { ...resolvedCustomHeadings.top3 };
    }
    if (
      data.headingSizeMode === 'custom' ||
      Object.prototype.hasOwnProperty.call(SHARED_HEADING_SIZE_PRESETS, data.headingSizeMode)
    ) {
      state.headingSizeMode = data.headingSizeMode;
    }
    if (Object.prototype.hasOwnProperty.call(SHARED_HEADING_NUMBERINGS, data.headingNumbering)) {
      state.headingNumbering = data.headingNumbering;
    }
    const savedTblSize = Number(data.tableFontSize);
    if (Number.isFinite(savedTblSize) && savedTblSize >= 5 && savedTblSize <= 36) {
      state.tableFontSize = String(Math.round(savedTblSize * 2) / 2);
    }
    if (Object.prototype.hasOwnProperty.call(SHARED_QUOTE_STYLES, data.quoteStyle)) {
      state.quoteStyle = data.quoteStyle;
    }
    if (Object.prototype.hasOwnProperty.call(SHARED_CODE_THEMES, data.codeTheme)) {
      state.codeTheme = data.codeTheme;
    }
    if (data.headerAlign === 'left' || data.headerAlign === 'center' || data.headerAlign === 'right') {
      state.headerAlign = data.headerAlign;
    }
    if (typeof data.differentFirstPage === 'boolean') state.differentFirstPage = data.differentFirstPage;
    if (typeof data.watermarkText === 'string') state.watermarkText = data.watermarkText.slice(0, 24);
    if (typeof data.includeToc === 'boolean') state.includeToc = data.includeToc;
    if (typeof data.repeatTableHeader === 'boolean') state.repeatTableHeader = data.repeatTableHeader;
    if (data.bodyAlign === 'justify' || data.bodyAlign === 'left') {
      state.bodyAlign = data.bodyAlign;
    }
    if (Object.prototype.hasOwnProperty.call(SHARED_PAPER_SIZES, data.paperSize)) {
      state.paperSize = data.paperSize;
    }
    const savedSize = Number(data.fontSize);
    if (Number.isFinite(savedSize) && savedSize >= 5 && savedSize <= 72) {
      state.fontSize = String(Math.round(savedSize * 2) / 2);
    }
    if (typeof data.lineSpacing === 'string' && /^(?:fixed|atleast)?\d+(?:\.\d+)?$/i.test(data.lineSpacing)) {
      state.lineSpacing = data.lineSpacing;
    }
    if (typeof data.colorTheme === 'string' && data.colorTheme.trim()) {
      state.colorTheme = resolveColorTheme(data.colorTheme, state.colorTheme).id;
    }
    if (data.pageMarginsCustom && typeof data.pageMarginsCustom === 'object') {
      const resolvedMargin = resolvePageMargins('custom', data.pageMarginsCustom);
      state.pageMarginsCustom = { ...resolvedMargin.cm };
    }
    if (
      data.pageMargins === 'custom' ||
      Object.prototype.hasOwnProperty.call(SHARED_PAGE_MARGINS, data.pageMargins)
    ) {
      state.pageMargins = data.pageMargins;
    }
    if (data.pageOrientation === 'landscape' || data.pageOrientation === 'portrait') {
      state.pageOrientation = data.pageOrientation;
    }
    if (data.paragraphSpacingCustom && typeof data.paragraphSpacingCustom === 'object') {
      const resolvedCustom = resolveParagraphSpacing('custom', data.paragraphSpacingCustom);
      state.paragraphSpacingCustom = {
        before: resolvedCustom.before,
        after: resolvedCustom.after,
        unit: resolvedCustom.unit,
      };
    }
    if (
      data.paragraphSpacing === 'custom' ||
      Object.prototype.hasOwnProperty.call(SHARED_PARAGRAPH_SPACINGS, data.paragraphSpacing)
    ) {
      state.paragraphSpacing = data.paragraphSpacing;
    }
    if (typeof data.centerH1 === 'boolean') state.centerH1 = data.centerH1;
    if (typeof data.pageBreakBeforeH1 === 'boolean') state.pageBreakBeforeH1 = data.pageBreakBeforeH1;
    if (typeof data.headerText === 'string') state.headerText = data.headerText.slice(0, 60);
    if (typeof data.footerText === 'string') state.footerText = data.footerText.slice(0, 60);
    if (typeof data.threeLineTable === 'boolean') state.threeLineTable = data.threeLineTable;
    if (typeof data.firstLineIndent === 'boolean') state.firstLineIndent = data.firstLineIndent;
    if (typeof data.pageNumber === 'boolean') state.pageNumber = data.pageNumber;
    if (Object.prototype.hasOwnProperty.call(SHARED_PAGE_NUMBER_STYLES, data.pageNumberStyle)) {
      state.pageNumberStyle = data.pageNumberStyle;
    }
    if (typeof data.stripThinking === 'boolean') state.stripThinking = data.stripThinking;
    if (typeof data.stripCitations === 'boolean') state.stripCitations = data.stripCitations;
    if (typeof data.stripWatermark === 'boolean') state.stripWatermark = data.stripWatermark;
    if (typeof data.autoClean === 'boolean' && typeof data.stripThinking !== 'boolean') {
      state.stripThinking = data.autoClean;
      state.stripCitations = data.autoClean;
      state.stripWatermark = data.autoClean;
    }
    if (typeof data.filename === 'string' && setFilenameValue) {
      setFilenameValue(data.filename.slice(0, 80), {
        isAuto: !data.filename.trim() || SAMPLE_FILENAMES.has(data.filename.trim()),
      });
    }

    return data.markdown;
  } catch {
    return null;
  }
}

export function clearDraftOnly() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // 忽略隐私模式
  }
}

export function clearAllLocalStorage() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    localStorage.removeItem(STYLE_PREFS_STORAGE_KEY);
    localStorage.removeItem(CUSTOM_PRESETS_STORAGE_KEY);
  } catch {
    // 忽略隐私模式
  }
}

export function loadCustomPresets() {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.slice(0, MAX_CUSTOM_PRESETS) : [];
  } catch {
    return [];
  }
}

export function saveCustomPresets(list) {
  try {
    localStorage.setItem(
      CUSTOM_PRESETS_STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_CUSTOM_PRESETS))
    );
    return true;
  } catch {
    return false;
  }
}
