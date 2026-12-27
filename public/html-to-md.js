/**
 * 浏览器端网页划选 HTML 富文本智能还原模块
 *
 * 解决小白用户直接鼠标拖选 DeepSeek / 豆包 / Kimi / 元宝 / 千问 / ChatGPT / Claude / Gemini
 * 网页内容 Ctrl+C 粘贴时的两大痛点：
 * 1. KaTeX / MathJax 公式被粘贴成“渲染文字 + LaTeX 源码”双份乱码；
 * 2. 表格、多级标题、列表、代码块结构全部丢失变成一坨纯文本。
 */

const RICH_MARKERS =
  /(katex|mjx-container|math-inline|math-display|data-latex|data-tex|data-formula|<table\b|<h[1-6]\b|<pre\b|<ul\b|<ol\b|<blockquote\b|<strong\b|<b\b)/i;

const RENDERED_MATH_HTML =
  /(katex|mjx-container|math-inline|math-display|data-latex|data-tex|data-formula|data-math)/i;

const STRONG_RENDERED_HTML =
  /(katex|mjx-container|math-inline|math-display|data-latex|data-tex|data-formula|data-math|<table\b|<h[1-6]\b)/i;

/**
 * 判断剪贴板 HTML 是否值得触发智能富文本还原
 */
export function shouldConvertHtmlPaste(htmlText, plainText = '') {
  if (!htmlText || typeof htmlText !== 'string') return false;
  const trimmedPlain = String(plainText || '').trim();
  const hasRawLatex =
    /\\\[[\s\S]+?\\\]/.test(trimmedPlain) ||
    /\\\([^\n]+?\\\)/.test(trimmedPlain) ||
    /\$\$[\s\S]+?\$\$/.test(trimmedPlain);
  const hasStrongMarkdown =
    /(^|\n)```/.test(trimmedPlain) ||
    /(^|\n)\|.+\|\s*\n\|?\s*[-:]+/.test(trimmedPlain) ||
    hasRawLatex;

  // 若纯文本本身已是明确 Markdown 源码（含围栏代码/MD表格/原始LaTeX定界符），优先保留原始纯文本，防止被网页语法高亮 HTML 误伤
  if (hasStrongMarkdown) {
    return false;
  }

  // 若剪贴板 HTML 明确包含渲染后的公式/表格/标题节点（且纯文本不是源码），走 HTML 还原（防止代码块内 `# 注释` 误判跳过）
  if (RENDERED_MATH_HTML.test(htmlText) || STRONG_RENDERED_HTML.test(htmlText)) {
    return true;
  }

  const looksLikeRawMarkdown = /(^|\n)#{1,6}\s+/.test(trimmedPlain);
  if (looksLikeRawMarkdown) {
    return false;
  }

  return RICH_MARKERS.test(htmlText);
}

/**
 * 轻量 MathML -> LaTeX 兜底转换（用于 MathJax v3 等无 annotation/data-latex 属性的网页公式）
 */
function mathMlNodeToLatex(node) {
  if (!node) return '';
  if (node.nodeType === Node.TEXT_NODE) return (node.nodeValue || '').trim();
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const tag = node.tagName.toLowerCase();
  const kids = Array.from(node.children);

  switch (tag) {
    case 'annotation':
    case 'annotation-xml':
      return '';
    case 'semantics': {
      const first = kids.find((c) => !c.tagName.toLowerCase().startsWith('annotation'));
      return first ? mathMlNodeToLatex(first) : '';
    }
    case 'mi':
    case 'mn':
    case 'mo':
    case 'mtext':
      return (node.textContent || '').trim();
    case 'mfrac': {
      const a = mathMlNodeToLatex(kids[0]);
      const b = mathMlNodeToLatex(kids[1]);
      return `\\frac{${a}}{${b}}`;
    }
    case 'msqrt':
      return `\\sqrt{${kids.map(mathMlNodeToLatex).join('')}}`;
    case 'mroot':
      return `\\sqrt[${mathMlNodeToLatex(kids[1])}]{${mathMlNodeToLatex(kids[0])}}`;
    case 'msup':
      return `{${mathMlNodeToLatex(kids[0])}}^{${mathMlNodeToLatex(kids[1])}}`;
    case 'msub':
      return `{${mathMlNodeToLatex(kids[0])}}_{${mathMlNodeToLatex(kids[1])}}`;
    case 'msubsup':
      return `{${mathMlNodeToLatex(kids[0])}}_{${mathMlNodeToLatex(kids[1])}}^{${mathMlNodeToLatex(kids[2])}}`;
    case 'mover': {
      const base = mathMlNodeToLatex(kids[0]);
      const over = mathMlNodeToLatex(kids[1]);
      if (over === '^' || over === 'ˆ') return `\\hat{${base}}`;
      if (over === '¯' || over === 'ˉ' || over === '‾') return `\\bar{${base}}`;
      if (over === '→' || over === '⃗') return `\\vec{${base}}`;
      return `\\overset{${over}}{${base}}`;
    }
    case 'munder': {
      const base = mathMlNodeToLatex(kids[0]);
      const under = mathMlNodeToLatex(kids[1]);
      return `${base}_{${under}}`;
    }
    case 'munderover': {
      const base = mathMlNodeToLatex(kids[0]);
      const under = mathMlNodeToLatex(kids[1]);
      const over = mathMlNodeToLatex(kids[2]);
      return `${base}_{${under}}^{${over}}`;
    }
    case 'mtable': {
      const rows = kids
        .filter((k) => k.tagName.toLowerCase() === 'mtr')
        .map((tr) =>
          Array.from(tr.children)
            .filter((c) => c.tagName.toLowerCase() === 'mtd')
            .map(mathMlNodeToLatex)
            .join(' & ')
        );
      return `\\begin{matrix}${rows.join(' \\\\ ')}\\end{matrix}`;
    }
    default:
      return kids.length
        ? kids.map(mathMlNodeToLatex).join(' ').replace(/\s{2,}/g, ' ').trim()
        : (node.textContent || '').trim();
  }
}

/**
 * 从 KaTeX / MathJax / 常见 AI 网页公式节点提取原始 LaTeX
 */
function extractMathLatex(el) {
  if (!el || el.nodeType !== Node.ELEMENT_NODE) return null;

  // 1. 优先读取 KaTeX 标准 <annotation encoding="application/x-tex">
  const annotation = el.querySelector('annotation[encoding="application/x-tex"], annotation');
  if (annotation && annotation.textContent && annotation.textContent.trim()) {
    return annotation.textContent.trim();
  }

  // 2. 读取常见平台自定义属性（豆包 / 元宝 / 千问 / 知乎 / MathJax）
  const attrCandidates = ['data-latex', 'data-tex', 'data-formula', 'data-math', 'alttext'];
  for (const attr of attrCandidates) {
    const val = el.getAttribute(attr);
    if (val && val.trim()) return val.trim();
  }

  // 3. 读取嵌套的 <math alttext="..."> 或 <script type="math/tex">
  const mathTag = el.tagName.toLowerCase() === 'math' ? el : el.querySelector('math');
  if (mathTag && mathTag.getAttribute('alttext')) {
    return mathTag.getAttribute('alttext').trim();
  }
  const mathScript = el.querySelector('script[type^="math/tex"]');
  if (mathScript && mathScript.textContent) {
    return mathScript.textContent.trim();
  }

  // 4. MathJax v3 / 纯 MathML 兜底转换（绝不跌落成无上下标乱码）
  if (mathTag) {
    const derived = mathMlNodeToLatex(mathTag).trim();
    if (derived) return derived;
  }

  return null;
}

function isMathElement(el) {
  if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
  const tag = el.tagName.toLowerCase();
  const cls = typeof el.className === 'string' ? el.className : '';
  if (tag === 'mjx-container' || tag === 'math') return true;
  if (/\b(katex-display|katex|math-inline|math-display|math-block)\b/i.test(cls)) return true;
  if (
    el.hasAttribute('data-latex') ||
    el.hasAttribute('data-tex') ||
    el.hasAttribute('data-formula') ||
    el.hasAttribute('data-math')
  ) {
    return true;
  }
  return false;
}

function isDisplayMathElement(el) {
  const cls = typeof el.className === 'string' ? el.className : '';
  if (/\b(katex-display|math-display|math-block)\b/i.test(cls)) return true;
  if (el.getAttribute('display') === 'true' || el.getAttribute('display') === 'block') return true;
  const mathTag = el.tagName.toLowerCase() === 'math' ? el : el.querySelector('math');
  if (mathTag && mathTag.getAttribute('display') === 'block') return true;
  return false;
}

/**
 * 转换 HTML <table> 为标准 Markdown 表格（隔离嵌套表，并按 colspan/rowspan 展开防列错位）
 */
function convertTable(tableEl) {
  const directRows = Array.from(tableEl.querySelectorAll('tr')).filter(
    (tr) => tr.closest('table') === tableEl
  );
  if (directRows.length === 0) return '';

  const grid = [];
  const occupied = [];

  directRows.forEach((tr, rIdx) => {
    if (!grid[rIdx]) grid[rIdx] = [];
    if (!occupied[rIdx]) occupied[rIdx] = [];
    let cIdx = 0;

    tr.querySelectorAll(':scope > th, :scope > td').forEach((cell) => {
      while (occupied[rIdx][cIdx]) cIdx += 1;

      const colspan = Math.max(1, Math.min(20, parseInt(cell.getAttribute('colspan') || '1', 10) || 1));
      const rowspan = Math.max(1, Math.min(20, parseInt(cell.getAttribute('rowspan') || '1', 10) || 1));
      const cellMd = convertChildren(cell, { inTableCell: true })
        .replace(/\r?\n+/g, ' ')
        .replace(/\|/g, '\\|')
        .replace(/\s{2,}/g, ' ')
        .trim() || ' ';

      for (let dr = 0; dr < rowspan; dr += 1) {
        const rr = rIdx + dr;
        if (!grid[rr]) grid[rr] = [];
        if (!occupied[rr]) occupied[rr] = [];
        for (let dc = 0; dc < colspan; dc += 1) {
          const cc = cIdx + dc;
          occupied[rr][cc] = true;
          grid[rr][cc] = dr === 0 && dc === 0 ? cellMd : ' ';
        }
      }
      cIdx += colspan;
    });
  });

  const rows = grid.filter((r) => Array.isArray(r) && r.length > 0);
  if (rows.length === 0) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  const normalizeRow = (r) => {
    const padded = Array.from({ length: colCount }, (_, i) => r[i] || ' ');
    return `| ${padded.join(' | ')} |`;
  };

  const headerLine = normalizeRow(rows[0]);
  const sepLine = `| ${Array(colCount).fill('---').join(' | ')} |`;
  const bodyLines = rows.slice(1).map(normalizeRow);
  return `\n\n${[headerLine, sepLine, ...bodyLines].join('\n')}\n\n`;
}

/**
 * 保留块级行容器（<div>/<p>/<br>）换行的代码文本提取器，防止语法高亮代码被压成单行
 */
function extractCodeLines(rootEl) {
  let out = '';
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.nodeValue || '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') {
      out += '\n';
      return;
    }
    const isLineBlock = tag === 'div' || tag === 'p' || tag === 'li';
    const beforeLen = out.length;
    node.childNodes.forEach(walk);
    if (isLineBlock && out.length > beforeLen && !out.endsWith('\n')) {
      out += '\n';
    }
  };
  rootEl.childNodes.forEach(walk);
  return out;
}

/**
 * 从 <pre><code> 提取语言标识与纯代码内容
 */
function convertCodeBlock(preEl) {
  const codeEl = preEl.querySelector('code') || preEl;
  const cls = typeof codeEl.className === 'string' ? codeEl.className : '';
  const langMatch = cls.match(/(?:language-|lang-)([a-zA-Z0-9_+#.-]+)/i);
  const lang = langMatch ? langMatch[1] : '';

  // 克隆后移除 AI 网页代码块内常见的“复制/运行”按钮、行号列与头部工具栏
  const clone = codeEl.cloneNode(true);
  clone
    .querySelectorAll('button, svg, [role="button"], .line-number, .linenumber, .hljs-ln-numbers, [data-line-number]')
    .forEach((n) => n.remove());
  const rawText = extractCodeLines(clone);
  const codeText = rawText.replace(/\r\n?/g, '\n').replace(/\n$/, '');

  return `\n\n\`\`\`${lang}\n${codeText}\n\`\`\`\n\n`;
}

function convertChildren(node, ctx = {}) {
  let out = '';
  node.childNodes.forEach((child) => {
    out += convertNode(child, ctx);
  });
  return out;
}

function convertNode(node, ctx = {}) {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.nodeValue || '').replace(/\u00A0/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node;
  const tag = el.tagName.toLowerCase();

  // 丢弃脚本、样式、按钮（如“复制代码”按钮）、SVG 图标等页面控件噪音
  if (
    ['script', 'style', 'noscript', 'button', 'svg', 'iframe', 'nav', 'footer'].includes(tag) ||
    el.getAttribute('role') === 'button'
  ) {
    // 保留 MathJax <script type="math/tex">
    if (tag === 'script' && /^math\/tex/i.test(el.getAttribute('type') || '')) {
      const tex = (el.textContent || '').trim();
      if (!tex) return '';
      const isDisplay = /mode=display/i.test(el.getAttribute('type') || '');
      return isDisplay && !ctx.inTableCell ? `\n\n$$\n${tex}\n$$\n\n` : `$${tex}$`;
    }
    return '';
  }

  // 公式节点优先提取源码（阻止进入视觉 HTML 子节点导致双份乱码）
  if (isMathElement(el)) {
    const tex = extractMathLatex(el);
    if (tex) {
      if (isDisplayMathElement(el) && !ctx.inTableCell) {
        return `\n\n$$\n${tex}\n$$\n\n`;
      }
      return `$${tex.replace(/\s*\n\s*/g, ' ')}$`;
    }
    // 提取失败时，优先去除重复的 .katex-html 视觉定位层，仅保留可读文本避免拼成双份乱码
    const clone = el.cloneNode(true);
    clone.querySelectorAll('.katex-html, mjx-assistive-mml').forEach((n) => n.remove());
    const fallbackText = (clone.textContent || el.textContent || '').replace(/\s+/g, ' ').trim();
    return fallbackText;
  }

  // 表格
  if (tag === 'table') {
    return convertTable(el);
  }

  // 围栏代码块
  if (tag === 'pre') {
    return convertCodeBlock(el);
  }

  // 标题 h1~h6
  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    const text = convertChildren(el, ctx).replace(/\s*\n\s*/g, ' ').trim();
    return text ? `\n\n${'#'.repeat(level)} ${text}\n\n` : '';
  }

  // 图片节点：保留纯文本占位，提示用户导出 Word 后手动插图
  if (tag === 'img') {
    const alt = (el.getAttribute('alt') || '').trim();
    return alt ? `![${alt}](about:blank)` : '![图片](about:blank)';
  }

  // 水平分隔线
  if (tag === 'hr') {
    return '\n\n---\n\n';
  }

  // 换行
  if (tag === 'br') {
    return ctx.inTableCell ? ' ' : '\n';
  }

  // 行内代码
  if (tag === 'code') {
    const txt = (el.textContent || '').trim();
    if (!txt) return '';
    const fence = txt.includes('`') ? '``' : '`';
    return `${fence}${txt}${fence}`;
  }

  // 粗体 / 斜体 / 删除线
  if (tag === 'strong' || tag === 'b') {
    const inner = convertChildren(el, ctx).trim();
    return inner ? `**${inner}**` : '';
  }
  if (tag === 'em' || tag === 'i') {
    const inner = convertChildren(el, ctx).trim();
    return inner ? `*${inner}*` : '';
  }
  if (tag === 'del' || tag === 's') {
    const inner = convertChildren(el, ctx).trim();
    return inner ? `~~${inner}~~` : '';
  }

  // 超链接
  if (tag === 'a') {
    const inner = convertChildren(el, ctx).trim();
    const href = (el.getAttribute('href') || '').trim();
    if (!inner) return '';
    if (!href || href.startsWith('javascript:')) return inner;
    return `[${inner}](${href})`;
  }

  // 引用块
  if (tag === 'blockquote') {
    const inner = convertChildren(el, ctx).trim();
    if (!inner) return '';
    const quoted = inner
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    return `\n\n${quoted}\n\n`;
  }

  // 有序 / 无序列表（尊重 <ol start="..."> 与 <li value="...">）
  if (tag === 'ul' || tag === 'ol') {
    const depth = ctx.listDepth || 0;
    const indent = '  '.repeat(depth);
    const startAttr = tag === 'ol' ? parseInt(el.getAttribute('start') || '1', 10) : 1;
    let idx = Number.isFinite(startAttr) ? startAttr : 1;
    let listOut = '';
    el.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'li') {
        if (tag === 'ol' && child.hasAttribute('value')) {
          const valAttr = parseInt(child.getAttribute('value') || '', 10);
          if (Number.isFinite(valAttr)) idx = valAttr;
        }
        const marker = tag === 'ol' ? `${idx}. ` : '- ';
        idx += 1;
        const itemText = convertChildren(child, { ...ctx, listDepth: depth + 1 })
          .replace(/^\n+|\n+$/g, '')
          .replace(/\n{2,}/g, `\n${indent}  `);
        listOut += `${indent}${marker}${itemText}\n`;
      }
    });
    return depth === 0 ? `\n\n${listOut}\n` : `\n${listOut}`;
  }

  // 段落与块级容器
  if (tag === 'p') {
    const inner = convertChildren(el, ctx).trim();
    return inner ? `\n\n${inner}\n\n` : '';
  }

  if (tag === 'div' || tag === 'section' || tag === 'article') {
    const inner = convertChildren(el, ctx);
    if (!inner.trim()) return '';
    return ctx.inTableCell ? inner : `\n${inner}\n`;
  }

  return convertChildren(el, ctx);
}

/**
 * 将粘贴板中的 HTML 富文本转换为干净 Markdown
 */
export function convertHtmlToMarkdown(htmlText) {
  if (!htmlText || typeof htmlText !== 'string') return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, 'text/html');
  const rawMd = convertChildren(doc.body);
  return rawMd
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
