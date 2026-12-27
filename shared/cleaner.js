/**
 * 多 AI 平台内容前置清洗与公式标准化引擎（前后端共用纯 ESM 模块）
 *
 * 兼容平台：DeepSeek、豆包、Kimi、腾讯元宝、通义千问、智谱清言、文心一言、
 * ChatGPT、Claude、Gemini、Grok、Perplexity 等。
 *
 * 底层扫描能力已拆分为 shared/markdown/fence.js 与 shared/markdown/math-scan.js，
 * 本文件保留完整对外导出与清洗流水线编排，保证向后兼容。
 */

import { extractFencedCodeBlocks } from './markdown/fence.js';
import {
  BARE_ENV_REGEX,
  normalizeUnsupportedLatexEnvs,
  isLikelyCurrencySpan,
  replaceInlineDollarMath,
  tightenSpacedInlineDollarMath,
  looksLikeMath,
  normalizeTableRowMath,
} from './markdown/math-scan.js';

export { extractFencedCodeBlocks, isLikelyCurrencySpan, replaceInlineDollarMath, looksLikeMath };

export const DEFAULT_CLEAN_OPTIONS = {
  stripThinking: true,
  stripCitations: true,
  stripWatermark: true,
};

// 常见 AI 末尾免责水印行特征
const WATERMARK_LINE_PATTERNS = [
  /^\s*(?:注：|说明：|提示：)?(?:以上|上述|本)(?:内容|回答|回复|结果|文本)(?:均)?由\s*(?:AI|人工智能|大模型|DeepSeek|豆包|Kimi|腾讯元宝(?:\s*AI)?|元宝(?:\s*AI)?|通义千问|千问|文心一言|智谱清言|ChatGPT|Claude|Gemini)\s*(?:辅助)?生成(?:[，,。.]?\s*(?:内容)?(?:仅供参考|请注意甄别|请仔细甄别)){0,2}[。.]?\s*$/i,
  /^\s*内容由\s*AI\s*生成(?:[，,。.]?\s*(?:请注意甄别|仅供参考|请仔细甄别)){0,2}[。.]?\s*$/i,
  /^\s*本回答由\s*AI\s*生成(?:[，,。.]?\s*(?:内容)?(?:仅供参考|请注意甄别|请仔细甄别)){0,2}[。.]?\s*$/i,
  /^\s*Generated\s+by\s+(?:AI|ChatGPT|Claude|Gemini|DeepSeek|Kimi)\.?$/i,
];

/**
 * 判断一行是否为标准 GFM 表格分隔行（兼容带或不带首尾 `|`）
 */
function isTableSeparatorRow(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  return /^\|?\s*:?[-—–]{2,}:?\s*(?:\|\s*:?[-—–]{2,}:?\s*)+\|?$/.test(trimmed);
}

/**
 * 判断一行是否可能是 Markdown 表格行
 */
function isTableRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') && !trimmed.endsWith('|')) return false;
  const pipeCount = (trimmed.match(/\|/g) || []).length;
  return pipeCount >= 2;
}

function makeCleanSnippet(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

/**
 * 执行完整的多 AI 平台 Markdown 清洗
 * @param {string} rawText 用户粘贴或上传的原始文本
 * @param {Partial<typeof DEFAULT_CLEAN_OPTIONS>} [userOptions]
 */
export function cleanAiMarkdown(rawText, userOptions = {}) {
  const options = { ...DEFAULT_CLEAN_OPTIONS, ...userOptions };
  const stats = {
    chars: 0,
    inlineMath: 0,
    blockMath: 0,
    tables: 0,
    codeBlocks: 0,
    removedThinking: 0,
    removedCitations: 0,
    removedWatermark: 0,
    details: [],
  };

  const recordDetail = (type, label, rawMatch) => {
    if (stats.details.length >= 40) return;
    const snippet = makeCleanSnippet(rawMatch);
    if (snippet) {
      stats.details.push({ type, label, snippet });
    }
  };

  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { cleaned: '', stats };
  }

  // 1. 统一换行符并清除零宽字符与异常控制字符（保留 \t 与 \n）
  let text = rawText
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF\u2060\u00AD]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

  // 2. 保护围栏代码块与行内代码（任何后续清洗都不可碰触占位符内部）
  const fenced = extractFencedCodeBlocks(text, (idx) => `@@CODE_BLOCK_${idx}@@`);
  text = fenced.text;
  const codeBlocks = fenced.blocks;
  const inlineCodes = [];
  stats.codeBlocks = codeBlocks.length;

  // 保护单行行内代码（支持单反引号与双反引号）
  text = text.replace(/(`+)([^`\n]+?)\1/g, (match) => {
    const idx = inlineCodes.length;
    inlineCodes.push(match);
    return `@@INLINE_CODE_${idx}@@`;
  });

  // 3. 可选清理：AI 深度思考过程（<think> / <thought> / <details> / 顶部平台思考折叠块）
  if (options.stripThinking) {
    text = text.replace(/<(?:think|thought|thinking)>[\s\S]*?<\/(?:think|thought|thinking)>\s*/gi, (m) => {
      stats.removedThinking += 1;
      recordDetail('thinking', '深度思考块', m);
      return '';
    });

    text = text.replace(
      /<details\b[^>]*>\s*<summary\b[^>]*>[^<\n]{0,40}(?:思考|Thought|Thinking)[^<\n]{0,40}<\/summary>[\s\S]*?<\/details>\s*/gi,
      (m) => {
        stats.removedThinking += 1;
        recordDetail('thinking', '折叠思考块', m);
        return '';
      }
    );

    text = text.replace(
      /^\s*(?:已深度思考|已思考|思考完成|Thought\s+for\s+\d+\s*(?:s|sec|seconds?))(?:[（(][^）)\n]{0,30}[）)])?[:：]?\s*\n+(?:>[^\n]*\n?)+/i,
      (m) => {
        stats.removedThinking += 1;
        recordDetail('thinking', '顶部思考过程', m);
        return '';
      }
    );
  }

  // 4. 可选清理：各平台联网搜索引用角标
  if (options.stripCitations) {
    text = text.replace(/[\uE200-\uE20F][^\uE200-\uE20F\n]{0,120}[\uE200-\uE20F]/g, (m) => {
      stats.removedCitations += 1;
      recordDetail('citation', 'ChatGPT 隐藏引用', m);
      return '';
    });
    text = text.replace(/\bcite(?:turn\d+(?:search|news|view|image|file)\d+)+\b/gi, (m) => {
      stats.removedCitations += 1;
      recordDetail('citation', '联网引用标记', m);
      return '';
    });
    text = text.replace(/\[citation:\s*\d{1,3}\]/gi, (m) => {
      stats.removedCitations += 1;
      recordDetail('citation', '联网引用角标', m);
      return '';
    });
    text = text.replace(/【\d{1,3}[†:：][^】\n]{1,40}】/g, (m) => {
      stats.removedCitations += 1;
      recordDetail('citation', '来源角标', m);
      return '';
    });
    text = text.replace(/\[\[?\d{1,3}(?:\s*[,，\-–]\s*\d{1,3})*\]?\]\(https?:\/\/[^)\s]+\)/g, (m) => {
      stats.removedCitations += 1;
      recordDetail('citation', '联网链接角标', m);
      return '';
    });
  }

  // 5. 可选清理：末尾 AI 生成免责水印
  if (options.stripWatermark) {
    const lines = text.split('\n');
    while (lines.length > 0) {
      const last = lines[lines.length - 1];
      if (!last.trim()) {
        lines.pop();
        continue;
      }
      if (WATERMARK_LINE_PATTERNS.some((re) => re.test(last))) {
        lines.pop();
        stats.removedWatermark += 1;
        recordDetail('watermark', '末尾 AI 声明', last);
        continue;
      }
      break;
    }
    text = lines.join('\n');
  }

  // 6. 优先处理 Markdown 表格行内的公式（兼容带或不带首尾 `|` 的 GFM 表格）
  const tableLines = text.split('\n');
  const tableLineFlags = new Array(tableLines.length).fill(false);
  for (let i = 0; i < tableLines.length; i += 1) {
    if (isTableRow(tableLines[i])) {
      tableLineFlags[i] = true;
    } else if (i > 0 && isTableSeparatorRow(tableLines[i]) && tableLines[i - 1].includes('|')) {
      tableLineFlags[i - 1] = true;
      tableLineFlags[i] = true;
      let j = i + 1;
      while (j < tableLines.length && tableLines[j].trim() && tableLines[j].includes('|')) {
        tableLineFlags[j] = true;
        j += 1;
      }
    }
  }

  let inTable = false;
  for (let i = 0; i < tableLines.length; i += 1) {
    if (tableLineFlags[i]) {
      const line = tableLines[i];
      if (!inTable) {
        inTable = true;
        stats.tables += 1;
      }
      if (isTableSeparatorRow(line)) {
        tableLines[i] = line.replace(/[—–]/g, '-');
      } else {
        tableLines[i] = normalizeTableRowMath(line);
      }
    } else {
      inTable = false;
    }
  }
  text = tableLines.join('\n');

  // 7. 标准化非表格区域的块级数学公式
  const blockMathTokens = [];
  const stashBlockMath = (body, quotePrefix = '', indentPrefix = '') => {
    const strippedBody = quotePrefix
      ? body.replace(/(^|\n)[ \t]*>[ \t]?/g, '$1')
      : indentPrefix
        ? body.replace(new RegExp(`(^|\\n)[ \\t]{1,${indentPrefix.length}}`, 'g'), '$1')
        : body;
    const cleanedBody = normalizeUnsupportedLatexEnvs(strippedBody).trim();
    if (!cleanedBody) return '';
    const idx = blockMathTokens.length;
    if (quotePrefix) {
      const quotedLines = cleanedBody
        .split('\n')
        .map((l) => `${quotePrefix}${l}`)
        .join('\n');
      blockMathTokens.push(`\n${quotePrefix}$$\n${quotedLines}\n${quotePrefix}$$\n`);
    } else if (indentPrefix) {
      const indentedLines = cleanedBody
        .split('\n')
        .map((l) => `${indentPrefix}${l}`)
        .join('\n');
      blockMathTokens.push(`\n${indentPrefix}$$\n${indentedLines}\n${indentPrefix}$$\n`);
    } else {
      blockMathTokens.push(`\n$$\n${cleanedBody}\n$$\n`);
    }
    return `\n@@BLOCK_MATH_${idx}@@\n`;
  };

  text = text.replace(
    /(^|\n)([ \t]*>[ \t]?)\$\$([\s\S]+?)\n[ \t]*>[ \t]?\$\$/g,
    (_, lead, qPrefix, body) => `${lead}${stashBlockMath(body, qPrefix)}`
  );
  text = text.replace(
    /(^|\n)([ \t]*>[ \t]?)\\\[([\s\S]+?)\n[ \t]*>[ \t]?\\\]/g,
    (_, lead, qPrefix, body) => `${lead}${stashBlockMath(body, qPrefix)}`
  );
  text = text.replace(
    /(^|\n)([ \t]{2,8})\\\[([\s\S]+?)\\\]/g,
    (_, lead, indent, body) => `${lead}${stashBlockMath(body, '', indent)}`
  );
  text = text.replace(
    /(^|\n)([ \t]{2,8})\$\$([\s\S]+?)\$\$/g,
    (_, lead, indent, body) => `${lead}${stashBlockMath(body, '', indent)}`
  );
  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, body) => stashBlockMath(body));
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, body) => stashBlockMath(body));
  text = text.replace(
    new RegExp(`(^|\\n)([ \\t]{2,8})(${BARE_ENV_REGEX.source})`, 'g'),
    (_, lead, indent, envBlock) => `${lead}${stashBlockMath(envBlock, '', indent)}`
  );
  text = text.replace(BARE_ENV_REGEX, (match) => stashBlockMath(match));

  // 8. 标准化行内数学公式
  text = text.replace(/\\\(([\s\S]+?)\\\)/g, (match, body) => {
    if (body.length > 400) return match;
    const trimmed = normalizeUnsupportedLatexEnvs(body).replace(/\s*\n\s*/g, ' ').trim();
    return trimmed ? `$${trimmed}$` : '';
  });

  text = tightenSpacedInlineDollarMath(text);

  stats.blockMath = blockMathTokens.length;
  let inlineCount = 0;
  replaceInlineDollarMath(text, (inner, rawMatch) => {
    inlineCount += 1;
    return rawMatch;
  });
  stats.inlineMath = inlineCount;

  text = text.replace(/@@BLOCK_MATH_(\d+)@@/g, (_, idx) => blockMathTokens[Number(idx)] || '');

  // 9. 轻度 Markdown 结构修复
  text = text.replace(/(^|\n)(#{2,6})([^\s#\n])/g, '$1$2 $3');
  text = text.replace(/(^|\n)(#)([\u4e00-\u9fa5])/g, '$1$2 $3');
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  // 10. 原样还原行内代码与围栏代码块
  text = text.replace(/@@INLINE_CODE_(\d+)@@/g, (_, idx) => inlineCodes[Number(idx)] || '');
  text = text.replace(/@@CODE_BLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)] || '');

  stats.chars = text.replace(/\s+/g, '').length;

  return { cleaned: text, stats };
}
