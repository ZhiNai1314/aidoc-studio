/**
 * Markdown 多级标题自动编号变换器（前后端共用，复用统一围栏代码块解析）
 */

import { extractFencedCodeBlocks } from './fence.js';

function toChineseNumeral(num) {
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (!Number.isInteger(num) || num <= 0) return String(num);
  if (num < 10) return digits[num];
  if (num === 10) return '十';
  if (num < 20) return `十${digits[num - 10]}`;
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const ones = num % 10;
    return `${digits[tens]}十${ones ? digits[ones] : ''}`;
  }
  if (num < 1000) {
    const hundreds = Math.floor(num / 100);
    const rest = num % 100;
    if (rest === 0) return `${digits[hundreds]}百`;
    if (rest < 10) return `${digits[hundreds]}百零${digits[rest]}`;
    const tens = Math.floor(rest / 10);
    const ones = rest % 10;
    return `${digits[hundreds]}百${digits[tens]}十${ones ? digits[ones] : ''}`;
  }
  return String(num);
}

// 要求纯阿拉伯数字编号必须带标点分隔（如 1. / 1、/ 1.1 ），避免误吞「2026 年度总结」「3 个核心问题」
const EXISTING_HEADING_PREFIX_RE =
  /^(?:第[一二三四五六七八九十百0-9]+[章节条篇]\s*|（[一二三四五六七八九十0-9]+）\s*|\([一二三四五六七八九十0-9]+\)\s*|[一二三四五六七八九十]+[、.．]\s*|(?:\d+\.\d+(?:\.\d+)*[.、．)）]?|\d+[.、．)）])\s+)/;

/**
 * 为 Markdown 各级标题自动应用统一多级编号（严格跳过围栏代码块，前后端共用）
 * - 文档仅含 1 个 H1 时视为总标题不编号，从 H2 起按一级章节编号；
 * - 文档含 2 个及以上 H1 时从 H1 起按一级章节编号。
 */
export function applyHeadingNumbering(markdown, mode = 'none') {
  if (mode !== 'decimal' && mode !== 'chinese') return String(markdown || '');

  const fenced = extractFencedCodeBlocks(String(markdown || ''), (idx) => `@@HDG_CODE_${idx}@@`);
  const lines = fenced.text.split('\n');

  // 统计非代码块内的 H1 数量，判断 H1 是文章总标题还是多章节起始
  let h1Count = 0;
  for (const line of lines) {
    if (/^#[ \t]+\S/.test(line)) {
      h1Count += 1;
    }
  }

  const baseLevel = h1Count === 1 ? 2 : 1;
  const counters = [0, 0, 0, 0];

  const out = lines.map((line) => {
    const headingMatch = /^(#{1,6})([ \t]+)(.+?)([ \t]*#*[ \t]*)$/.exec(line);
    if (!headingMatch) return line;

    const hashes = headingMatch[1];
    const sep = headingMatch[2];
    const level = hashes.length;
    const depth = level - baseLevel;
    if (depth < 0 || depth > 3) return line;

    const rawTitle = headingMatch[3].trim();
    const stripped = rawTitle.replace(EXISTING_HEADING_PREFIX_RE, '').trim() || rawTitle;

    counters[depth] += 1;
    for (let i = depth + 1; i < counters.length; i += 1) {
      counters[i] = 0;
    }
    // 跳级兜底（例如跳过二级直接写三级时避免出现 0.1）
    for (let i = 0; i < depth; i += 1) {
      if (counters[i] === 0) counters[i] = 1;
    }

    let prefix = '';
    if (mode === 'decimal') {
      prefix =
        depth === 0
          ? `${counters[0]}. `
          : depth === 1
            ? `${counters[0]}.${counters[1]} `
            : depth === 2
              ? `${counters[0]}.${counters[1]}.${counters[2]} `
              : `${counters[0]}.${counters[1]}.${counters[2]}.${counters[3]} `;
    } else {
      prefix =
        depth === 0
          ? `${toChineseNumeral(counters[0])}、`
          : depth === 1
            ? `（${toChineseNumeral(counters[1])}）`
            : depth === 2
              ? `${counters[2]}. `
              : `（${counters[3]}）`;
    }

    return `${hashes}${sep}${prefix}${stripped}`;
  });

  return out
    .join('\n')
    .replace(/@@HDG_CODE_(\d+)@@/g, (_, idx) => fenced.blocks[Number(idx)] || '');
}
