/**
 * 轻量反馈与通用 UI 辅助（Toast、移动端视图切换、撤销条、示范态与文件名同步）
 */

import { getCleanOptions, getStyleOptions } from '../state.js';

export function createFeedbackController({ state, els }) {
  let toastTimer = null;

  function showToast(message, durationMs = 2400) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, durationMs);
  }

  function setMobileView(target) {
    if (!els.workspace) return;
    els.workspace.dataset.mobileView = target;
    els.mobileTabs.forEach((t) => {
      const active = t.dataset.tab === target;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
  }

  function showUndoNotice(label, snapshot) {
    state.lastUndoSnapshot = snapshot;
    if (els.undoBarText) els.undoBarText.textContent = label;
    if (els.undoBar) els.undoBar.hidden = false;
  }

  function clearUndoNotice() {
    state.lastUndoSnapshot = null;
    if (els.undoBar) els.undoBar.hidden = true;
  }

  function setDemoMode(isDemo) {
    state.isDemoContent = isDemo;
    if (els.demoHintBar) els.demoHintBar.hidden = !isDemo;
  }

  function syncFilenameTooltip() {
    if (!els.optFilename) return;
    const val = els.optFilename.value.trim();
    els.optFilename.title = val ? `${val}.docx（点击修改导出文件名）` : '点击修改导出文件名';
    if (els.mobileFilenameInput && els.mobileFilenameInput.value !== els.optFilename.value) {
      els.mobileFilenameInput.value = els.optFilename.value;
    }
  }

  function setFilenameValue(val, { isAuto = false } = {}) {
    const safe = String(val || '').slice(0, 80);
    state.isAutoFilename = isAuto;
    if (els.optFilename) els.optFilename.value = safe;
    if (els.mobileFilenameInput) els.mobileFilenameInput.value = safe;
    syncFilenameTooltip();
  }

  function captureFullUndoSnapshot() {
    return {
      markdown: els.input.value,
      filename: els.optFilename.value,
      isAutoFilename: state.isAutoFilename,
      style: getStyleOptions(state),
      clean: getCleanOptions(state),
    };
  }

  return {
    showToast,
    setMobileView,
    showUndoNotice,
    clearUndoNotice,
    setDemoMode,
    syncFilenameTooltip,
    setFilenameValue,
    captureFullUndoSnapshot,
  };
}
