/**
 * 排版检查器、预设切换、ComboBox 触发、浮层工具与模板保存事件绑定
 */

import { SHARED_PAGE_NUMBER_STYLES, SHARED_QUOTE_STYLES } from '/shared/style/tokens.js';
import { resolvePageMargins, resolveParagraphSpacing } from '/shared/style/resolvers.js';
import { getCleanOptions, getStyleOptions } from '../state.js';
import {
  MAX_CUSTOM_PRESETS,
  clearAllLocalStorage,
  loadCustomPresets,
  saveCustomPresets,
} from '../storage.js';
import { markdownToPlainText } from '../exporter.js';

export function bindInspectorEvents({
  state,
  els,
  feedback,
  preview,
  inspector,
  combo,
  popovers,
  exporter,
  loadSampleByKey,
  persistDraft,
}) {
  const toggleInspector = () => {
    if (!els.studioBody) return;
    const currentlyOpen = !els.studioBody.classList.contains('is-inspector-collapsed');
    popovers.closeExportPopover();
    popovers.closeHelpPopover();
    inspector.setInspectorOpen(!currentlyOpen);
  };

  [els.btnInspectorToggle, els.btnMobileInspectorToggle].forEach((btn) => {
    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleInspector();
    });
  });
  els.btnInspectorClose?.addEventListener('click', () => inspector.setInspectorOpen(false));
  els.inspectorBackdrop?.addEventListener('click', () => inspector.setInspectorOpen(false));
  els.inspectorTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.inspectorTab) inspector.setInspectorTab(btn.dataset.inspectorTab);
    });
  });

  // 保存个人常用模板
  els.btnSavePreset?.addEventListener('click', () => {
    if (!els.savePresetDrawer) return;
    const willOpen = els.savePresetDrawer.hidden;
    els.savePresetDrawer.hidden = !willOpen;
    if (willOpen && els.savePresetNameInput) {
      els.savePresetNameInput.value = '';
      els.savePresetNameInput.focus();
    }
  });
  els.btnSavePresetCancel?.addEventListener('click', () => {
    if (els.savePresetDrawer) els.savePresetDrawer.hidden = true;
  });

  const confirmSavePreset = () => {
    const name = (els.savePresetNameInput?.value || '').trim().slice(0, 16);
    if (!name) {
      feedback.showToast('请先输入一个简短的模板名称');
      els.savePresetNameInput?.focus();
      return;
    }
    const existing = loadCustomPresets();
    const isReplacingSame = existing.some((it) => it.name === name);
    const filtered = existing.filter((it) => it.name !== name);
    const evictedName =
      !isReplacingSame && filtered.length >= MAX_CUSTOM_PRESETS
        ? filtered[MAX_CUSTOM_PRESETS - 1]?.name
        : '';
    filtered.unshift({ name, style: getStyleOptions(state), clean: getCleanOptions(state) });
    const ok = saveCustomPresets(filtered.slice(0, MAX_CUSTOM_PRESETS));
    if (!ok) {
      feedback.showToast('当前浏览器隐私模式或存储受限，无法保存本机模板', 3800);
      return;
    }
    state.activeCustomPresetName = name;
    inspector.renderSavedPresetsBar();
    if (els.savePresetDrawer) els.savePresetDrawer.hidden = true;
    feedback.showToast(
      evictedName
        ? `已保存模板「${name}」（已达 ${MAX_CUSTOM_PRESETS} 个上限，最旧模板「${evictedName}」已自动移除）`
        : `已保存为个人模板「${name}」`,
      3500
    );
  };
  els.btnSavePresetConfirm?.addEventListener('click', confirmSavePreset);
  els.savePresetNameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmSavePreset();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (els.savePresetDrawer) els.savePresetDrawer.hidden = true;
    }
  });

  els.btnInspectorReset?.addEventListener('click', () => {
    const currentPreset = state.preset;
    const labelMap = { general: '日常办公', academic: '学术论文', official: '标准公文' };
    state.headerText = '';
    state.footerText = '';
    state.watermarkText = '';
    inspector.applyPreset(currentPreset);
    persistDraft();
    feedback.showToast(`已恢复「${labelMap[currentPreset] || '当前模板'}」的默认排版参数`);
  });

  // 统一组合导出按钮下拉菜单
  els.btnExportMenu?.addEventListener('click', (e) => {
    e.stopPropagation();
    popovers.toggleExportPopover(els.btnExportMenu, false);
  });
  els.btnMobileExportMenu?.addEventListener('click', (e) => {
    e.stopPropagation();
    popovers.toggleExportPopover(els.btnMobileExportMenu, true);
  });
  els.btnExportWordMenu?.addEventListener('click', () => {
    popovers.closeExportPopover();
    exporter.handleDownload();
  });

  // 帮助与实用快捷工具浮层
  els.btnHelpToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    popovers.toggleHelpPopover();
  });
  els.btnCopyPlainText?.addEventListener('click', () => {
    const raw = els.input.value;
    if (!raw.trim()) return;
    const processed = exporter.getProcessedMarkdownForExport(raw).replace(/<br>/g, ' ');
    exporter.copyTextSafe(markdownToPlainText(processed), '已复制无符号纯文本，可直接粘贴到微信 / 邮件');
    popovers.closeHelpPopover();
  });
  els.btnCopyCleanText?.addEventListener('click', () => {
    const raw = els.input.value;
    if (!raw.trim()) return;
    const processed = exporter.getProcessedMarkdownForExport(raw);
    exporter.copyTextSafe(processed, '已复制干净 Markdown，可直接粘贴到 Notion / 飞书 / 笔记');
    popovers.closeHelpPopover();
  });
  els.btnResetLayout?.addEventListener('click', () => {
    state.stripThinking = true;
    state.stripCitations = true;
    state.stripWatermark = true;
    state.headerText = '';
    state.footerText = '';
    state.watermarkText = '';
    state.paragraphSpacingCustom = { before: 0, after: 8, unit: 'pt' };
    state.pageMarginsCustom = { top: 2.54, bottom: 2.54, left: 3.18, right: 3.18 };
    inspector.applyPreset('general');
    preview.schedulePreviewUpdate(true);
    preview.applyPaperZoom(100);
    els.workspace?.style.setProperty('--split-left', '46%');
    persistDraft();
    popovers.closeHelpPopover();
    feedback.showToast('已恢复默认排版、页边距、100% 缩放与初始分栏');
  });

  els.btnClearStorage?.addEventListener('click', () => {
    if (!state.pendingClearStorageConfirm) {
      state.pendingClearStorageConfirm = true;
      const nameEl = els.btnClearStorage.querySelector('.help-tool-name');
      const descEl = els.btnClearStorage.querySelector('.help-tool-desc');
      if (nameEl) nameEl.textContent = '再点一次确认清除';
      if (descEl) descEl.textContent = '将清空草稿、偏好与全部我的模板';
      setTimeout(() => {
        state.pendingClearStorageConfirm = false;
        if (nameEl) nameEl.textContent = '清除本机草稿';
        if (descEl) descEl.textContent = '公用电脑用完不留痕迹';
      }, 4500);
      return;
    }
    state.pendingClearStorageConfirm = false;
    const nameEl = els.btnClearStorage.querySelector('.help-tool-name');
    const descEl = els.btnClearStorage.querySelector('.help-tool-desc');
    if (nameEl) nameEl.textContent = '清除本机草稿';
    if (descEl) descEl.textContent = '公用电脑用完不留痕迹';
    clearAllLocalStorage();
    state.activeCustomPresetName = '';
    inspector.renderSavedPresetsBar();
    feedback.clearUndoNotice();
    loadSampleByKey('mathTable', { silent: true, asDemo: true });
    els.statusText.textContent = '';
    popovers.closeHelpPopover();
    feedback.showToast('已彻底清除本机草稿、偏好与我的模板，不留痕迹');
  });

  els.btnCopyUrlBanner?.addEventListener('click', () => {
    exporter.copyTextSafe(window.location.href, '已复制网址，请粘贴到手机系统浏览器打开');
  });

  // 快捷模板一键套用
  els.presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      combo.closeCombo(false);
      const nextPreset = btn.dataset.preset;
      if (nextPreset === state.preset) return;
      if (!state.isDemoContent && els.input.value.trim()) {
        feedback.showUndoNotice(
          `已切换为「${btn.textContent?.trim() || nextPreset}」，原排版可撤销`,
          feedback.captureFullUndoSnapshot()
        );
      }
      inspector.applyPreset(nextPreset);
      persistDraft();
    });
  });

  // 净化明细浮层
  els.btnCleanedDetail?.addEventListener('click', (e) => {
    e.stopPropagation();
    popovers.toggleCleanedDetailPopover();
  });
  els.btnCloseCleanedDetail?.addEventListener('click', popovers.closeCleanedDetailPopover);

  // 全部可搜索下拉触发按钮
  const comboTriggerBindings = [
    [els.comboFontFamily, 'fontFamily'],
    [els.comboHeadingFont, 'headingFont'],
    [els.comboHeadingSizeMode, 'headingSizeMode'],
    [els.comboH1Size, 'headingH1Size'],
    [els.comboH2Size, 'headingH2Size'],
    [els.comboH3Size, 'headingH3Size'],
    [els.comboHeadingNumbering, 'headingNumbering'],
    [els.comboTableFontSize, 'tableFontSize'],
    [els.comboEnFont, 'enFontOverride'],
    [els.comboPaperSize, 'paperSize'],
    [els.comboFontSize, 'fontSize'],
    [els.comboLineSpacing, 'lineSpacing'],
    [els.comboColorTheme, 'colorTheme'],
    [els.comboCodeTheme, 'codeTheme'],
    [els.comboParaSpacing, 'paragraphSpacing'],
    [els.comboPageMargins, 'pageMargins'],
  ];
  for (const [el, key] of comboTriggerBindings) {
    el?.addEventListener('click', (e) => {
      e.stopPropagation();
      combo.openCombo(key);
    });
  }

  // 预览展台顶部悬浮快捷格式触发器
  els.quickFontBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    combo.openCombo('fontFamily', els.quickFontBtn);
  });
  els.quickSizeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    combo.openCombo('fontSize', els.quickSizeBtn);
  });
  els.quickSpacingBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    combo.openCombo('lineSpacing', els.quickSpacingBtn);
  });
  els.quickThreeLineBtn?.addEventListener('click', () => {
    state.threeLineTable = !state.threeLineTable;
    inspector.syncAllToggles();
    preview.updatePreviewStyles();
    persistDraft();
  });
  els.quickIndentBtn?.addEventListener('click', () => {
    state.firstLineIndent = !state.firstLineIndent;
    inspector.syncAllToggles();
    preview.updatePreviewStyles();
    persistDraft();
  });

  els.comboSearchInput?.addEventListener('input', () => {
    combo.renderComboList(els.comboSearchInput.value);
  });
  els.comboSearchInput?.addEventListener('keydown', combo.handleSearchKeydown);

  // 点击空白处收起浮层
  document.addEventListener('click', (e) => {
    if (
      combo.isOpen() &&
      !els.comboPopover.contains(e.target) &&
      !e.target.closest('.combo-trigger') &&
      !e.target.closest('.quick-chip') &&
      !e.target.closest('.advanced-more-btn')
    ) {
      combo.closeCombo(false);
    }
    if (
      els.helpPopover &&
      !els.helpPopover.hidden &&
      !els.helpPopover.contains(e.target) &&
      !e.target.closest('#btnHelpToggle')
    ) {
      popovers.closeHelpPopover();
    }
    if (
      els.exportPopover &&
      !els.exportPopover.hidden &&
      !els.exportPopover.contains(e.target) &&
      !e.target.closest('#btnExportMenu') &&
      !e.target.closest('#btnMobileExportMenu')
    ) {
      popovers.closeExportPopover();
    }
    if (
      els.cleanedDetailPopover &&
      !els.cleanedDetailPopover.hidden &&
      !els.cleanedDetailPopover.contains(e.target) &&
      !e.target.closest('#btnCleanedDetail')
    ) {
      popovers.closeCleanedDetailPopover();
    }
  });

  window.addEventListener('resize', () => {
    popovers.closeAllPopovers();
    inspector.syncPresetSlider(true);
    if (els.inspectorBackdrop && els.studioBody) {
      const open = !els.studioBody.classList.contains('is-inspector-collapsed');
      els.inspectorBackdrop.hidden = !(open && window.innerWidth <= 1160);
    }
    combo.repositionIfOpen();
  });

  // 自定义段距微调
  const applyCustomParaInputs = () => {
    const unit = state.paragraphSpacingCustom.unit === 'lines' ? 'lines' : 'pt';
    const rawBefore = els.optParaBefore?.value;
    const rawAfter = els.optParaAfter?.value;
    const resolved = resolveParagraphSpacing(
      'custom',
      {
        before: rawBefore === '' ? 0 : Number(rawBefore),
        after: rawAfter === '' ? 0 : Number(rawAfter),
        unit,
      },
      'standard',
      Number(state.fontSize)
    );
    state.paragraphSpacing = 'custom';
    state.paragraphSpacingCustom = {
      before: resolved.before,
      after: resolved.after,
      unit: resolved.unit,
    };
    inspector.syncComboTriggers();
    preview.updatePreviewStyles();
    persistDraft();
  };

  els.optParaBefore?.addEventListener('input', applyCustomParaInputs);
  els.optParaAfter?.addEventListener('input', applyCustomParaInputs);
  els.optParaBefore?.addEventListener('blur', inspector.syncPageLayoutControls);
  els.optParaAfter?.addEventListener('blur', inspector.syncPageLayoutControls);

  els.paraUnitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextUnit = btn.dataset.paraUnit === 'lines' ? 'lines' : 'pt';
      const prevUnit = state.paragraphSpacingCustom.unit === 'lines' ? 'lines' : 'pt';
      if (nextUnit === prevUnit) return;
      const ptPerLine = Math.max(8, Number(state.fontSize) || 12) * 1.3;
      const factor = nextUnit === 'lines' ? 1 / ptPerLine : ptPerLine;
      const converted = resolveParagraphSpacing(
        'custom',
        {
          before: state.paragraphSpacingCustom.before * factor,
          after: state.paragraphSpacingCustom.after * factor,
          unit: nextUnit,
        },
        'standard',
        Number(state.fontSize)
      );
      state.paragraphSpacing = 'custom';
      state.paragraphSpacingCustom = {
        before: converted.before,
        after: converted.after,
        unit: converted.unit,
      };
      inspector.syncComboTriggers();
      inspector.syncPageLayoutControls();
      preview.updatePreviewStyles();
      persistDraft();
    });
  });

  // 对齐、水印、引用、页码样式、纸张方向
  els.headerAlignBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.headerAlign;
      if (val !== 'left' && val !== 'center' && val !== 'right') return;
      state.headerAlign = val;
      inspector.syncPageLayoutControls();
      preview.updatePreviewStyles();
      persistDraft();
    });
  });

  els.wmPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const presetVal = (btn.dataset.wmPreset || '').slice(0, 24);
      state.watermarkText = state.watermarkText.trim() === presetVal ? '' : presetVal;
      inspector.syncPageLayoutControls();
      preview.updatePreviewStyles();
      persistDraft();
    });
  });

  els.btnClearWatermark?.addEventListener('click', () => {
    state.watermarkText = '';
    inspector.syncPageLayoutControls();
    preview.updatePreviewStyles();
    persistDraft();
    els.optWatermarkText?.focus();
  });

  els.bodyAlignBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bodyAlign = btn.dataset.bodyAlign === 'justify' ? 'justify' : 'left';
      inspector.syncPageLayoutControls();
      preview.updatePreviewStyles();
      persistDraft();
    });
  });

  els.quoteStyleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.quoteStyle;
      if (!Object.prototype.hasOwnProperty.call(SHARED_QUOTE_STYLES, val)) return;
      state.quoteStyle = val;
      inspector.syncPageLayoutControls();
      preview.updatePreviewStyles();
      persistDraft();
    });
  });

  els.pageNumStyleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const styleId = btn.dataset.pagenumStyle;
      if (!Object.prototype.hasOwnProperty.call(SHARED_PAGE_NUMBER_STYLES, styleId)) return;
      state.pageNumberStyle = styleId;
      inspector.syncPageLayoutControls();
      preview.updatePreviewStyles();
      persistDraft();
    });
  });

  els.orientationBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.pageOrientation = btn.dataset.orientation;
      inspector.syncPageLayoutControls();
      preview.updatePreviewStyles();
      persistDraft();
    });
  });

  // 自定义页边距
  const applyCustomMarginInputs = () => {
    const readVal = (el, fallback) => {
      const v = el?.value;
      if (v === '' || v == null) return fallback;
      const n = Number(v);
      return Number.isFinite(n) ? n : fallback;
    };
    const resolved = resolvePageMargins('custom', {
      top: readVal(els.optMarginTop, state.pageMarginsCustom.top),
      bottom: readVal(els.optMarginBottom, state.pageMarginsCustom.bottom),
      left: readVal(els.optMarginLeft, state.pageMarginsCustom.left),
      right: readVal(els.optMarginRight, state.pageMarginsCustom.right),
    });
    state.pageMargins = 'custom';
    state.pageMarginsCustom = { ...resolved.cm };
    inspector.syncComboTriggers();
    preview.updatePreviewStyles();
    persistDraft();
  };

  [els.optMarginTop, els.optMarginBottom, els.optMarginLeft, els.optMarginRight].forEach((el) => {
    el?.addEventListener('input', applyCustomMarginInputs);
    el?.addEventListener('blur', inspector.syncPageLayoutControls);
  });

  // 页眉 / 页脚 / 水印文本
  els.optHeaderText?.addEventListener('input', () => {
    state.headerText = els.optHeaderText.value.slice(0, 60);
    preview.updatePreviewStyles();
    persistDraft();
  });
  els.optFooterText?.addEventListener('input', () => {
    state.footerText = els.optFooterText.value.slice(0, 60);
    preview.updatePreviewStyles();
    persistDraft();
  });
  els.optWatermarkText?.addEventListener('input', () => {
    state.watermarkText = els.optWatermarkText.value.slice(0, 24);
    inspector.syncPageLayoutControls();
    preview.updatePreviewStyles();
    persistDraft();
  });

  // 样式开关
  const styleToggleBindings = [
    [els.btnIncludeToc, 'includeToc', true],
    [els.btnCenterH1, 'centerH1', true],
    [els.btnPageBreakH1, 'pageBreakBeforeH1', true],
    [els.btnThreeLine, 'threeLineTable', true],
    [els.btnRepeatHeader, 'repeatTableHeader', false],
    [els.btnIndent, 'firstLineIndent', true],
    [els.btnPageNumber, 'pageNumber', true],
    [els.btnDiffFirstPage, 'differentFirstPage', true],
  ];
  for (const [el, prop, needPreviewStyle] of styleToggleBindings) {
    el?.addEventListener('click', () => {
      state[prop] = !state[prop];
      inspector.syncAllToggles();
      if (needPreviewStyle) preview.updatePreviewStyles();
      persistDraft();
    });
  }

  // AI 净化开关
  const cleanToggleBindings = [
    [els.btnStripThinking, 'stripThinking'],
    [els.btnStripCitations, 'stripCitations'],
    [els.btnStripWatermark, 'stripWatermark'],
  ];
  for (const [el, prop] of cleanToggleBindings) {
    el?.addEventListener('click', () => {
      state[prop] = !state[prop];
      inspector.syncAllToggles();
      preview.schedulePreviewUpdate(true);
    });
  }
}
