/**
 * 可搜索下拉浮层控制器（Word 字体 / 字号 / 行距 / 配色 / 边距 / 段距等共用）
 */

export function createComboController({ state, els, comboConfigs, onSelected, onBeforeOpen }) {
  const comboState = {
    activeKey: null,
    activeTrigger: null,
    flatItems: [],
    focusIndex: -1,
  };

  function closeCombo(restoreFocus = false) {
    if (!comboState.activeKey) return;
    const trigger = comboState.activeTrigger || comboConfigs[comboState.activeKey]?.trigger();
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
    els.comboPopover.hidden = true;
    comboState.activeKey = null;
    comboState.activeTrigger = null;
    comboState.flatItems = [];
    comboState.focusIndex = -1;
    if (restoreFocus && trigger) trigger.focus();
  }

  function selectComboItem(value) {
    const activeKey = comboState.activeKey;
    const cfg = comboConfigs[activeKey];
    if (!cfg) return;
    cfg.setValue(value);
    onSelected?.(activeKey);
    closeCombo(true);
    if (activeKey === 'paragraphSpacing' && state.paragraphSpacing === 'custom' && els.optParaAfter) {
      els.optParaAfter.focus();
      els.optParaAfter.select();
    } else if (activeKey === 'pageMargins' && state.pageMargins === 'custom' && els.optMarginTop) {
      els.optMarginTop.focus();
      els.optMarginTop.select();
    }
  }

  function updateComboFocusHighlight() {
    const buttons = els.comboList.querySelectorAll('.combo-option');
    buttons.forEach((btn, idx) => {
      const active = idx === comboState.focusIndex;
      btn.classList.toggle('is-focused', active);
      if (active) btn.scrollIntoView({ block: 'nearest' });
    });
  }

  function renderComboList(query = '') {
    const cfg = comboConfigs[comboState.activeKey];
    if (!cfg) return;

    const q = query.trim().toLowerCase();
    const currentVal = cfg.getValue();
    const matched = cfg.items.filter((item) => {
      if (!q) return true;
      const hay = `${item.label} ${item.value} ${item.meta || ''} ${item.keywords || ''}`.toLowerCase();
      return hay.includes(q);
    });

    const customItem = q ? cfg.parseCustom(query) : null;
    els.comboList.innerHTML = '';
    comboState.flatItems = [];

    const appendOption = (item) => {
      const idx = comboState.flatItems.length;
      comboState.flatItems.push(item);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'combo-option';
      btn.setAttribute('role', 'option');
      const isSelected = String(item.value) === String(currentVal);
      if (isSelected) btn.classList.add('is-selected');
      btn.setAttribute('aria-selected', String(isSelected));
      btn.dataset.comboIdx = String(idx);

      const leadWrap = document.createElement('span');
      leadWrap.className = 'combo-option-lead';

      if (item.swatch) {
        const dot = document.createElement('span');
        dot.className = 'color-swatch-dot';
        dot.style.setProperty('--swatch-color', item.swatch);
        leadWrap.appendChild(dot);
      }

      const mainSpan = document.createElement('span');
      mainSpan.className = 'combo-option-main';
      mainSpan.textContent = item.label;
      if (cfg.previewFont && item.stack) {
        mainSpan.style.fontFamily = item.stack;
      }
      leadWrap.appendChild(mainSpan);
      btn.appendChild(leadWrap);

      if (item.meta) {
        const metaSpan = document.createElement('span');
        metaSpan.className = 'combo-option-meta';
        metaSpan.textContent = item.meta;
        btn.appendChild(metaSpan);
      }

      btn.addEventListener('click', () => selectComboItem(item.value));
      els.comboList.appendChild(btn);
    };

    if (customItem) {
      const grp = document.createElement('div');
      grp.className = 'combo-group-label';
      grp.textContent = '按回车直接应用自定义值';
      els.comboList.appendChild(grp);
      appendOption(customItem);
    }

    let lastGroup = '';
    matched.forEach((item) => {
      if (item.group && item.group !== lastGroup) {
        lastGroup = item.group;
        const grp = document.createElement('div');
        grp.className = 'combo-group-label';
        grp.textContent = item.group;
        els.comboList.appendChild(grp);
      }
      appendOption(item);
    });

    if (comboState.flatItems.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'combo-empty';
      empty.textContent = '未找到匹配项，可尝试换个关键词或直接输入标准数值';
      els.comboList.appendChild(empty);
      comboState.focusIndex = -1;
      return;
    }

    const selectedIdx = comboState.flatItems.findIndex((i) => String(i.value) === String(currentVal));
    comboState.focusIndex = q ? 0 : selectedIdx >= 0 ? selectedIdx : 0;
    updateComboFocusHighlight();
  }

  function positionComboPopover(trigger) {
    const rect = trigger.getBoundingClientRect();
    const popWidth = Math.min(304, window.innerWidth - 24);
    els.comboPopover.style.width = `${popWidth}px`;
    const preferredLeft = rect.right > window.innerWidth * 0.65 ? rect.right - popWidth : rect.left;
    const left = Math.max(12, Math.min(preferredLeft, window.innerWidth - popWidth - 12));
    const maxPopH = Math.min(370, window.innerHeight - 32);
    const top = Math.min(rect.bottom + 6, window.innerHeight - maxPopH - 12);
    els.comboPopover.style.left = `${left}px`;
    els.comboPopover.style.top = `${Math.max(12, top)}px`;
  }

  function openCombo(key, anchorEl = null) {
    const cfg = comboConfigs[key];
    const trigger = anchorEl || cfg?.trigger();
    if (comboState.activeKey === key && comboState.activeTrigger === trigger) {
      closeCombo(false);
      return;
    }
    closeCombo(false);
    onBeforeOpen?.();
    if (!cfg || !trigger) return;

    comboState.activeKey = key;
    comboState.activeTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    els.comboSearchInput.value = '';
    els.comboSearchInput.placeholder = cfg.placeholder;
    els.comboPopover.hidden = false;
    positionComboPopover(trigger);
    renderComboList('');
    els.comboSearchInput.focus();
  }

  function isOpen() {
    return Boolean(comboState.activeKey);
  }

  function repositionIfOpen() {
    if (!comboState.activeKey) return;
    const trigger = comboState.activeTrigger || comboConfigs[comboState.activeKey]?.trigger();
    if (trigger) positionComboPopover(trigger);
  }

  function handleSearchKeydown(e) {
    if (!comboState.activeKey) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (comboState.flatItems.length > 0) {
        comboState.focusIndex = (comboState.focusIndex + 1) % comboState.flatItems.length;
        updateComboFocusHighlight();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (comboState.flatItems.length > 0) {
        comboState.focusIndex =
          (comboState.focusIndex - 1 + comboState.flatItems.length) % comboState.flatItems.length;
        updateComboFocusHighlight();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = comboState.flatItems[comboState.focusIndex];
      if (chosen) selectComboItem(chosen.value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeCombo(true);
    }
  }

  return {
    openCombo,
    closeCombo,
    renderComboList,
    repositionIfOpen,
    handleSearchKeydown,
    isOpen,
  };
}
