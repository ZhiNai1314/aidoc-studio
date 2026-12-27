/**
 * Markdown -> markdown-docx 编译前预处理与降级转换模块
 * 仅依赖共享层 shared/markdown/* 与 marked Lexer，不跨层依赖 preview-safe.js。
 */

import { randomBytes } from 'node:crypto';
import { Lexer } from 'marked';
import { extractFencedCodeBlocks, fixCjkEmphasisBoundaries } from '../../shared/markdown/fence.js';
import { replaceInlineDollarMath } from '../../shared/markdown/math-scan.js';

/**
 * 将单行中的 Markdown 图片语法 `![alt](url)` 转为文字占位（支持 URL 内部包含成对圆括号，如 `A_(B).png`）
 */
function replaceMarkdownImagesWithPlaceholder(text) {
  return String(text || '')
    .split('\n')
    .map((line) => {
      if (!line.includes('![')) return line;
      let out = '';
      let i = 0;
      while (i < line.length) {
        const bangIdx = line.indexOf('![', i);
        if (bangIdx === -1) {
          out += line.slice(i);
          break;
        }
        out += line.slice(i, bangIdx);
        let altEnd = -1;
        for (let j = bangIdx + 2; j < line.length; j += 1) {
          if (line[j] === '\\') {
            j += 1;
            continue;
          }
          if (line[j] === ']') {
            altEnd = j;
            break;
          }
        }
        if (altEnd === -1 || line[altEnd + 1] !== '(') {
          out += '![';
          i = bangIdx + 2;
          continue;
        }
        let depth = 1;
        let urlEnd = -1;
        for (let k = altEnd + 2; k < line.length; k += 1) {
          if (line[k] === '\\') {
            k += 1;
            continue;
          }
          if (line[k] === '(') depth += 1;
          else if (line[k] === ')') {
            depth -= 1;
            if (depth === 0) {
              urlEnd = k;
              break;
            }
          }
        }
        if (urlEnd === -1) {
          out += '![';
          i = bangIdx + 2;
          continue;
        }
        const alt = line.slice(bangIdx + 2, altEnd).trim();
        out += alt ? `[图片：${alt}]` : '[图片（请手动插入）]';
        i = urlEnd + 1;
      }
      return out;
    })
    .join('\n');
}

/**
 * 按与 markdown-docx 一致的深度优先顺序提取全部有序列表的起始序号与嵌套层级
 */
function collectOrderedListStarts(markdownText) {
  const starts = [];
  const walkBlocks = (tokens, listLevel = 0) => {
    if (!Array.isArray(tokens)) return;
    for (const tok of tokens) {
      if (!tok) continue;
      if (tok.type === 'list') {
        if (tok.ordered) {
          const startNum = Number.isInteger(tok.start) && tok.start > 0 ? tok.start : 1;
          starts.push({ start: startNum, level: Math.min(listLevel, 8) });
        }
        if (Array.isArray(tok.items)) {
          for (const item of tok.items) {
            walkBlocks(item.tokens, listLevel + 1);
          }
        }
      } else if (tok.type === 'blockquote' && Array.isArray(tok.tokens)) {
        walkBlocks(tok.tokens, 0);
      }
    }
  };
  try {
    const lexer = new Lexer({ gfm: true, breaks: true });
    walkBlocks(lexer.lex(String(markdownText || '')), 0);
  } catch {
    // 词法分析异常时安全回退为空数组，不影响主编译
  }
  return starts;
}

/**
 * 预处理 Markdown 以进入 markdown-docx，产出显式的后处理占位契约 extras
 */
export function prepareMarkdownForDocx(cleanedMd) {
  const nonce = randomBytes(6).toString('hex');
  const inlineCodes = [];
  const ommlEntries = [];
  const inlineHtmlEntries = [];

  const fenced = extractFencedCodeBlocks(String(cleanedMd || ''), (idx) => `CODEBLK${nonce}X${idx}Z`);
  let text = fenced.text;
  const codeBlocks = fenced.blocks.map((block) => {
    const lines = block.split('\n');
    if (lines.length > 0) {
      lines[0] = lines[0].replace(
        /^([ \t]*(?:>[ \t]*)*(?:`{3,}|~{3,})[ \t]*)(?:latex|math|katex)\b/i,
        '$1text'
      );
    }
    if (lines.length >= 2 && /^[ \t]+\S/.test(lines[1])) {
      lines[1] = `\u2060${lines[1]}`;
    }
    return lines.join('\n');
  });

  text = text.replace(/(`+)([^`\n]+?)\1/g, (match) => {
    const idx = inlineCodes.length;
    inlineCodes.push(match);
    return `INLCODE${nonce}X${idx}Z`;
  });

  text = replaceMarkdownImagesWithPlaceholder(text);

  text = text.replace(
    /(^|\n)([ \t]*>[ \t]?)\$\$([\s\S]+?)\n[ \t]*>[ \t]?\$\$/g,
    (_, lead, qPrefix, body) => {
      const tex = body.replace(/(^|\n)[ \t]*>[ \t]?/g, '$1').trim();
      if (!tex) return lead;
      const idx = ommlEntries.length;
      const token = `OMMLB${nonce}X${idx}Z`;
      ommlEntries.push({ token, tex, displayMode: true });
      return `${lead}\n${qPrefix}\n${qPrefix}${token}\n${qPrefix}\n`;
    }
  );
  text = text.replace(/(^|\n)([ \t]{2,8})\$\$([\s\S]+?)\$\$/g, (_, lead, indent, body) => {
    const tex = String(body || '').trim();
    if (!tex) return lead;
    const idx = ommlEntries.length;
    const token = `OMMLB${nonce}X${idx}Z`;
    ommlEntries.push({ token, tex, displayMode: true });
    return `\n\n${indent}${token}\n\n`;
  });
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, body) => {
    const tex = String(body || '').trim();
    if (!tex) return '';
    const idx = ommlEntries.length;
    const token = `OMMLB${nonce}X${idx}Z`;
    ommlEntries.push({ token, tex, displayMode: true });
    return `\n\n${token}\n\n`;
  });

  text = replaceInlineDollarMath(text, (inner) => {
    const idx = ommlEntries.length;
    const token = `OMMLI${nonce}X${idx}Z`;
    ommlEntries.push({ token, tex: inner.trim(), displayMode: false });
    return token;
  });

  text = text.replace(/<(u|sup|sub)>([^<\n]{1,200})<\/\1>/gi, (_, tag, content) => {
    const idx = inlineHtmlEntries.length;
    const token = `INLHTML${nonce}X${idx}Z`;
    inlineHtmlEntries.push({ token, tag: tag.toLowerCase(), content });
    return token;
  });
  text = text.replace(/<br\s*\/?>/gi, () => {
    const idx = inlineHtmlEntries.length;
    const token = `INLHTML${nonce}X${idx}Z`;
    inlineHtmlEntries.push({ token, tag: 'br', content: '' });
    return token;
  });

  text = fixCjkEmphasisBoundaries(text);

  text = text.replace(new RegExp(`INLCODE${nonce}X(\\d+)Z`, 'g'), (_, i) => inlineCodes[Number(i)] || '');
  text = text.replace(new RegExp(`CODEBLK${nonce}X(\\d+)Z`, 'g'), (_, i) => codeBlocks[Number(i)] || '');

  const orderedListStarts = collectOrderedListStarts(text);
  return {
    markdown: text,
    extras: { ommlEntries, inlineHtmlEntries, orderedListStarts },
  };
}

/**
 * 极端异常时的安全降级 Markdown（按纯段落直出）
 */
export function buildFallbackMarkdown(text) {
  const safeText = String(text || '（空文档）')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  return safeText
    .split('\n')
    .map((line) =>
      line
        .replace(/\\/g, '\\\\')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/([$`|!\[\]])/g, '\\$1')
        .replace(/^([ \t]*)(#|[-*+~])/g, '$1\\$2')
    )
    .join('\n\n');
}
