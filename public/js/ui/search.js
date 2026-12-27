/**
 * 原文查找控制器（精确行号比例定位 + 预览区同步滚动）
 */

export function createSearchController({ els }) {
  const searchState = {
    matches: [],
    currentIndex: -1,
  };

  function computeSearchMatches(keepCurrentIndex = true) {
    const query = els.editorSearchInput?.value || '';
    if (!query) {
      searchState.matches = [];
      searchState.currentIndex = -1;
      if (els.editorSearchCount) els.editorSearchCount.textContent = '0 / 0';
      return;
    }
    const text = els.input.value.toLowerCase();
    const needle = query.toLowerCase();
    const hits = [];
    let pos = 0;
    while (pos <= text.length) {
      const found = text.indexOf(needle, pos);
      if (found === -1) break;
      hits.push({ start: found, end: found + query.length });
      pos = found + Math.max(1, query.length);
    }
    searchState.matches = hits;
    if (hits.length === 0) {
      searchState.currentIndex = -1;
      if (els.editorSearchCount) els.editorSearchCount.textContent = '0 / 0';
    } else {
      if (!keepCurrentIndex) {
        searchState.currentIndex = -1;
        if (els.editorSearchCount) els.editorSearchCount.textContent = `0 / ${hits.length}`;
        return;
      }
      if (searchState.currentIndex >= hits.length) {
        searchState.currentIndex = 0;
      }
      if (els.editorSearchCount) {
        const disp = searchState.currentIndex < 0 ? 0 : searchState.currentIndex + 1;
        els.editorSearchCount.textContent = `${disp} / ${hits.length}`;
      }
    }
  }

  function jumpToSearchMatch(step = 0, keepSearchFocus = false) {
    computeSearchMatches(true);
    const hits = searchState.matches;
    if (hits.length === 0) return;

    if (searchState.currentIndex < 0) {
      searchState.currentIndex = step < 0 ? hits.length - 1 : 0;
    } else if (step !== 0) {
      searchState.currentIndex = (searchState.currentIndex + step + hits.length) % hits.length;
    }
    const hit = hits[searchState.currentIndex];
    if (els.editorSearchCount) {
      els.editorSearchCount.textContent = `${searchState.currentIndex + 1} / ${hits.length}`;
    }

    const fullText = els.input.value;
    const totalLines = Math.max(1, fullText.split('\n').length);
    const hitLine = fullText.slice(0, hit.start).split('\n').length - 1;
    const lineRatio = hitLine / totalLines;
    els.input.focus();
    els.input.setSelectionRange(hit.start, hit.end);
    const maxScroll = Math.max(0, els.input.scrollHeight - els.input.clientHeight);
    els.input.scrollTop = Math.max(
      0,
      Math.min(maxScroll, lineRatio * els.input.scrollHeight - els.input.clientHeight * 0.3)
    );
    if (els.previewScroll && els.previewScroll.scrollHeight > els.previewScroll.clientHeight) {
      const previewMax = els.previewScroll.scrollHeight - els.previewScroll.clientHeight;
      els.previewScroll.scrollTop = Math.max(0, Math.min(previewMax, lineRatio * previewMax));
    }
    if (keepSearchFocus && els.editorSearchInput) {
      els.editorSearchInput.focus();
    }
  }

  function openEditorSearch() {
    if (!els.editorSearchBar) return;
    els.editorSearchBar.hidden = false;
    els.btnFindToggle?.classList.add('is-active-tool');
    const selected = els.input.value.slice(els.input.selectionStart, els.input.selectionEnd).trim();
    if (selected && selected.length <= 40 && !selected.includes('\n')) {
      els.editorSearchInput.value = selected;
    }
    computeSearchMatches();
    els.editorSearchInput.focus();
    els.editorSearchInput.select();
  }

  function closeEditorSearch() {
    if (!els.editorSearchBar) return;
    els.editorSearchBar.hidden = true;
    els.btnFindToggle?.classList.remove('is-active-tool');
    els.input.focus();
  }

  return {
    computeSearchMatches,
    jumpToSearchMatch,
    openEditorSearch,
    closeEditorSearch,
  };
}
