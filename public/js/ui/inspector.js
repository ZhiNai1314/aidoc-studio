/**
 * 排版检查器控件同步、预设滑块与「我的模板」条渲染器
 */

import {
  SHARED_CODE_THEMES,
  SHARED_HEADING_NUMBERINGS,
  SHARED_PAPER_SIZES,
} from '/shared/style/tokens.js';
import {
  formatWordSizeShort,
  resolveColorTheme,
  resolvePageMargins,
  resolveParagraphSpacing,
} from '/shared/style/resolvers.js';
import { getFontSizeDisplay, getLineSpacingDisplay } from '/shared/style/fonts.js';
import {
  applyPresetDefaultsToState,
  applyStyleObjectToState,
  getCurrentHeadingSizesResolved,
} from '../state.js';
import { loadCustomPresets, saveCustomPresets } from '../storage.js';

function syncToggleButton(btn, isOn) {
  btn.classList.toggle('is-on', isOn);
  btn.setAttribute('aria-pressed', String(isOn));
}

export function createInspectorController({ state, els, feedback, preview, onCloseCombo }) {
  function syncAllToggles() {
    if (els.btnIncludeToc) syncToggleButton(els.btnIncludeToc, state.includeToc);
    if (els.btnCenterH1) syncToggleButton(els.btnCenterH1, state.centerH1);
    if (els.btnPageBreakH1) syncToggleButton(els.btnPageBreakH1, state.pageBreakBeforeH1);
    if (els.btnThreeLine) syncToggleButton(els.btnThreeLine, state.threeLineTable);
    if (els.btnRepeatHeader) syncToggleButton(els.btnRepeatHeader, state.repeatTableHeader);
    if (els.btnIndent) syncToggleButton(els.btnIndent, state.firstLineIndent);
    if (els.btnPageNumber) syncToggleButton(els.btnPageNumber, state.pageNumber);
    if (els.btnDiffFirstPage) syncToggleButton(els.btnDiffFirstPage, state.differentFirstPage);
    if (els.btnStripThinking) syncToggleButton(els.btnStripThinking, state.stripThinking);
    if (els.btnStripCitations) syncToggleButton(els.btnStripCitations, state.stripCitations);
    if (els.btnStripWatermark) syncToggleButton(els.btnStripWatermark, state.stripWatermark);
    if (els.pageNumStylePanel) els.pageNumStylePanel.hidden = !state.pageNumber;
    if (els.quickThreeLineBtn) syncToggleButton(els.quickThreeLineBtn, state.threeLineTable);
    if (els.quickIndentBtn) syncToggleButton(els.quickIndentBtn, state.firstLineIndent);
  }

  function syncPageLayoutControls() {
    const isCustomPara = state.paragraphSpacing === 'custom';
    if (els.customParaPanel) {
      els.customParaPanel.hidden = !isCustomPara;
    }
    const unit = state.paragraphSpacingCustom.unit === 'lines' ? 'lines' : 'pt';
    const unitLabel = unit === 'lines' ? '行' : '磅';
    const step = unit === 'lines' ? '0.1' : '0.5';
    const max = unit === 'lines' ? '6' : '72';
    els.paraUnitBtns.forEach((btn) => {
      const active = btn.dataset.paraUnit === unit;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    els.paraUnitLabels.forEach((el) => {
      el.textContent = unitLabel;
    });
    if (els.optParaBefore) {
      els.optParaBefore.step = step;
      els.optParaBefore.max = max;
      if (document.activeElement !== els.optParaBefore) {
        els.optParaBefore.value = String(state.paragraphSpacingCustom.before);
      }
    }
    if (els.optParaAfter) {
      els.optParaAfter.step = step;
      els.optParaAfter.max = max;
      if (document.activeElement !== els.optParaAfter) {
        els.optParaAfter.value = String(state.paragraphSpacingCustom.after);
      }
    }
    els.headerAlignBtns.forEach((btn) => {
      const active = btn.dataset.headerAlign === state.headerAlign;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    els.bodyAlignBtns.forEach((btn) => {
      const active = btn.dataset.bodyAlign === state.bodyAlign;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    els.quoteStyleBtns.forEach((btn) => {
      const active = btn.dataset.quoteStyle === state.quoteStyle;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    els.pageNumStyleBtns.forEach((btn) => {
      const active = btn.dataset.pagenumStyle === state.pageNumberStyle;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    els.orientationBtns.forEach((btn) => {
      const active = btn.dataset.orientation === state.pageOrientation;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (els.customMarginPanel) {
      els.customMarginPanel.hidden = state.pageMargins !== 'custom';
    }
    const marginInputs = [
      [els.optMarginTop, state.pageMarginsCustom.top],
      [els.optMarginBottom, state.pageMarginsCustom.bottom],
      [els.optMarginLeft, state.pageMarginsCustom.left],
      [els.optMarginRight, state.pageMarginsCustom.right],
    ];
    for (const [inputEl, val] of marginInputs) {
      if (inputEl && document.activeElement !== inputEl) {
        inputEl.value = String(val);
      }
    }
    if (els.optHeaderText && els.optHeaderText.value !== state.headerText) {
      els.optHeaderText.value = state.headerText;
    }
    if (els.optFooterText && els.optFooterText.value !== state.footerText) {
      els.optFooterText.value = state.footerText;
    }
    if (els.optWatermarkText && els.optWatermarkText.value !== state.watermarkText) {
      els.optWatermarkText.value = state.watermarkText;
    }
    const wmTrimmed = state.watermarkText.trim();
    if (els.btnClearWatermark) {
      els.btnClearWatermark.hidden = wmTrimmed.length === 0;
    }
    els.wmPresetBtns.forEach((btn) => {
      const active = wmTrimmed.length > 0 && btn.dataset.wmPreset === wmTrimmed;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function syncComboTriggers() {
    const sizeText = getFontSizeDisplay(state.fontSize);
    const spacingText = getLineSpacingDisplay(state.lineSpacing);
    const theme = resolveColorTheme(state.colorTheme);
    const headingRes = getCurrentHeadingSizesResolved(state);
    if (els.comboFontFamilyVal) els.comboFontFamilyVal.textContent = state.fontFamily;
    if (els.comboEnFontVal) {
      els.comboEnFontVal.textContent = state.enFontOverride === 'auto' ? '自动搭配' : state.enFontOverride;
    }
    if (els.comboHeadingFontVal) {
      els.comboHeadingFontVal.textContent = state.headingFont === 'auto' ? '跟随正文' : state.headingFont;
    }
    if (els.comboHeadingSizeModeVal) {
      els.comboHeadingSizeModeVal.textContent =
        headingRes.mode === 'custom' ? '自定义字号' : headingRes.label;
    }
    if (els.comboH1SizeVal) els.comboH1SizeVal.textContent = formatWordSizeShort(headingRes.top3.h1);
    if (els.comboH1Size) {
      els.comboH1Size.title = `一级标题 H1：${getFontSizeDisplay(headingRes.top3.h1)}（点击精确修改）`;
    }
    if (els.comboH2SizeVal) els.comboH2SizeVal.textContent = formatWordSizeShort(headingRes.top3.h2);
    if (els.comboH2Size) {
      els.comboH2Size.title = `二级标题 H2：${getFontSizeDisplay(headingRes.top3.h2)}（点击精确修改）`;
    }
    if (els.comboH3SizeVal) els.comboH3SizeVal.textContent = formatWordSizeShort(headingRes.top3.h3);
    if (els.comboH3Size) {
      els.comboH3Size.title = `三级标题 H3：${getFontSizeDisplay(headingRes.top3.h3)}（点击精确修改）`;
    }
    const numDef = SHARED_HEADING_NUMBERINGS[state.headingNumbering] || SHARED_HEADING_NUMBERINGS.none;
    if (els.comboHeadingNumberingVal) els.comboHeadingNumberingVal.textContent = numDef.label;
    if (els.comboTableFontSizeVal) {
      els.comboTableFontSizeVal.textContent = getFontSizeDisplay(state.tableFontSize);
    }
    const paperDef = SHARED_PAPER_SIZES[state.paperSize] || SHARED_PAPER_SIZES.a4;
    if (els.comboPaperSizeVal) els.comboPaperSizeVal.textContent = paperDef.label;
    if (els.comboFontSizeVal) els.comboFontSizeVal.textContent = sizeText;
    if (els.comboLineSpacingVal) els.comboLineSpacingVal.textContent = spacingText;
    if (els.comboColorThemeVal) {
      els.comboColorThemeVal.textContent = theme.label;
    }
    if (els.comboColorDot) els.comboColorDot.style.setProperty('--swatch-color', theme.swatch);
    const codeDef = SHARED_CODE_THEMES[state.codeTheme] || SHARED_CODE_THEMES.light;
    if (els.comboCodeThemeVal) els.comboCodeThemeVal.textContent = codeDef.label;
    if (els.comboCodeDot) els.comboCodeDot.style.setProperty('--swatch-color', codeDef.swatch);
    if (els.quickFontVal) els.quickFontVal.textContent = state.fontFamily;
    if (els.quickSizeVal) els.quickSizeVal.textContent = sizeText;
    if (els.quickSpacingVal) els.quickSpacingVal.textContent = spacingText;
    const paraDef = resolveParagraphSpacing(
      state.paragraphSpacing,
      state.paragraphSpacingCustom,
      'standard',
      Number(state.fontSize)
    );
    if (els.comboParaSpacingVal) els.comboParaSpacingVal.textContent = paraDef.shortLabel;
    const marginDef = resolvePageMargins(state.pageMargins, state.pageMarginsCustom);
    if (els.comboPageMarginsVal) els.comboPageMarginsVal.textContent = marginDef.shortLabel;
  }

  function syncPresetSlider(instant = false) {
    const slider = els.presetSlider;
    const group = els.presetGroup;
    if (!slider || !group) return;
    const activeBtn = els.presetBtns.find((b) => b.classList.contains('is-active'));
    if (!activeBtn || activeBtn.offsetWidth === 0) return;
    if (instant) {
      slider.style.transition = 'none';
    }
    slider.style.width = `${activeBtn.offsetWidth}px`;
    slider.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
    group.classList.add('has-slider');
    slider.classList.add('is-ready');
    if (instant) {
      void slider.offsetWidth;
      slider.style.transition = '';
    }
  }

  function syncAllControls() {
    syncPresetSlider();
    syncComboTriggers();
    syncPageLayoutControls();
    syncAllToggles();
  }

  function applySavedCustomPreset(item) {
    if (!item || !item.style) return;
    state.activeCustomPresetName = item.name || '';
    applyStyleObjectToState(state, item.style, item.clean || null);
    syncPresetButtons();
    renderSavedPresetsBar();
    syncAllControls();
    preview.schedulePreviewUpdate(true);
    feedback.showToast(`已套用我的模板：${item.name}`);
  }

  function renderSavedPresetsBar() {
    if (!els.savedPresetsBar || !els.savedPresetsList) return;
    const list = loadCustomPresets();
    els.savedPresetsBar.hidden = list.length === 0;
    els.savedPresetsList.innerHTML = '';
    list.forEach((item, idx) => {
      const chip = document.createElement('span');
      chip.className = 'saved-preset-chip';
      if (state.activeCustomPresetName && state.activeCustomPresetName === item.name) {
        chip.classList.add('is-active');
      }
      chip.role = 'button';
      chip.tabIndex = 0;
      chip.title = `点击一键套用「${item.name}」`;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = item.name;
      chip.appendChild(nameSpan);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'saved-preset-del';
      delBtn.textContent = '×';
      delBtn.title = '删除该模板';
      delBtn.setAttribute('aria-label', `删除模板 ${item.name}`);
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.activeCustomPresetName === item.name) {
          state.activeCustomPresetName = '';
        }
        const next = loadCustomPresets().filter((_, i) => i !== idx);
        saveCustomPresets(next);
        renderSavedPresetsBar();
        feedback.showToast(`已删除模板：${item.name}`);
      });
      chip.appendChild(delBtn);

      chip.addEventListener('click', () => applySavedCustomPreset(item));
      chip.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          applySavedCustomPreset(item);
        }
      });
      els.savedPresetsList.appendChild(chip);
    });
  }

  function syncPresetButtons() {
    els.presetBtns.forEach((btn) => {
      const active = btn.dataset.preset === state.preset;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function applyPreset(presetKey, { clearActiveCustom = true } = {}) {
    const prevNumbering = state.headingNumbering;
    if (clearActiveCustom && state.activeCustomPresetName) {
      state.activeCustomPresetName = '';
      renderSavedPresetsBar();
    }
    applyPresetDefaultsToState(state, presetKey);
    syncPresetButtons();
    syncAllControls();
    if (prevNumbering !== state.headingNumbering && els.input.value.trim()) {
      preview.schedulePreviewUpdate(true, false);
    } else {
      preview.updatePreviewStyles();
    }
  }

  function setInspectorTab(tabKey) {
    els.inspectorTabs.forEach((btn) => {
      const active = btn.dataset.inspectorTab === tabKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    els.inspectorPanels.forEach((panel) => {
      panel.hidden = panel.dataset.inspectorPanel !== tabKey;
    });
    onCloseCombo?.(false);
  }

  function setInspectorOpen(isOpen) {
    if (!els.studioBody) return;
    els.studioBody.classList.toggle('is-inspector-collapsed', !isOpen);
    [els.btnInspectorToggle, els.btnMobileInspectorToggle].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle('is-toggled', isOpen);
      btn.setAttribute('aria-pressed', String(isOpen));
    });
    if (els.inspectorBackdrop) {
      els.inspectorBackdrop.hidden = !(isOpen && window.innerWidth <= 1160);
    }
    onCloseCombo?.(false);
  }

  return {
    syncAllToggles,
    syncPageLayoutControls,
    syncComboTriggers,
    syncPresetSlider,
    syncPresetButtons,
    syncAllControls,
    renderSavedPresetsBar,
    applyPreset,
    setInspectorTab,
    setInspectorOpen,
  };
}
