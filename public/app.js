/**
 * 前端工作台装配入口（零框架原生 ESM，组装 public/js/* 各分层控制器并初始化草稿与偏好）
 */

import { TEST_SAMPLES } from '/samples.js';
import { IS_IN_APP_BROWSER, SAMPLE_ORDER, collectDomElements } from '/js/dom.js';
import { createAppState } from '/js/state.js';
import { buildComboConfigs } from '/js/options.js';
import {
  clearDraftOnly,
  restoreDraftFromStorage,
  restoreStylePrefsFromStorage,
  saveDraftToStorage,
} from '/js/storage.js';
import { createPreviewController } from '/js/preview.js';
import { createExporter } from '/js/exporter.js';
import { createFileLoader } from '/js/file-loader.js';
import { createFeedbackController } from '/js/ui/feedback.js';
import { createInspectorController } from '/js/ui/inspector.js';
import { createComboController } from '/js/ui/combobox.js';
import { createSearchController } from '/js/ui/search.js';
import { createPopoverController } from '/js/ui/popovers.js';
import { bindEditorEvents } from '/js/events/editor-events.js';
import { bindInspectorEvents } from '/js/events/inspector-events.js';

const els = collectDomElements();
const state = createAppState();
const feedback = createFeedbackController({ state, els });

const persistDraft = () =>
  saveDraftToStorage(state, {
    markdown: els.input.value,
    filename: els.optFilename.value,
    onOversize: (msg) => feedback.showToast(msg, 4000),
  });

let exporter;
let popovers;
let combo;
let inspector;

const preview = createPreviewController({
  state,
  els,
  onPersistDraft: persistDraft,
  onExportDisabledChange: (disabled) => exporter?.setExportButtonsDisabled(disabled),
  onCloseCleanedDetail: () => popovers?.closeCleanedDetailPopover(),
});

popovers = createPopoverController({
  state,
  els,
  onCloseCombo: (restoreFocus) => combo?.closeCombo(restoreFocus),
});

exporter = createExporter({
  state,
  els,
  feedback,
  preview,
  onCloseExportPopover: () => popovers.closeExportPopover(),
});

inspector = createInspectorController({
  state,
  els,
  feedback,
  preview,
  onCloseCombo: (restoreFocus) => combo?.closeCombo(restoreFocus),
});

combo = createComboController({
  state,
  els,
  comboConfigs: buildComboConfigs(state, els),
  onBeforeOpen: () => {
    popovers.closeExportPopover();
    popovers.closeHelpPopover();
  },
  onSelected: (activeKey) => {
    inspector.syncComboTriggers();
    inspector.syncPageLayoutControls();
    if (activeKey === 'headingNumbering') {
      preview.schedulePreviewUpdate(true);
    } else {
      preview.updatePreviewStyles();
      persistDraft();
    }
  },
});

const search = createSearchController({ els });

const loadLocalFile = createFileLoader({
  state,
  els,
  feedback,
  onLoaded: () => preview.schedulePreviewUpdate(true),
});

function loadSampleByKey(key, { silent = false, asDemo = true, recordUndo = false } = {}) {
  if (!key || !TEST_SAMPLES[key]) return;
  if (recordUndo && !state.isDemoContent && els.input.value.trim()) {
    feedback.showUndoNotice('已切换示范样例，刚才的正文与排版可一键恢复', feedback.captureFullUndoSnapshot());
  } else if (!recordUndo) {
    feedback.clearUndoNotice();
  }
  const sample = TEST_SAMPLES[key];
  state.sampleIndex = Math.max(0, SAMPLE_ORDER.indexOf(key));
  feedback.setDemoMode(asDemo);
  els.input.value = sample.content;
  feedback.setFilenameValue(sample.filename, { isAuto: true });
  els.richPasteBar.hidden = true;
  inspector.applyPreset(sample.recommendedPreset);
  preview.schedulePreviewUpdate(true, !asDemo);
  if (!silent) feedback.showToast(`已切换样例：${sample.label}`);
}

function clearEditor() {
  preview.cancelPendingRender();
  if (!state.isDemoContent && els.input.value.trim()) {
    feedback.showUndoNotice('已清空正文与草稿，误点了可一键恢复', feedback.captureFullUndoSnapshot());
  } else {
    feedback.clearUndoNotice();
  }
  feedback.setDemoMode(false);
  els.input.value = '';
  feedback.setFilenameValue('', { isAuto: true });
  els.richPasteBar.hidden = true;
  state.lastPasteFallback = null;
  clearDraftOnly();
  preview.schedulePreviewUpdate(true, false);
  els.input.focus();
}

// 绑定事件与图标初始化
if (window.lucide && typeof window.lucide.createIcons === 'function') {
  window.lucide.createIcons();
}

if (IS_IN_APP_BROWSER && els.inAppBanner) {
  els.inAppBanner.hidden = false;
}

inspector.setInspectorOpen(false);
inspector.applyPreset('general');

bindInspectorEvents({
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
});

bindEditorEvents({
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
});

inspector.renderSavedPresetsBar();

const restoredMarkdown = restoreDraftFromStorage(state, {
  applyPreset: inspector.applyPreset,
  setFilenameValue: feedback.setFilenameValue,
});

if (restoredMarkdown) {
  feedback.setDemoMode(false);
  els.input.value = restoredMarkdown;
  inspector.syncPresetButtons();
  inspector.syncAllControls();
  preview.updatePreviewStyles();
  els.statusText.textContent = '已恢复上次草稿';
  preview.schedulePreviewUpdate(true, false);
} else {
  const hasSavedPrefs = restoreStylePrefsFromStorage(state);
  if (hasSavedPrefs) {
    inspector.syncPresetButtons();
    inspector.syncAllControls();
    preview.updatePreviewStyles();
    const sample = TEST_SAMPLES.mathTable;
    state.sampleIndex = 0;
    feedback.setDemoMode(true);
    els.input.value = sample.content;
    feedback.setFilenameValue(sample.filename, { isAuto: true });
    preview.schedulePreviewUpdate(true, false);
  } else {
    loadSampleByKey('mathTable', { silent: true, asDemo: true });
  }
  if (window.innerWidth <= 900) {
    feedback.setMobileView('preview');
  }
}

requestAnimationFrame(() => inspector.syncPresetSlider(true));
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => inspector.syncPresetSlider(true));
}
if (typeof ResizeObserver === 'function' && els.presetGroup) {
  new ResizeObserver(() => inspector.syncPresetSlider(true)).observe(els.presetGroup);
}
