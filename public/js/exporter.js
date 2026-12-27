/**
 * 导出与剪贴板服务（调用 /api/convert 下载 Word、导出 Markdown、系统打印 PDF、纯文本提取与安全复制）
 */

import { cleanAiMarkdown } from '/shared/cleaner.js';
import { sanitizeFilename } from '/shared/filename.js';
import { applyHeadingNumbering } from '/shared/markdown/heading-numbering.js';
import { resolvePageMargins } from '/shared/style/resolvers.js';
import { CONVERT_TIMEOUT_MS, IS_IN_APP_BROWSER, MAX_SUBMIT_BYTES } from './dom.js';
import { getCleanOptions, getStyleOptions } from './state.js';

/**
 * 将清洗后的 Markdown 剥离格式符号转为适合直接粘贴微信/邮件的纯净文本
 */
export function markdownToPlainText(cleanedMd) {
  const lines = String(cleanedMd || '').replace(/\uE00B/g, ' ').split('\n');
  const out = [];
  let inFence = false;

  for (const rawLine of lines) {
    if (/^[ \t]{0,3}(?:`{3,}|~{3,})/.test(rawLine)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      out.push(rawLine);
      continue;
    }
    if (/^\s*\|?[\s:\-|]+\|?\s*$/.test(rawLine) && rawLine.includes('|') && rawLine.includes('-')) {
      continue;
    }
    if (/^\s*\|.+\|\s*$/.test(rawLine)) {
      const cells = rawLine
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split(/(?<!\\)\|/)
        .map((c) =>
          c
            .replace(/\\\|/g, '|')
            .replace(/\$\$([^$]+)\$\$/g, '$1')
            .replace(/\$([^$\n]+)\$/g, '$1')
            .trim()
        );
      out.push(cells.join('  '));
      continue;
    }
    if (/^\s*(?:[-*_]\s*){3,}$/.test(rawLine)) {
      continue;
    }

    const line = rawLine
      .replace(/^[ \t]*#{1,6}[ \t]+/, '')
      .replace(/^[ \t]*(?:>[ \t]?)+/, '')
      .replace(/^[ \t]*[-*+][ \t]+/, '• ')
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, (_, alt) => (alt ? `[图片：${alt}]` : ''))
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
      .replace(/__([^_\n]+?)__/g, '$1')
      .replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, '$1')
      .replace(/~~([^~\n]+?)~~/g, '$1')
      .replace(/`([^`\n]+?)`/g, '$1')
      .replace(/\$\$([^$\n]+?)\$\$/g, '$1')
      .replace(/(?<!\\|\$)\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\$)/g, '$1');

    out.push(line);
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function createExporter({ state, els, feedback, preview, onCloseExportPopover }) {
  function inferFilename(rawText) {
    const custom = sanitizeFilename(els.optFilename.value);
    if (custom) return custom;
    const { cleaned } = cleanAiMarkdown(rawText, getCleanOptions(state));
    const headingMatch = cleaned.match(/^#{1,3}\s+(.+)$/m);
    if (headingMatch && headingMatch[1]) {
      const candidate = sanitizeFilename(
        headingMatch[1].replace(/[*_`~$\\[\]()]/g, '').trim().slice(0, 36)
      );
      if (candidate) return candidate;
    }
    return 'AI整理文档';
  }

  function getProcessedMarkdownForExport(raw) {
    const { cleaned } = cleanAiMarkdown(raw, getCleanOptions(state));
    const numbered = applyHeadingNumbering(cleaned, state.headingNumbering);
    return numbered.replace(/\uE00B/g, '<br>');
  }

  function setExportButtonsDisabled(disabled) {
    els.btnDownload.disabled = disabled;
    els.btnDownload.title = disabled
      ? '请先在左侧粘贴或输入内容后导出'
      : '导出标准 Word（快捷键 Ctrl + Enter）';
    if (els.btnExportMenu) els.btnExportMenu.disabled = disabled;
    if (els.btnExportWordMenu) els.btnExportWordMenu.disabled = disabled;
    els.btnExportPdf.disabled = disabled;
    els.btnExportMd.disabled = disabled;
    if (els.btnCopyPlainText) els.btnCopyPlainText.disabled = disabled;
    if (els.btnCopyCleanText) els.btnCopyCleanText.disabled = disabled;
    if (els.btnMobileDownload) els.btnMobileDownload.disabled = disabled;
    if (els.btnMobileExportMenu) els.btnMobileExportMenu.disabled = disabled;
    if (disabled) onCloseExportPopover?.();
  }

  async function handleDownload() {
    const raw = els.input.value;
    if (!raw.trim() || state.isConverting) return;

    const payloadObj = {
      markdown: raw,
      filename: inferFilename(raw),
      clean: getCleanOptions(state),
      style: getStyleOptions(state),
    };
    const payloadStr = JSON.stringify(payloadObj);
    if (new Blob([payloadStr]).size > MAX_SUBMIT_BYTES) {
      const msg = '当前文档体积超过单次导出上限（约 950KB），请拆分章节后分批导出';
      els.statusText.textContent = msg;
      feedback.showToast(msg, 4500);
      return;
    }

    state.isConverting = true;
    setExportButtonsDisabled(true);
    const labelEl = els.btnDownload.querySelector('.btn-download-label');
    const mobileLabelEl = els.btnMobileDownload?.querySelector('.btn-mobile-label');
    const oldLabel = labelEl.textContent;
    labelEl.textContent = '生成中...';
    if (mobileLabelEl) mobileLabelEl.textContent = '正在生成 Word...';
    els.statusText.textContent = '正在生成原生公式 Word...';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CONVERT_TIMEOUT_MS);

    try {
      const filename = payloadObj.filename;
      const resp = await fetch('/api/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: payloadStr,
      });

      if (!resp.ok) {
        let errMsg = `导出失败（状态码 ${resp.status}）`;
        try {
          const errJson = await resp.json();
          if (errJson && errJson.error) errMsg = errJson.error;
        } catch {
          // 忽略
        }
        throw new Error(errMsg);
      }

      const durationMs = resp.headers.get('X-Convert-Duration-Ms');
      const usedFallback = resp.headers.get('X-Convert-Fallback') === '1';
      const blob = await resp.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `${filename}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 5000);

      const timeNote = durationMs ? `（${durationMs}ms）` : '';
      const fallbackNote = usedFallback ? '（注意：部分特殊语法触发了兼容降级，请打开核对排版）' : '';
      els.statusText.textContent = `已导出 ${filename}.docx ${timeNote}`;
      if (usedFallback && IS_IN_APP_BROWSER) {
        feedback.showToast(`已触发导出${fallbackNote}；若未弹出保存请点右上角 ··· 在浏览器打开`, 6000);
      } else if (usedFallback) {
        feedback.showToast(`Word 已下载${fallbackNote}`, 5500);
      } else if (IS_IN_APP_BROWSER) {
        feedback.showToast('若未弹出保存，请点右上角 ··· 选「在浏览器中打开」后再导出', 5000);
      } else {
        feedback.showToast(`Word 已开始下载 ${timeNote} · 打开后点“启用编辑”可双击改公式`, 3500);
      }
    } catch (err) {
      const rawMsg = String(err?.message || '');
      const isNetworkErr =
        err?.name === 'TypeError' ||
        /failed to fetch|load failed|networkerror|network request failed/i.test(rawMsg);
      const msg =
        err && err.name === 'AbortError'
          ? '导出超时（超过 30 秒），请检查网络或精简内容后重试'
          : isNetworkErr
            ? '网络连接失败或服务暂不可用，请检查网络后重试'
            : rawMsg || '导出失败，请稍后重试';
      els.statusText.textContent = msg;
      feedback.showToast(msg, 4500);
    } finally {
      clearTimeout(timeoutId);
      state.isConverting = false;
      labelEl.textContent = oldLabel;
      if (mobileLabelEl) mobileLabelEl.textContent = '立即导出 Word (.docx)';
      setExportButtonsDisabled(!els.input.value.trim());
    }
  }

  function handleExportCleanedMarkdown() {
    const raw = els.input.value;
    if (!raw.trim()) return;
    const outputMd = getProcessedMarkdownForExport(raw);
    const filename = inferFilename(raw);
    const blob = new Blob([outputMd], { type: 'text/markdown; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    feedback.showToast(`已导出 Markdown：${filename}.md`);
  }

  function injectDynamicPrintPageRule() {
    let styleEl = document.getElementById('dynamicPrintPageStyle');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamicPrintPageStyle';
      document.head.appendChild(styleEl);
    }
    const sizeMap = { a4: 'A4', b5: 'B5', a5: 'A5', letter: 'letter' };
    const pageSizeName = sizeMap[state.paperSize] || 'A4';
    const orient = state.pageOrientation === 'landscape' ? 'landscape' : 'portrait';
    const marginDef = resolvePageMargins(state.pageMargins, state.pageMarginsCustom);
    const { top, right, bottom, left } = marginDef.cm;
    styleEl.textContent = `@media print { @page { size: ${pageSizeName} ${orient}; margin: ${top}cm ${right}cm ${bottom}cm ${left}cm; } }`;
  }

  function handleExportPdf() {
    if (!els.input.value.trim()) return;
    if (IS_IN_APP_BROWSER) {
      feedback.showToast('App 内置浏览器不支持系统打印导 PDF，请先导出 Word 或在系统浏览器打开', 4200);
      return;
    }
    preview.schedulePreviewUpdate(true, false);
    injectDynamicPrintPageRule();
    const oldTitle = document.title;
    document.title = inferFilename(els.input.value);
    let restored = false;
    const restoreTitle = () => {
      if (restored) return;
      restored = true;
      document.title = oldTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
    setTimeout(restoreTitle, 60_000);
  }

  async function copyTextSafe(text, okMsg) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        feedback.showToast(okMsg, 3200);
        return;
      }
    } catch {
      // 降级到临时选区复制
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      feedback.showToast(okMsg, 3200);
    } catch {
      feedback.showToast('当前浏览器禁止自动复制，请手动复制地址栏网址', 3600);
    } finally {
      ta.remove();
    }
  }

  return {
    getProcessedMarkdownForExport,
    setExportButtonsDisabled,
    handleDownload,
    handleExportCleanedMarkdown,
    handleExportPdf,
    copyTextSafe,
  };
}
