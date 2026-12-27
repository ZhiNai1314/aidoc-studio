/**
 * Markdown 围栏代码块隔离与中文加粗边界修复（前后端同构纯函数）
 */

/**
 * 逐行精确提取围栏代码块（支持空代码块 ```\n``` 与列表/引用内任意缩进代码块，彻底杜绝空块吞噬全文）
 */
export function extractFencedCodeBlocks(rawText, makeToken) {
  const lines = String(rawText || '').split('\n');
  const blocks = [];
  const out = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceQuotePrefix = '';
  let currentLines = [];

  const flushFence = () => {
    const idx = blocks.length;
    blocks.push(currentLines.join('\n'));
    out.push(makeToken(idx));
    inFence = false;
    fenceChar = '';
    fenceLen = 0;
    fenceQuotePrefix = '';
    currentLines = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!inFence) {
      const openMatch = /^([ \t]*(?:>[ \t]*)*)(`{3,}|~{3,})([^\n]*)$/.exec(line);
      if (openMatch) {
        const ch = openMatch[2][0];
        const info = openMatch[3] || '';
        // 反引号围栏的 info string 不能包含反引号（避免误伤行内多反引号代码）
        if (ch === '`' && info.includes('`')) {
          out.push(line);
          continue;
        }
        inFence = true;
        fenceQuotePrefix = openMatch[1] || '';
        fenceChar = ch;
        fenceLen = openMatch[2].length;
        currentLines = [line];
        continue;
      }
      out.push(line);
    } else {
      currentLines.push(line);
      const stripped = fenceQuotePrefix.includes('>')
        ? line.replace(/^[ \t]*(?:>[ \t]*)+/, '')
        : line;
      const closeMatch = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(stripped);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        flushFence();
      }
    }
  }

  if (inFence) {
    flushFence();
  }

  return { text: out.join('\n'), blocks };
}

/**
 * 修复中文全角标点紧贴加粗/斜体星号导致的 CommonMark 失效（如 **年化夏普比率（Sharpe Ratio）**与**最大回撤**）
 */
export function fixCjkEmphasisBoundaries(md) {
  let out = String(md || '');
  // 闭合 ** 前紧跟中文/全角标点且后紧跟汉字/字母/数字时，先插临时 \u200A 触发 right-flanking
  out = out.replace(
    /(\*\*)([^*\n]+?[）)】》」』”’!?！？。，、；：])(\*\*)(?=[\u4e00-\u9fa5A-Za-z0-9])/g,
    '$1$2$3\u200A'
  );
  // 开始 ** 前紧跟汉字/字母/数字且后紧跟全角开标点时，先插临时 \u200A 触发 left-flanking
  out = out.replace(
    /([\u4e00-\u9fa5A-Za-z0-9])(\*\*)(?=[（(【《「『“‘][^*\n]+?\*\*)/g,
    '$1\u200A$2'
  );
  return out;
}
