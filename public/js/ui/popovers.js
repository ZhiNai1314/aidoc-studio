/**
 * 浮层面板控制器（统一导出菜单、帮助与快捷工具、AI 净化明细）
 */

export function createPopoverController({ state, els, onCloseCombo }) {
  let activeExportTrigger = null;

  function closeExportPopover() {
    if (!els.exportPopover || els.exportPopover.hidden) return;
    els.exportPopover.hidden = true;
    if (activeExportTrigger) {
      activeExportTrigger.setAttribute('aria-expanded', 'false');
      activeExportTrigger = null;
    }
  }

  function closeHelpPopover() {
    if (!els.helpPopover || els.helpPopover.hidden) return;
    els.helpPopover.hidden = true;
    els.btnHelpToggle?.setAttribute('aria-expanded', 'false');
  }

  function closeCleanedDetailPopover() {
    if (!els.cleanedDetailPopover || els.cleanedDetailPopover.hidden) return;
    els.cleanedDetailPopover.hidden = true;
    els.btnCleanedDetail?.setAttribute('aria-expanded', 'false');
  }

  function toggleExportPopover(trigger, openUpward = false) {
    if (!els.exportPopover || !trigger || trigger.disabled) return;
    const isSameOpen = !els.exportPopover.hidden && activeExportTrigger === trigger;
    onCloseCombo?.(false);
    closeHelpPopover();
    if (isSameOpen) {
      closeExportPopover();
      return;
    }
    closeExportPopover();
    const rect = trigger.getBoundingClientRect();
    const popW = Math.min(244, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.right - popW, window.innerWidth - popW - 12));
    els.exportPopover.style.left = `${left}px`;
    els.exportPopover.hidden = false;
    const popH = els.exportPopover.offsetHeight || 168;
    const top = openUpward
      ? Math.max(12, rect.top - popH - 8)
      : Math.min(rect.bottom + 8, window.innerHeight - popH - 12);
    els.exportPopover.style.top = `${top}px`;
    trigger.setAttribute('aria-expanded', 'true');
    activeExportTrigger = trigger;
  }

  function toggleHelpPopover() {
    if (!els.helpPopover || !els.btnHelpToggle) return;
    const opening = els.helpPopover.hidden;
    onCloseCombo?.(false);
    closeExportPopover();
    if (!opening) {
      closeHelpPopover();
      return;
    }
    const rect = els.btnHelpToggle.getBoundingClientRect();
    const popW = Math.min(404, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.right - popW, window.innerWidth - popW - 12));
    els.helpPopover.style.left = `${left}px`;
    els.helpPopover.style.top = `${Math.max(12, rect.bottom + 8)}px`;
    els.helpPopover.hidden = false;
    els.btnHelpToggle.setAttribute('aria-expanded', 'true');
  }

  function toggleCleanedDetailPopover() {
    if (!els.cleanedDetailPopover || !els.btnCleanedDetail || !els.cleanedDetailList) return;
    const opening = els.cleanedDetailPopover.hidden;
    onCloseCombo?.(false);
    closeExportPopover();
    closeHelpPopover();
    if (!opening) {
      closeCleanedDetailPopover();
      return;
    }
    els.cleanedDetailList.innerHTML = '';
    const items = state.lastCleanDetails;
    if (!items || items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cleaned-detail-empty';
      empty.textContent = '暂无净化记录';
      els.cleanedDetailList.appendChild(empty);
    } else {
      items.forEach((it) => {
        const row = document.createElement('div');
        row.className = 'cleaned-detail-item';
        const tag = document.createElement('span');
        tag.className = `cleaned-detail-tag is-${it.type}`;
        tag.textContent = it.label;
        const snip = document.createElement('span');
        snip.className = 'cleaned-detail-snippet';
        snip.textContent = it.snippet;
        row.appendChild(tag);
        row.appendChild(snip);
        els.cleanedDetailList.appendChild(row);
      });
    }
    els.cleanedDetailPopover.hidden = false;
    const rect = els.btnCleanedDetail.getBoundingClientRect();
    const popW = Math.min(340, window.innerWidth - 24);
    const popH = els.cleanedDetailPopover.offsetHeight || 220;
    const left = Math.max(12, Math.min(rect.right - popW, window.innerWidth - popW - 12));
    const top = Math.max(12, rect.top - popH - 10);
    els.cleanedDetailPopover.style.left = `${left}px`;
    els.cleanedDetailPopover.style.top = `${top}px`;
    els.btnCleanedDetail.setAttribute('aria-expanded', 'true');
  }

  function closeAllPopovers() {
    closeExportPopover();
    closeHelpPopover();
    closeCleanedDetailPopover();
  }

  return {
    closeExportPopover,
    toggleExportPopover,
    closeHelpPopover,
    toggleHelpPopover,
    closeCleanedDetailPopover,
    toggleCleanedDetailPopover,
    closeAllPopovers,
  };
}
