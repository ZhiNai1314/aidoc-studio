/**
 * 前后端共用安全 Markdown 预览编译模块（零 DOM 依赖，支持 Node 单元测试与浏览器复用）
 *
 * 安全策略：
 * 1. 禁用原始 HTML（转义输出），消除标签注入与属性逃逸；
 * 2. 链接仅放行 http/https/mailto/# 协议，阻断 javascript:/vbscript:/data:；
 * 3. 图片降级为纯文本占位，阻断 marked@15 alt 属性注入与第三方外链探测，与后端 ignoreImage 一致；
 * 4. 每次渲染生成随机 nonce 占位符，供浏览器 DOM TextNode 层安全挂载 KaTeX 公式。
 */

import { extractFencedCodeBlocks, fixCjkEmphasisBoundaries } from './markdown/fence.js';
import { replaceInlineDollarMath } from './markdown/math-scan.js';

export { fixCjkEmphasisBoundaries };

export function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafePreviewUrl(rawHref) {
  if (typeof rawHref !== 'string') return false;
  const trimmed = rawHref.trim();
  if (!trimmed) return false;
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    // 含非法百分号序列时直接校验原串
  }
  const normalized = decoded.replace(/[\u0000-\u0020]+/g, '');
  return /^(?:https?:|mailto:|#)/i.test(normalized);
}

export function createNonce() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 放行零属性的基础内联排版标签（<br> / <u> / <sup> / <sub>），其余一切原始 HTML 严格转义防 XSS
 */
function renderSafeInlineHtml(rawHtml) {
  const s = String(rawHtml ?? '');
  if (/^<br\s*\/?>$/i.test(s.trim())) return '<br />';
  if (/^<\/?(?:u|sup|sub)>$/i.test(s.trim())) return s.trim().toLowerCase();
  return escapeHtml(s);
}

/**
 * 构建带安全渲染器的 marked@15 独立单例
 */
export function createSafeMarked(MarkedCtor) {
  if (typeof MarkedCtor !== 'function') return null;
  const instance = new MarkedCtor();
  instance.use({
    gfm: true,
    breaks: true,
    renderer: {
      html({ text }) {
        return renderSafeInlineHtml(text);
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        if (!isSafePreviewUrl(href)) {
          return inner;
        }
        const safeHref = escapeHtml(href.trim());
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        return `<a href="${safeHref}"${titleAttr} target="_blank" rel="noopener noreferrer">${inner}</a>`;
      },
      image({ text }) {
        const label = (text || '').trim();
        return `<span class="preview-image-placeholder">[图片${label ? `：${escapeHtml(label)}` : '（导出 Word 保留文字占位）'}]</span>`;
      },
      listitem(token) {
        const body = this.parser.parse(token.tokens);
        if (token.task) {
          const checkMark = token.checked ? '☑' : '☐';
          const cleanBody = body.replace(/<input\b[^>]*type="checkbox"[^>]*>\s*/i, '');
          return `<li class="task-list-item"><span class="task-checkbox" aria-hidden="true">${checkMark}</span><span class="task-item-text">${cleanBody}</span></li>\n`;
        }
        return `<li>${body}</li>\n`;
      },
    },
  });
  return instance;
}

/**
 * 提取公式为单次随机 nonce 占位符，并编译安全 HTML（不含原始公式 HTML）
 */
export function compileSafePreviewMarkdown(cleanedMd, safeMarked) {
  const nonce = createNonce();
  const inlineCodes = [];
  const mathTokens = [];

  const codePrefix = `PRECODE_${nonce}_`;
  const inlineCodePrefix = `PREICODE_${nonce}_`;
  const mathPrefix = `PREMATH_${nonce}_`;

  const fenced = extractFencedCodeBlocks(String(cleanedMd || ''), (idx) => `${codePrefix}${idx}END`);
  let working = fenced.text;
  const codeBlocks = fenced.blocks;

  working = working.replace(/(`+)([^`\n]+?)\1/g, (match) => {
    const idx = inlineCodes.length;
    inlineCodes.push(match);
    return `${inlineCodePrefix}${idx}END`;
  });

  working = working.replace(/(^|\n)([ \t]{2,8})\$\$([\s\S]+?)\$\$/g, (_, lead, indent, tex) => {
    const trimmed = tex.trim();
    if (!trimmed) return lead;
    const idx = mathTokens.length;
    mathTokens.push({ tex: trimmed, displayMode: true });
    return `\n\n${indent}${mathPrefix}${idx}END\n\n`;
  });

  working = working.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    const trimmed = tex.trim();
    if (!trimmed) return '';
    const idx = mathTokens.length;
    mathTokens.push({ tex: trimmed, displayMode: true });
    return `\n\n${mathPrefix}${idx}END\n\n`;
  });

  working = replaceInlineDollarMath(working, (tex) => {
    const idx = mathTokens.length;
    mathTokens.push({ tex: tex.trim(), displayMode: false });
    return `${mathPrefix}${idx}END`;
  });

  working = fixCjkEmphasisBoundaries(working);

  working = working.replace(new RegExp(`${inlineCodePrefix}(\\d+)END`, 'g'), (_, i) => inlineCodes[Number(i)] || '');
  working = working.replace(new RegExp(`${codePrefix}(\\d+)END`, 'g'), (_, i) => codeBlocks[Number(i)] || '');

  let html =
    safeMarked && typeof safeMarked.parse === 'function'
      ? safeMarked.parse(working)
      : `<pre>${escapeHtml(working)}</pre>`;

  html = html.replace(/\u200A/g, '').replace(/\uE00B/g, '<br />');

  return { html, mathTokens, mathPrefix };
}
