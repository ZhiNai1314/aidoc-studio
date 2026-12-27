/**
 * A4 实时安全预览渲染器与纸张样式变量同步控制器
 */

import { cleanAiMarkdown } from '/shared/cleaner.js';
import { applyHeadingNumbering } from '/shared/markdown/heading-numbering.js';
import { createSafeMarked, compileSafePreviewMarkdown } from '/shared/preview-safe.js';
import { SHARED_PAGE_NUMBER_STYLES, SHARED_PAPER_SIZES } from '/shared/style/tokens.js';
import {
  resolveColorTheme,
  resolvePageMargins,
  resolveParagraphSpacing,
} from '/shared/style/resolvers.js';
import {
  getFontCssStack,
  getFontSizeDisplay,
  getLineSpacingCssValue,
  getLineSpacingDisplay,
} from '/shared/style/fonts.js';
import {
  PRESET_DEFAULTS,
  getCleanOptions,
  getCurrentHeadingSizesResolved,
} from './state.js';

const EMPTY_STATE_HTML =
  '<div class="preview-empty">' +
  '<img src="/assets/empty-studio.jpg" alt="" class="empty-art" width="220" height="165" />' +
  '<h2>在左侧粘贴 AI 回复，右侧实时成稿</h2>' +
  '<p>支持 DeepSeek、豆包、Kimi、元宝、千问、ChatGPT、Claude 与 Gemini。上方字体、字号与行距均按 Word 标准适配并支持搜索。</p>' +
  '<div class="quick-samples" aria-label="载入示范样例">' +
  '<button type="button" class="sample-pill" data-sample="mathTable">高数与表格公式</button>' +
  '<button type="button" class="sample-pill" data-sample="academicPaper">学术论文三线表</button>' +
  '<button type="button" class="sample-pill" data-sample="messyAiReply">含思考过程回复</button>' +
  '</div></div>';

function createMathElement(tex, displayMode) {
  const el = document.createElement(displayMode ? 'div' : 'span');
  el.className = displayMode ? 'math-block-wrap' : 'math-inline-wrap';
  if (window.katex && typeof window.katex.render === 'function') {
    try {
      window.katex.render(tex, el, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
      return el;
    } catch {
      // 降级为原文本
    }
  }
  const code = document.createElement('code');
  code.textContent = tex;
  el.appendChild(code);
  return el;
}

export function createPreviewController({ state, els, onPersistDraft, onExportDisabledChange, onCloseCleanedDetail }) {
  const safeMarked = createSafeMarked(window.marked?.Marked);
  let renderTimer = null;

  function renderSafePreviewIntoPaper(cleanedMd) {
    const { html, mathTokens, mathPrefix } = compileSafePreviewMarkdown(cleanedMd, safeMarked);
    const tpl = document.createElement('template');
    tpl.innerHTML = html;

    if (mathTokens.length > 0) {
      const tokenRegex = new RegExp(`${mathPrefix}(\\d+)END`, 'g');
      const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let current = walker.nextNode();
      while (current) {
        if (current.nodeValue && current.nodeValue.includes(mathPrefix)) {
          textNodes.push(current);
        }
        current = walker.nextNode();
      }

      for (const node of textNodes) {
        const text = node.nodeValue || '';
        tokenRegex.lastIndex = 0;

        const parent = node.parentElement;
        const soleMatch = new RegExp(`^\\s*${mathPrefix}(\\d+)END\\s*$`).exec(text);
        if (
          soleMatch &&
          parent &&
          parent.tagName === 'P' &&
          parent.childNodes.length === 1
        ) {
          const token = mathTokens[Number(soleMatch[1])];
          if (token && token.displayMode) {
            parent.replaceWith(createMathElement(token.tex, true));
            continue;
          }
        }

        const frag = document.createDocumentFragment();
        let lastIdx = 0;
        let m = tokenRegex.exec(text);
        while (m) {
          if (m.index > lastIdx) {
            frag.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
          }
          const token = mathTokens[Number(m[1])];
          if (token) {
            frag.appendChild(createMathElement(token.tex, token.displayMode));
          }
          lastIdx = m.index + m[0].length;
          m = tokenRegex.exec(text);
        }
        if (lastIdx < text.length) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx)));
        }
        node.replaceWith(frag);
      }
    }

    tpl.content.querySelectorAll('table').forEach((tbl) => {
      const wrap = document.createElement('div');
      wrap.className = 'table-scroll-wrap';
      tbl.parentNode?.insertBefore(wrap, tbl);
      wrap.appendChild(tbl);
    });

    tpl.content.querySelectorAll('p').forEach((p) => {
      const txt = (p.textContent || '').trim();
      if (
        p.querySelector('.preview-image-placeholder') ||
        (txt.length <= 60 && /^(?:表|图|Table|Figure|Fig\.)\s*\d/i.test(txt))
      ) {
        p.classList.add('no-indent');
      }
    });

    els.previewPaper.replaceChildren(tpl.content);
  }

  function updatePreviewStyles() {
    const theme = resolveColorTheme(state.colorTheme);
    const headingRes = getCurrentHeadingSizesResolved(state);
    const paperDef = SHARED_PAPER_SIZES[state.paperSize] || SHARED_PAPER_SIZES.a4;
    const marginDef = resolvePageMargins(state.pageMargins, state.pageMarginsCustom);
    const paraDef = resolveParagraphSpacing(
      state.paragraphSpacing,
      state.paragraphSpacingCustom,
      'standard',
      Number(state.fontSize)
    );
    const numStyleDef = SHARED_PAGE_NUMBER_STYLES[state.pageNumberStyle] || SHARED_PAGE_NUMBER_STYLES.dash;
    const hasContent = els.input.value.trim().length > 0;
    const hideFirstChrome = state.differentFirstPage && hasContent;
    const footerParts = [];
    if (hasContent && !hideFirstChrome && state.footerText.trim()) footerParts.push(state.footerText.trim());
    if (hasContent && !hideFirstChrome && state.pageNumber) footerParts.push(numStyleDef.preview);
    const enPrefix =
      state.enFontOverride && state.enFontOverride !== 'auto'
        ? `"${state.enFontOverride.replace(/"/g, '')}", `
        : '';
    const bodyStack = `${enPrefix}${getFontCssStack(state.fontFamily)}`;
    const headingStack =
      state.headingFont && state.headingFont !== 'auto'
        ? `${enPrefix}${getFontCssStack(state.headingFont)}`
        : bodyStack;
    const maxPaperWidth =
      state.pageOrientation === 'landscape' ? paperDef.landscapeMaxW : paperDef.previewMaxW;

    els.previewPaper.dataset.preset = state.preset;
    els.previewPaper.dataset.table = state.threeLineTable ? 'three-line' : 'grid';
    els.previewPaper.dataset.indent = String(state.firstLineIndent);
    els.previewPaper.dataset.bodyAlign = state.bodyAlign;
    els.previewPaper.dataset.headingScale = state.headingScale;
    els.previewPaper.dataset.quoteStyle = state.quoteStyle;
    els.previewPaper.dataset.codeTheme = state.codeTheme;
    els.previewPaper.dataset.centerH1 = String(state.centerH1);
    els.previewPaper.dataset.breakH1 = String(state.pageBreakBeforeH1);
    els.previewPaper.dataset.orientation = state.pageOrientation;
    els.previewPaper.dataset.diffFirstPage = String(hideFirstChrome);
    els.previewPaper.dataset.customHeadingFont = String(
      state.headingFont !== 'auto' && state.headingFont !== PRESET_DEFAULTS[state.preset]?.headingFont
    );
    els.previewPaper.dataset.pagenum = String(state.pageNumber && hasContent && !hideFirstChrome);
    els.previewPaper.dataset.headerText = hasContent
      ? hideFirstChrome && (state.headerText.trim() || state.pageNumber || state.footerText.trim())
        ? '首页已隐藏页眉与页码（第 2 页起显示）'
        : state.headerText.trim()
      : '';
    els.previewPaper.dataset.footerDisplay = footerParts.join('   ·   ');
    if (els.previewPaneHeading) {
      els.previewPaneHeading.textContent =
        state.pageOrientation === 'landscape' ? `${paperDef.label} 横向` : `${paperDef.label} 预览`;
    }
    if (els.paperFrame) {
      els.paperFrame.style.setProperty('--paper-max-width', maxPaperWidth);
    }
    if (els.paperTocBanner) {
      els.paperTocBanner.hidden = !(state.includeToc && hasContent);
    }
    if (els.paperWatermark) {
      const wm = hasContent ? state.watermarkText.trim() : '';
      els.paperWatermark.hidden = !wm;
      els.paperWatermark.dataset.text = wm;
    }
    els.previewPaper.style.setProperty('--paper-max-width', maxPaperWidth);
    els.previewPaper.style.setProperty('--paper-header-align', state.headerAlign || 'center');
    els.previewPaper.style.setProperty('--preview-font-family', bodyStack);
    els.previewPaper.style.setProperty('--preview-heading-font', headingStack);
    els.previewPaper.style.setProperty('--preview-font-size', `${state.fontSize}pt`);
    els.previewPaper.style.setProperty('--paper-h1-size', `${headingRes.sizes[0]}pt`);
    els.previewPaper.style.setProperty('--paper-h2-size', `${headingRes.sizes[1]}pt`);
    els.previewPaper.style.setProperty('--paper-h3-size', `${headingRes.sizes[2]}pt`);
    els.previewPaper.style.setProperty('--paper-h4-size', `${headingRes.sizes[3]}pt`);
    els.previewPaper.style.setProperty('--paper-h5-size', `${headingRes.sizes[4]}pt`);
    els.previewPaper.style.setProperty('--paper-h6-size', `${headingRes.sizes[5]}pt`);
    els.previewPaper.style.setProperty('--paper-table-size', `${state.tableFontSize}pt`);
    els.previewPaper.style.setProperty(
      '--preview-line-height',
      getLineSpacingCssValue(state.lineSpacing)
    );
    els.previewPaper.style.setProperty('--paper-padding', marginDef.previewPadding);
    els.previewPaper.style.setProperty('--paper-para-before', paraDef.previewBefore);
    els.previewPaper.style.setProperty('--paper-para-after', paraDef.previewAfter);
    els.previewPaper.style.setProperty('--paper-body-color', `#${theme.bodyColor}`);
    els.previewPaper.style.setProperty('--paper-h1-color', `#${theme.headingColors[0]}`);
    els.previewPaper.style.setProperty('--paper-h2-color', `#${theme.headingColors[1]}`);
    els.previewPaper.style.setProperty('--paper-h3-color', `#${theme.headingColors[2]}`);
    els.previewPaper.style.setProperty('--paper-h4-color', `#${theme.headingColors[3]}`);
    els.previewPaper.style.setProperty('--paper-h5-color', `#${theme.headingColors[4]}`);
    els.previewPaper.style.setProperty('--paper-h6-color', `#${theme.headingColors[5]}`);
    els.previewPaper.style.setProperty('--paper-code-color', `#${theme.codeColor}`);
    els.previewPaper.style.setProperty('--paper-code-bg', `#${theme.codeBg}`);
    els.previewPaper.style.setProperty('--paper-quote-border', `#${theme.quoteBorder}`);
    if (els.previewSpecText) {
      const sizeLabel = getFontSizeDisplay(state.fontSize);
      const spacingLabel = getLineSpacingDisplay(state.lineSpacing);
      const tableLabel = state.threeLineTable ? '三线表' : '网格表';
      const colorNote = theme.id !== 'classic-black' ? ` · ${theme.label}` : '';
      const paperNote =
        state.paperSize !== 'a4' || state.pageOrientation === 'landscape'
          ? ` · ${paperDef.label}${state.pageOrientation === 'landscape' ? '横向' : ''}`
          : '';
      els.previewSpecText.textContent = `${state.fontFamily} · ${sizeLabel} · ${spacingLabel}${colorNote}${paperNote} · ${tableLabel}`;
    }
  }

  function schedulePreviewUpdate(immediate = false, persistDraft = true) {
    clearTimeout(renderTimer);
    const run = () => {
      const raw = els.input.value;
      const hasContent = raw.trim().length > 0;
      onExportDisabledChange?.(!hasContent || state.isConverting);

      if (persistDraft) {
        onPersistDraft?.();
      }

      if (!hasContent) {
        els.statChars.textContent = '0';
        els.statMath.textContent = '0';
        els.statCleanedWrap.hidden = true;
        els.previewPaper.innerHTML = EMPTY_STATE_HTML;
        els.previewPaper.dataset.pagenum = 'false';
        els.previewPaper.dataset.headerText = '';
        els.previewPaper.dataset.footerDisplay = '';
        if (els.paperTocBanner) els.paperTocBanner.hidden = true;
        if (els.paperWatermark) els.paperWatermark.hidden = true;
        return;
      }

      const { cleaned, stats } = cleanAiMarkdown(raw, getCleanOptions(state));
      els.statChars.textContent = String(stats.chars);
      els.statMath.textContent = String(stats.inlineMath + stats.blockMath);

      const removedTotal = stats.removedThinking + stats.removedCitations + stats.removedWatermark;
      state.lastCleanDetails = Array.isArray(stats.details) ? stats.details : [];
      els.statCleanedWrap.hidden = removedTotal === 0;
      els.statCleaned.textContent = String(removedTotal);
      if (removedTotal === 0) onCloseCleanedDetail?.();

      const numberedMd = applyHeadingNumbering(cleaned, state.headingNumbering);
      renderSafePreviewIntoPaper(numberedMd);
      updatePreviewStyles();
    };

    if (immediate) run();
    else renderTimer = setTimeout(run, 150);
  }

  function cancelPendingRender() {
    clearTimeout(renderTimer);
  }

  function applyPaperZoom(pct) {
    const clamped = Math.min(130, Math.max(60, pct));
    state.paperZoom = clamped;
    if (els.paperStage) {
      els.paperStage.style.setProperty('--paper-zoom', String(clamped / 100));
    }
    if (els.btnZoomReset) {
      els.btnZoomReset.textContent = `${clamped}%`;
    }
  }

  return {
    updatePreviewStyles,
    schedulePreviewUpdate,
    cancelPendingRender,
    applyPaperZoom,
  };
}
