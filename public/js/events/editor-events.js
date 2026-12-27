/**
 * 编辑器、粘贴还原、拖拽上传、查找、快捷键、分栏拖拽、双向滚动与缩放事件绑定
 */

import { convertHtmlToMarkdown, shouldConvertHtmlPaste } from '/html-to-md.js';
import { TEST_SAMPLES } from '/samples.js';
import { IS_TOUCH_MOBILE, SAMPLE_FILENAMES, SAMPLE_ORDER, ZOOM_STEPS } from '../dom.js';
import { applyStyleObjectToState } from '../state.js';

export function bindEditorEvents({
  state,
  els,
  feedback,
  preview,
  inspector,
  combo,
  search,
  popovers,
  exporter,
  loadLocalFile,
  loadSampleByKey,
  clearEditor,
  persistDraft,
}) {
  // 撤销清空/换样例/粘贴/切预设（连同排版参数一并恢复）
  els.btnUndoAction?.addEventListener('click', () => {
    if (!state.lastUndoSnapshot) return;
    const { markdown, filename, isAutoFilename, style, clean } = state.lastUndoSnapshot;
    feedback.clearUndoNotice();
    feedback.setDemoMode(false);
    if (style) {
      applyStyleObjectToState(state, style, clean || null);
      inspector.syncPresetButtons();
      inspector.syncAllControls();
    }
    els.input.value = markdown;
    feedback.setFilenameValue(filename, { isAuto: Boolean(isAutoFilename) });
    preview.schedulePreviewUpdate(true);
    feedback.showToast('已恢复刚才的内容与排版');
  });

  // 导出文件名同步
  els.optFilename.addEventListener('input', () => {
    if (state.isDemoContent) feedback.setDemoMode(false);
    state.isAutoFilename = !els.optFilename.value.trim();
    feedback.syncFilenameTooltip();
    persistDraft();
  });
  els.optFilename.addEventListener('blur', () => {
    els.optFilename.scrollLeft = 0;
  });
  els.mobileFilenameInput?.addEventListener('input', () => {
    if (state.isDemoContent) feedback.setDemoMode(false);
    feedback.setFilenameValue(els.mobileFilenameInput.value, {
      isAuto: !els.mobileFilenameInput.value.trim(),
    });
    persistDraft();
  });

  // 一键循环换样例
  els.btnCycleSample.addEventListener('click', () => {
    const nextIdx = (state.sampleIndex + 1) % SAMPLE_ORDER.length;
    loadSampleByKey(SAMPLE_ORDER[nextIdx], { asDemo: true, recordUndo: true });
  });

  // 空态快捷样例点击
  document.addEventListener('click', (e) => {
    const sampleBtn = e.target.closest('[data-sample]');
    if (sampleBtn) {
      loadSampleByKey(sampleBtn.dataset.sample, { asDemo: true });
    }
  });

  // 原文快捷查找事件
  els.btnFindToggle?.addEventListener('click', () => {
    if (els.editorSearchBar?.hidden) search.openEditorSearch();
    else search.closeEditorSearch();
  });
  els.btnFindClose?.addEventListener('click', search.closeEditorSearch);
  els.btnFindNext?.addEventListener('click', () => search.jumpToSearchMatch(1, false));
  els.btnFindPrev?.addEventListener('click', () => search.jumpToSearchMatch(-1, false));
  els.editorSearchInput?.addEventListener('input', () => {
    search.computeSearchMatches(false);
  });
  els.editorSearchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      search.jumpToSearchMatch(e.shiftKey ? -1 : 1, true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      search.closeEditorSearch();
    }
  });

  // 全局快捷键：Escape 逐层关闭浮层、Ctrl/Cmd + Enter 导出 Word、编辑区内 Ctrl/Cmd + F 查找
  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      if (combo.isOpen()) {
        combo.closeCombo(true);
        return;
      }
      if (els.cleanedDetailPopover && !els.cleanedDetailPopover.hidden) {
        popovers.closeCleanedDetailPopover();
        return;
      }
      if (els.exportPopover && !els.exportPopover.hidden) {
        popovers.closeExportPopover();
        return;
      }
      if (els.helpPopover && !els.helpPopover.hidden) {
        popovers.closeHelpPopover();
        return;
      }
      if (els.editorSearchBar && !els.editorSearchBar.hidden) {
        search.closeEditorSearch();
        return;
      }
      if (!els.studioBody?.classList.contains('is-inspector-collapsed')) {
        inspector.setInspectorOpen(false);
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !els.btnDownload.disabled) {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT') return;
      e.preventDefault();
      exporter.handleDownload();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && document.activeElement === els.input) {
      e.preventDefault();
      search.openEditorSearch();
    }
  });

  // 移动端编辑/预览切换
  els.mobileTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      feedback.setMobileView(tab.dataset.tab);
    });
  });

  // 原文输入
  els.input.addEventListener('input', () => {
    const wasDemo = state.isDemoContent;
    if (wasDemo) feedback.setDemoMode(false);
    const curFn = els.optFilename.value.trim();
    if (!els.input.value.trim() && (state.isAutoFilename || SAMPLE_FILENAMES.has(curFn))) {
      feedback.setFilenameValue('', { isAuto: true });
    } else if (wasDemo || (state.isAutoFilename && SAMPLE_FILENAMES.has(curFn))) {
      const sampleContentMatch = Object.values(TEST_SAMPLES).some((s) => s.content === els.input.value);
      if (!sampleContentMatch) {
        feedback.setFilenameValue('', { isAuto: true });
      }
    }
    feedback.clearUndoNotice();
    els.richPasteBar.hidden = true;
    if (els.editorSearchBar && !els.editorSearchBar.hidden) search.computeSearchMatches(true);
    preview.schedulePreviewUpdate(false);
  });

  // 粘贴拦截：示范态直接整篇替换 + 支持网页划选 HTML 富文本还原
  els.input.addEventListener('paste', (event) => {
    const dt = event.clipboardData;
    if (!dt) return;
    const html = dt.getData('text/html');
    const plain = dt.getData('text/plain');
    const replacingDemo = state.isDemoContent;

    if (shouldConvertHtmlPaste(html, plain)) {
      const converted = convertHtmlToMarkdown(html);
      if (converted && converted.trim()) {
        event.preventDefault();
        feedback.setDemoMode(false);
        const before = replacingDemo ? '' : els.input.value.slice(0, els.input.selectionStart);
        const after = replacingDemo ? '' : els.input.value.slice(els.input.selectionEnd);

        state.lastPasteFallback = { before, after, plain };
        els.input.value = `${before}${converted}${after}`;
        if (replacingDemo || (state.isAutoFilename && SAMPLE_FILENAMES.has(els.optFilename.value.trim()))) {
          feedback.setFilenameValue('', { isAuto: true });
        }
        const cursorPos = before.length + converted.length;
        els.input.setSelectionRange(cursorPos, cursorPos);
        const hasImgPlaceholder = /!\[[^\]]*\]\(about:blank\)/.test(converted);
        if (els.richPasteText) {
          els.richPasteText.textContent = hasImgPlaceholder
            ? '已还原网页公式与表格（网页图片导出 Word 将保留文字占位，方便手动补图）'
            : '已自动从网页划选内容中还原公式与表格';
        }
        els.richPasteBar.hidden = false;
        feedback.clearUndoNotice();
        preview.schedulePreviewUpdate(true);
        feedback.showToast(
          IS_TOUCH_MOBILE() ? '已还原排版，点上方「Word 预览」查看效果' : '已还原网页公式与表格',
          2800
        );
        return;
      }
    }

    if (replacingDemo && plain) {
      event.preventDefault();
      feedback.setDemoMode(false);
      feedback.clearUndoNotice();
      els.input.value = plain;
      feedback.setFilenameValue('', { isAuto: true });
      els.richPasteBar.hidden = true;
      preview.schedulePreviewUpdate(true);
      feedback.showToast(IS_TOUCH_MOBILE() ? '已粘贴，点上方「Word 预览」查看效果' : '已替换为你的粘贴内容');
    }
  });

  els.btnUndoRichPaste.addEventListener('click', () => {
    if (!state.lastPasteFallback) return;
    const { before, after, plain } = state.lastPasteFallback;
    els.input.value = `${before}${plain}${after}`;
    els.richPasteBar.hidden = true;
    state.lastPasteFallback = null;
    preview.schedulePreviewUpdate(true);
    feedback.showToast('已恢复原始纯文本');
  });

  // 工具栏蓝色「粘贴」按钮
  const applyToolbarPaste = (text, { isRich = false, rawPlain = '' } = {}) => {
    const replacingDemo = state.isDemoContent || !els.input.value.trim();
    if (!replacingDemo) {
      feedback.showUndoNotice('已覆盖粘贴新内容，原稿件可一键撤销恢复', feedback.captureFullUndoSnapshot());
    } else {
      feedback.clearUndoNotice();
    }
    feedback.setDemoMode(false);
    els.input.value = text;
    if (replacingDemo || state.isAutoFilename || SAMPLE_FILENAMES.has(els.optFilename.value.trim())) {
      feedback.setFilenameValue('', { isAuto: true });
    }
    if (isRich) {
      state.lastPasteFallback = { before: '', after: '', plain: rawPlain };
      const hasImgPlaceholder = /!\[[^\]]*\]\(about:blank\)/.test(text);
      if (els.richPasteText) {
        els.richPasteText.textContent = hasImgPlaceholder
          ? '已还原网页公式与表格（网页图片导出 Word 将保留文字占位，方便手动补图）'
          : '已自动从网页划选内容中还原公式与表格';
      }
      els.richPasteBar.hidden = false;
    } else {
      state.lastPasteFallback = null;
      els.richPasteBar.hidden = true;
    }
    preview.schedulePreviewUpdate(true);
  };

  els.btnPaste.addEventListener('click', async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
        const items = await navigator.clipboard.read();
        let htmlText = '';
        let plainText = '';
        for (const item of items) {
          if (item.types.includes('text/html')) {
            htmlText = await (await item.getType('text/html')).text();
          }
          if (item.types.includes('text/plain')) {
            plainText = await (await item.getType('text/plain')).text();
          }
        }
        if (shouldConvertHtmlPaste(htmlText, plainText)) {
          const converted = convertHtmlToMarkdown(htmlText);
          if (converted && converted.trim()) {
            applyToolbarPaste(converted, { isRich: true, rawPlain: plainText });
            feedback.showToast('已粘贴并还原网页排版');
            return;
          }
        }
        if (plainText) {
          applyToolbarPaste(plainText);
          feedback.showToast('已粘贴剪贴板内容');
          return;
        }
      }

      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = await navigator.clipboard.readText();
        if (!text) {
          feedback.showToast('剪贴板为空');
          return;
        }
        applyToolbarPaste(text);
        feedback.showToast('已粘贴剪贴板内容');
        return;
      }

      els.input.focus();
      feedback.showToast(
        IS_TOUCH_MOBILE() ? '请长按下方空白处，点「粘贴」即可' : '请直接按 Ctrl+V 粘贴',
        3200
      );
    } catch {
      els.input.focus();
      feedback.showToast(
        IS_TOUCH_MOBILE()
          ? '手机浏览器限制了一键读取，请长按下方空白处点「粘贴」'
          : '浏览器未授予剪贴板权限，请直接按 Ctrl+V',
        3500
      );
    }
  });

  // 文件导入与拖拽
  els.btnUpload.addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', (e) => {
    loadLocalFile(e.target.files?.[0]);
    els.fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    els.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropzone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    els.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropzone.classList.remove('is-dragover');
    });
  });
  els.dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) loadLocalFile(file);
  });

  els.btnClear.addEventListener('click', clearEditor);

  // 左右栏可拖拽分栏比例
  if (els.splitResizer && els.workspace) {
    let dragging = false;
    const onMove = (e) => {
      if (!dragging) return;
      const rect = els.workspace.getBoundingClientRect();
      if (!rect.width) return;
      const minPct = Math.max(30, (320 / rect.width) * 100);
      const maxPct = Math.min(70, 100 - (360 / rect.width) * 100);
      const pct = Math.min(
        Math.max(minPct, maxPct),
        Math.max(minPct, ((e.clientX - rect.left) / rect.width) * 100)
      );
      els.workspace.style.setProperty('--split-left', `${pct.toFixed(1)}%`);
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      els.workspace.classList.remove('is-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    els.splitResizer.addEventListener('pointerdown', (e) => {
      dragging = true;
      els.workspace.classList.add('is-resizing');
      e.preventDefault();
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      window.addEventListener('blur', onUp);
    });
    els.splitResizer.addEventListener('dblclick', () => {
      els.workspace.style.setProperty('--split-left', '46%');
    });
  }

  // 左右编辑区与 A4 预览区双向比例联动滚动
  if (els.input && els.previewScroll) {
    let scrollSyncSource = null;
    let scrollUnlockTimer = null;
    const syncScrollRatio = (fromEl, toEl, sourceName) => {
      if (scrollSyncSource && scrollSyncSource !== sourceName) return;
      const fromMax = fromEl.scrollHeight - fromEl.clientHeight;
      const toMax = toEl.scrollHeight - toEl.clientHeight;
      if (fromMax <= 4 || toMax <= 4) return;
      scrollSyncSource = sourceName;
      const ratio = Math.max(0, Math.min(1, fromEl.scrollTop / fromMax));
      toEl.scrollTop = Math.round(ratio * toMax);
      clearTimeout(scrollUnlockTimer);
      scrollUnlockTimer = setTimeout(() => {
        scrollSyncSource = null;
      }, 90);
    };
    els.input.addEventListener('scroll', () => syncScrollRatio(els.input, els.previewScroll, 'editor'), {
      passive: true,
    });
    els.previewScroll.addEventListener(
      'scroll',
      () => syncScrollRatio(els.previewScroll, els.input, 'preview'),
      { passive: true }
    );
  }

  // 右侧 A4 纸张缩放控制
  els.btnZoomOut?.addEventListener('click', () => {
    const idx = ZOOM_STEPS.indexOf(state.paperZoom);
    const next = idx > 0 ? ZOOM_STEPS[idx - 1] : ZOOM_STEPS[0];
    preview.applyPaperZoom(next);
  });
  els.btnZoomIn?.addEventListener('click', () => {
    const idx = ZOOM_STEPS.indexOf(state.paperZoom);
    const next =
      idx >= 0 && idx < ZOOM_STEPS.length - 1 ? ZOOM_STEPS[idx + 1] : ZOOM_STEPS[ZOOM_STEPS.length - 1];
    preview.applyPaperZoom(next);
  });
  els.btnZoomReset?.addEventListener('click', () => preview.applyPaperZoom(100));

  // 导出按钮
  els.btnDownload.addEventListener('click', exporter.handleDownload);
  if (els.btnMobileDownload) els.btnMobileDownload.addEventListener('click', exporter.handleDownload);
  els.btnExportPdf.addEventListener('click', () => {
    popovers.closeExportPopover();
    exporter.handleExportPdf();
  });
  els.btnExportMd.addEventListener('click', () => {
    popovers.closeExportPopover();
    exporter.handleExportCleanedMarkdown();
  });
}
