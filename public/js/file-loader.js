/**
 * 本地文本文件导入与编码探测模块（拦截二进制文件，自动回退 UTF-8 / GBK）
 */

import { MAX_UPLOAD_BYTES } from './dom.js';

const ALLOWED_TEXT_EXT_RE = /\.(?:md|markdown|txt|csv|log|tex)$/i;
const BINARY_EXT_RE = /\.(?:docx?|xlsx?|pptx?|pdf|png|jpe?g|gif|webp|bmp|zip|rar|7z|exe|dmg|mp[34]|wav)$/i;

export function createFileLoader({ state, els, feedback, onLoaded }) {
  return function loadLocalFile(file) {
    if (!file) return;
    const name = String(file.name || '');
    if (BINARY_EXT_RE.test(name)) {
      feedback.showToast('暂不支持直接导入 Word / PDF / 图片等二进制文件，请复制文字后粘贴', 4500);
      return;
    }
    if (!ALLOWED_TEXT_EXT_RE.test(name) && file.type && !file.type.startsWith('text/')) {
      feedback.showToast('仅支持导入 .md / .markdown / .txt 纯文本文件', 4000);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      feedback.showToast('文件超过 750KB 上限，请拆分后再导入', 4000);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const buf = reader.result;
      if (!(buf instanceof ArrayBuffer)) {
        feedback.showToast('读取文件失败');
        return;
      }
      const bytes = new Uint8Array(buf);
      const probeLen = Math.min(bytes.length, 4096);
      for (let i = 0; i < probeLen; i += 1) {
        if (bytes[i] === 0) {
          feedback.showToast('检测到二进制文件，暂不支持直接导入，请导入纯文本 .md / .txt 文件', 4500);
          return;
        }
      }
      let decodedText = '';
      try {
        decodedText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        try {
          decodedText = new TextDecoder('gbk').decode(bytes);
        } catch {
          decodedText = new TextDecoder('utf-8').decode(bytes);
        }
      }
      if (!state.isDemoContent && els.input.value.trim()) {
        feedback.showUndoNotice(`已导入「${file.name}」，原稿件可一键恢复`, feedback.captureFullUndoSnapshot());
      } else {
        feedback.clearUndoNotice();
      }
      feedback.setDemoMode(false);
      els.input.value = decodedText;
      feedback.setFilenameValue(name.replace(ALLOWED_TEXT_EXT_RE, ''), { isAuto: false });
      els.richPasteBar.hidden = true;
      onLoaded?.();
      feedback.showToast(`已载入：${file.name}`);
    };
    reader.onerror = () => feedback.showToast('读取文件失败');
    reader.readAsArrayBuffer(file);
  };
}
