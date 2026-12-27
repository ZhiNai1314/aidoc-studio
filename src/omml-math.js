/**
 * 高保真 LaTeX -> MathML (KaTeX) -> Word 原生 OMML (<m:oMath>) 转换引擎
 *
 * 解决 markdown-docx@1.7.1 内置 MathML 转换器的多项致命缺陷：
 * 1. <mover>/<munder>/<munderover> 丢弃底数（\hat{x}、\bar{y}、\vec{a}、\lim、\underbrace、\overset）；
 * 2. 递归 findFirst(mrow) 钻进 <mtable> 导致 aligned / align / gather / split 多行推导全部腰斩；
 * 3. \prod / \oint / \iint 未生成标准 <m:nary>；\binom 错误画出分数线；
 * 4. \begin{cases} / \begin{pmatrix} / \begin{bmatrix} 定界符不随矩阵高度伸缩（未用 <m:d>）。
 */

import katex from 'katex';

const HTML_ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
  times: '×',
  div: '÷',
  pm: '±',
  mp: '∓',
  le: '≤',
  ge: '≥',
  ne: '≠',
  approx: '≈',
  infty: '∞',
  sum: '∑',
  prod: '∏',
  int: '∫',
  partial: '∂',
  nabla: '∇',
  forall: '∀',
  exist: '∃',
  infin: '∞',
  minus: '−',
  middot: '·',
  cdot: '·',
  ldots: '…',
  cdots: '⋯',
  rarr: '→',
  larr: '←',
  harr: '↔',
  rArr: '⇒',
  lArr: '⇐',
  hArr: '⇔',
};

function decodeXmlEntities(str) {
  return String(str || '').replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|([a-zA-Z]+));/g, (m, hex, dec, named) => {
    if (hex) {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    if (dec) {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    return HTML_ENTITY_MAP[named] ?? m;
  });
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 轻量无依赖 XML/MathML 树解析器（专用于 KaTeX 输出的标准 MathML）
 */
function parseMathMlTree(xml) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9:_-]+)([^>]*?)(\/?)>|([^<]+)/g;
  let match;

  while ((match = tokenRe.exec(xml)) !== null) {
    const [, closing, tagName, rawAttrs, selfClosing, text] = match;
    const parent = stack[stack.length - 1];

    if (text !== undefined) {
      if (text.length > 0) {
        parent.children.push({ tag: '#text', text: decodeXmlEntities(text) });
      }
      continue;
    }

    const tag = tagName.toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const attrs = {};
    if (rawAttrs) {
      const attrRe = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let am;
      while ((am = attrRe.exec(rawAttrs)) !== null) {
        attrs[am[1].toLowerCase()] = decodeXmlEntities(am[2] ?? am[3] ?? '');
      }
    }

    const node = { tag, attrs, children: [] };
    parent.children.push(node);
    if (!selfClosing) {
      stack.push(node);
    }
  }

  return root;
}

function elemChildren(node) {
  if (!node || !Array.isArray(node.children)) return [];
  return node.children.filter((c) => c.tag !== '#text' || c.text.trim().length > 0);
}

function getPlainText(node) {
  if (!node) return '';
  if (node.tag === '#text') return node.text || '';
  return (node.children || []).map(getPlainText).join('');
}

function findDirectChild(node, tagName) {
  return (node?.children || []).find((c) => c.tag === tagName) || null;
}

function isNaryOperator(text) {
  const t = text.trim();
  return ['∑', '∏', '∐', '∫', '∬', '∭', '∮', '∯', '∰', '⋃', '⋂', '⋁', '⋀', 'bigoplus', '⨁', '⨂'].includes(t);
}

const ACCENT_CHAR_MAP = new Map([
  ['^', '̂'],
  ['ˆ', '̂'],
  ['̂', '̂'],
  ['~', '̃'],
  ['˜', '̃'],
  ['̃', '̃'],
  ['˙', '̇'],
  ['̇', '̇'],
  ['¨', '̈'],
  ['̈', '̈'],
  ['ˇ', '̌'],
  ['̌', '̌'],
  ['˘', '̆'],
  ['̆', '̆'],
  ['´', '́'],
  ['ˊ', '́'],
  ['`', '̀'],
  ['ˋ', '̀'],
  ['→', '⃗'],
  ['⃗', '⃗'],
  ['←', '⃖'],
  ['↔', '⃡'],
]);

const OVERBAR_CHARS = new Set(['¯', 'ˉ', '‾', '―', '—', '─', '̅', '-']);
const UNDERBAR_CHARS = new Set(['_', '̲', '‾', '¯', '―']);
const GROUP_OVER_CHARS = new Set(['⏞', '︷']);
const GROUP_UNDER_CHARS = new Set(['⏟', '︸']);

const OPEN_DELIMS = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
  ['⟨', '⟩'],
  ['⌈', '⌉'],
  ['⌊', '⌋'],
  ['|', '|'],
  ['∥', '∥'],
]);

const DOUBLE_STRUCK_EXCEPTIONS = {
  C: 'ℂ',
  H: 'ℍ',
  N: 'ℕ',
  P: 'ℙ',
  Q: 'ℚ',
  R: 'ℝ',
  Z: 'ℤ',
};

const SCRIPT_EXCEPTIONS = {
  B: 'ℬ',
  E: 'ℰ',
  F: 'ℱ',
  H: 'ℋ',
  I: 'ℐ',
  L: 'ℒ',
  M: 'ℳ',
  R: 'ℛ',
  e: 'ℯ',
  g: 'ℊ',
  o: 'ℴ',
};

const FRAKTUR_EXCEPTIONS = {
  C: 'ℭ',
  H: 'ℌ',
  I: 'ℑ',
  R: 'ℜ',
  Z: 'ℨ',
};

/**
 * 将带 mathvariant 的 ASCII 字母/数字映射为标准 Unicode 数学字母数字字符，
 * 确保 Word (Cambria Math)、WPS Office 与 macOS 预览均可高保真显示 \mathbb / \mathcal / \mathfrak。
 */
function mapMathVariantChars(text, variant) {
  return Array.from(String(text || ''))
    .map((ch) => {
      const cp = ch.codePointAt(0);
      const isUpper = cp >= 65 && cp <= 90;
      const isLower = cp >= 97 && cp <= 122;
      const isDigit = cp >= 48 && cp <= 57;

      if (variant === 'double-struck') {
        if (DOUBLE_STRUCK_EXCEPTIONS[ch]) return DOUBLE_STRUCK_EXCEPTIONS[ch];
        if (isUpper) return String.fromCodePoint(0x1d538 + (cp - 65));
        if (isLower) return String.fromCodePoint(0x1d552 + (cp - 97));
        if (isDigit) return String.fromCodePoint(0x1d7d8 + (cp - 48));
      } else if (variant === 'script') {
        if (SCRIPT_EXCEPTIONS[ch]) return SCRIPT_EXCEPTIONS[ch];
        if (isUpper) return String.fromCodePoint(0x1d49c + (cp - 65));
        if (isLower) return String.fromCodePoint(0x1d4b6 + (cp - 97));
      } else if (variant === 'bold-script') {
        if (isUpper) return String.fromCodePoint(0x1d4d0 + (cp - 65));
        if (isLower) return String.fromCodePoint(0x1d4ea + (cp - 97));
      } else if (variant === 'fraktur') {
        if (FRAKTUR_EXCEPTIONS[ch]) return FRAKTUR_EXCEPTIONS[ch];
        if (isUpper) return String.fromCodePoint(0x1d504 + (cp - 65));
        if (isLower) return String.fromCodePoint(0x1d51e + (cp - 97));
      } else if (variant === 'bold-fraktur') {
        if (isUpper) return String.fromCodePoint(0x1d56c + (cp - 65));
        if (isLower) return String.fromCodePoint(0x1d586 + (cp - 97));
      }
      return ch;
    })
    .join('');
}

function makeMathRun(text, opts = {}) {
  // 剥离 KaTeX MathML 插入的不可见数学操作符（U+2061~U+2064 / 零宽空格），避免 Microsoft Word 显示为虚线豆腐块
  const clean = String(text ?? '').replace(/[\u2061-\u2064\u200B]/g, '');
  if (!clean) return '';
  // 严格遵循 ECMA-376 CT_RPr 子元素顺序：nor -> scr -> sty
  const rPrParts = [];
  if (opts.normal) rPrParts.push('<m:nor/>');
  if (opts.scr) rPrParts.push(`<m:scr m:val="${opts.scr}"/>`);
  if (opts.sty) rPrParts.push(`<m:sty m:val="${opts.sty}"/>`);
  const rPr = rPrParts.length ? `<m:rPr>${rPrParts.join('')}</m:rPr>` : '';
  return `<m:r>${rPr}<m:t xml:space="preserve">${escapeXml(clean)}</m:t></m:r>`;
}

function hasMatrixDescendant(node) {
  if (!node || node.tag === '#text') return false;
  if (node.tag === 'mtable') return true;
  return (node.children || []).some(hasMatrixDescendant);
}

function buildNaryOmml(opChar, subOmml, supOmml, bodyOmml, limLoc = 'undOvr') {
  const prParts = [
    `<m:chr m:val="${escapeXml(opChar)}"/>`,
    `<m:limLoc m:val="${limLoc}"/>`,
  ];
  if (!subOmml) prParts.push('<m:subHide m:val="1"/>');
  if (!supOmml) prParts.push('<m:supHide m:val="1"/>');
  return (
    `<m:nary><m:naryPr>${prParts.join('')}</m:naryPr>` +
    `<m:sub>${subOmml}</m:sub><m:sup>${supOmml}</m:sup><m:e>${bodyOmml}</m:e></m:nary>`
  );
}

function convertChildren(nodes, ctx) {
  let out = '';
  const list = nodes.filter((n) => n.tag !== '#text' || n.text.length > 0);

  for (let i = 0; i < list.length; i += 1) {
    const node = list[i];

    // 1. 识别大运算符（∑ / ∏ / ∫ / ∮ / ∬）携带后续被积/被加主体，生成标准 <m:nary>
    if (
      node.tag === 'munderover' ||
      node.tag === 'munder' ||
      node.tag === 'mover' ||
      node.tag === 'msubsup' ||
      node.tag === 'msub' ||
      node.tag === 'msup'
    ) {
      const kids = elemChildren(node);
      const baseNode = kids[0];
      const baseText = baseNode ? getPlainText(baseNode).trim() : '';
      if (isNaryOperator(baseText)) {
        let subOmml = '';
        let supOmml = '';
        if (node.tag === 'munderover' || node.tag === 'msubsup') {
          subOmml = kids[1] ? convertNode(kids[1], ctx) : '';
          supOmml = kids[2] ? convertNode(kids[2], ctx) : '';
        } else if (node.tag === 'munder' || node.tag === 'msub') {
          subOmml = kids[1] ? convertNode(kids[1], ctx) : '';
        } else {
          supOmml = kids[1] ? convertNode(kids[1], ctx) : '';
        }
        const isIntegral = ['∫', '∬', '∭', '∮', '∯', '∰'].includes(baseText);
        const limLoc = isIntegral || node.tag.startsWith('ms') ? 'subSup' : 'undOvr';
        // 收集同一 mrow 内后续项作为 n-ary 作用体（遇到顶层关系符 = , ; 如等号则停止，防止把右侧吞进积分号）
        let endIdx = list.length;
        for (let j = i + 1; j < list.length; j += 1) {
          const sib = list[j];
          if (sib.tag === 'mo') {
            const st = getPlainText(sib).trim();
            if (['=', '≠', '<', '>', '≤', '≥', '≈', '≡', ',', ';', '⇒', '⇔'].includes(st)) {
              endIdx = j;
              break;
            }
          }
        }
        const bodySlice = list.slice(i + 1, endIdx);
        const bodyOmml = bodySlice.length ? convertChildren(bodySlice, ctx) : makeMathRun(' ');
        out += buildNaryOmml(baseText, subOmml, supOmml, bodyOmml, limLoc);
        i = endIdx - 1;
        continue;
      }
    }

    // 2. 识别成对可伸缩定界符（特别是包裹矩阵/分段函数/组合数时的 ( ) [ ] { }），生成标准 <m:d>
    if (node.tag === 'mo') {
      const openText = getPlainText(node).trim();
      const expectedClose = OPEN_DELIMS.get(openText);
      const isStretchyOpen = node.attrs?.stretchy !== 'false' && Boolean(expectedClose);
      if (isStretchyOpen) {
        // 2a. 单侧大括号分段函数：\begin{cases} 渲染为 <mo>{</mo><mtable>...</mtable>（无右括号或空 mo）
        const nextNode = list[i + 1];
        if (openText === '{' && nextNode && hasMatrixDescendant(nextNode)) {
          const afterNext = list[i + 2];
          const afterText = afterNext && afterNext.tag === 'mo' ? getPlainText(afterNext).trim() : '';
          const closeChr = afterText === '}' ? '}' : '';
          const innerOmml = convertNode(nextNode, ctx);
          out +=
            `<m:d><m:dPr><m:begChr m:val="{"/><m:endChr m:val="${escapeXml(closeChr)}"/></m:dPr>` +
            `<m:e>${innerOmml}</m:e></m:d>`;
          i += closeChr ? 2 : 1;
          continue;
        }

        // 2b. 寻找同层匹配的闭合括号（仅当内部包含矩阵/无横线分式或显式 fence="true" 时使用 <m:d>，保持行内普通括号轻量）
        let depth = 1;
        let closeIdx = -1;
        for (let j = i + 1; j < list.length; j += 1) {
          if (list[j].tag === 'mo') {
            const t = getPlainText(list[j]).trim();
            if (t === openText && openText !== expectedClose) depth += 1;
            else if (t === expectedClose) {
              depth -= 1;
              if (depth === 0) {
                closeIdx = j;
                break;
              }
            }
          }
        }
        if (closeIdx > i + 1) {
          const inside = list.slice(i + 1, closeIdx);
          const needsStretchy =
            inside.some((n) => hasMatrixDescendant(n) || n.tag === 'mfrac') ||
            node.attrs?.fence === 'true';
          if (needsStretchy) {
            const innerOmml = convertChildren(inside, ctx);
            out +=
              `<m:d><m:dPr><m:begChr m:val="${escapeXml(openText)}"/><m:endChr m:val="${escapeXml(expectedClose)}"/></m:dPr>` +
              `<m:e>${innerOmml}</m:e></m:d>`;
            i = closeIdx;
            continue;
          }
        }
      }
    }

    out += convertNode(node, ctx);
  }

  return out;
}

function convertNode(node, ctx) {
  if (!node) return '';
  if (node.tag === '#text') {
    const t = node.text;
    return t && t.trim() ? makeMathRun(t) : '';
  }

  const tag = node.tag;
  const kids = elemChildren(node);

  switch (tag) {
    case 'math': {
      const sem = findDirectChild(node, 'semantics');
      if (sem) return convertNode(sem, ctx);
      return convertChildren(kids, ctx);
    }

    case 'semantics': {
      // 关键修复：仅取 <semantics> 的直接首个非 <annotation> 子节点，绝不递归钻进 <mtable> 内部！
      const contentKids = kids.filter((c) => c.tag !== 'annotation' && c.tag !== 'annotation-xml');
      return convertChildren(contentKids, ctx);
    }

    case 'annotation':
    case 'annotation-xml':
      return '';

    case 'mrow':
    case 'mstyle':
    case 'mpadded':
    case 'mphantom':
    case 'menclose':
      return convertChildren(kids, ctx);

    case 'mspace':
      return makeMathRun(' ');

    case 'mi': {
      const txt = getPlainText(node);
      if (!txt) return '';
      const variant = node.attrs?.mathvariant || '';
      if (variant === 'double-struck') {
        return makeMathRun(mapMathVariantChars(txt, 'double-struck'), {
          scr: 'double-struck',
          sty: 'p',
        });
      }
      if (variant === 'script' || variant === 'bold-script') {
        return makeMathRun(mapMathVariantChars(txt, variant), {
          scr: 'script',
          sty: variant === 'bold-script' ? 'b' : 'p',
        });
      }
      if (variant === 'fraktur' || variant === 'bold-fraktur') {
        return makeMathRun(mapMathVariantChars(txt, variant), {
          scr: 'fraktur',
          sty: variant === 'bold-fraktur' ? 'b' : 'p',
        });
      }
      if (variant === 'sans-serif' || variant === 'bold-sans-serif' || variant === 'sans-serif-italic') {
        const sty =
          variant === 'bold-sans-serif' ? 'b' : variant === 'sans-serif-italic' ? 'i' : 'p';
        return makeMathRun(txt, { scr: 'sans-serif', sty });
      }
      if (variant === 'monospace') {
        return makeMathRun(txt, { scr: 'monospace', sty: 'p' });
      }
      if (variant === 'bold' || variant === 'bold-italic') {
        return makeMathRun(txt, { sty: variant === 'bold' ? 'b' : 'bi' });
      }
      const codePointLen = Array.from(txt).length;
      if (variant === 'normal' || codePointLen > 1) {
        return makeMathRun(txt, { normal: true });
      }
      return makeMathRun(txt);
    }

    case 'mn': {
      const txt = getPlainText(node);
      return makeMathRun(txt, { normal: true });
    }

    case 'mo': {
      // KaTeX 会将 \overset{\text{def}}{=} 输出为嵌套 <mo><mover>...</mover></mo>，有子元素时递归转换
      if (kids.some((c) => c.tag !== '#text')) {
        return convertChildren(kids, ctx);
      }
      const txt = getPlainText(node);
      if (!txt) return '';
      return makeMathRun(txt, { normal: true });
    }

    case 'mtext':
    case 'ms': {
      const txt = getPlainText(node);
      return makeMathRun(txt, { normal: true });
    }

    case 'msup': {
      const [base, sup] = kids;
      const baseOmml = base ? convertNode(base, ctx) : makeMathRun(' ');
      const supOmml = sup ? convertNode(sup, ctx) : '';
      return `<m:sSup><m:e>${baseOmml}</m:e><m:sup>${supOmml}</m:sup></m:sSup>`;
    }

    case 'msub': {
      const [base, sub] = kids;
      const baseOmml = base ? convertNode(base, ctx) : makeMathRun(' ');
      const subOmml = sub ? convertNode(sub, ctx) : '';
      return `<m:sSub><m:e>${baseOmml}</m:e><m:sub>${subOmml}</m:sub></m:sSub>`;
    }

    case 'msubsup': {
      const [base, sub, sup] = kids;
      const baseOmml = base ? convertNode(base, ctx) : makeMathRun(' ');
      const subOmml = sub ? convertNode(sub, ctx) : '';
      const supOmml = sup ? convertNode(sup, ctx) : '';
      return `<m:sSubSup><m:e>${baseOmml}</m:e><m:sub>${subOmml}</m:sub><m:sup>${supOmml}</m:sup></m:sSubSup>`;
    }

    case 'mfrac': {
      const [num, den] = kids;
      const numOmml = num ? convertNode(num, ctx) : makeMathRun(' ');
      const denOmml = den ? convertNode(den, ctx) : makeMathRun(' ');
      const lineThick = (node.attrs?.linethickness || '').trim();
      const isNoBar = lineThick === '0' || lineThick === '0px' || lineThick === '0pt';
      const fPr = isNoBar ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : '';
      return `<m:f>${fPr}<m:num>${numOmml}</m:num><m:den>${denOmml}</m:den></m:f>`;
    }

    case 'msqrt': {
      const bodyOmml = convertChildren(kids, ctx);
      return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${bodyOmml}</m:e></m:rad>`;
    }

    case 'mroot': {
      const [body, degree] = kids;
      const bodyOmml = body ? convertNode(body, ctx) : makeMathRun(' ');
      const degOmml = degree ? convertNode(degree, ctx) : '';
      return `<m:rad><m:deg>${degOmml}</m:deg><m:e>${bodyOmml}</m:e></m:rad>`;
    }

    case 'mover': {
      const [base, over] = kids;
      const baseOmml = base ? convertNode(base, ctx) : makeMathRun(' ');
      const overText = over ? getPlainText(over).trim() : '';
      if (OVERBAR_CHARS.has(overText)) {
        return `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr><m:e>${baseOmml}</m:e></m:bar>`;
      }
      if (GROUP_OVER_CHARS.has(overText)) {
        return `<m:groupChr><m:groupChrPr><m:chr m:val="⏞"/><m:pos m:val="top"/><m:vertJc m:val="bot"/></m:groupChrPr><m:e>${baseOmml}</m:e></m:groupChr>`;
      }
      if (ACCENT_CHAR_MAP.has(overText)) {
        const chr = ACCENT_CHAR_MAP.get(overText);
        return `<m:acc><m:accPr><m:chr m:val="${escapeXml(chr)}"/></m:accPr><m:e>${baseOmml}</m:e></m:acc>`;
      }
      const overOmml = over ? convertNode(over, ctx) : '';
      return `<m:limUpp><m:e>${baseOmml}</m:e><m:lim>${overOmml}</m:lim></m:limUpp>`;
    }

    case 'munder': {
      const [base, under] = kids;
      const baseOmml = base ? convertNode(base, ctx) : makeMathRun(' ');
      const underText = under ? getPlainText(under).trim() : '';
      if (UNDERBAR_CHARS.has(underText)) {
        return `<m:bar><m:barPr><m:pos m:val="bot"/></m:barPr><m:e>${baseOmml}</m:e></m:bar>`;
      }
      if (GROUP_UNDER_CHARS.has(underText)) {
        return `<m:groupChr><m:groupChrPr><m:chr m:val="⏟"/><m:pos m:val="bot"/><m:vertJc m:val="top"/></m:groupChrPr><m:e>${baseOmml}</m:e></m:groupChr>`;
      }
      const underOmml = under ? convertNode(under, ctx) : '';
      return `<m:limLow><m:e>${baseOmml}</m:e><m:lim>${underOmml}</m:lim></m:limLow>`;
    }

    case 'munderover': {
      const [base, under, over] = kids;
      const baseOmml = base ? convertNode(base, ctx) : makeMathRun(' ');
      const underOmml = under ? convertNode(under, ctx) : '';
      const overOmml = over ? convertNode(over, ctx) : '';
      const low = `<m:limLow><m:e>${baseOmml}</m:e><m:lim>${underOmml}</m:lim></m:limLow>`;
      return `<m:limUpp><m:e>${low}</m:e><m:lim>${overOmml}</m:lim></m:limUpp>`;
    }

    case 'mtable': {
      const rows = kids.filter((k) => k.tag === 'mtr' || k.tag === 'mlabeledtr');
      if (rows.length === 0) return '';
      const parsedRows = rows.map((row) =>
        elemChildren(row)
          .filter((c) => c.tag === 'mtd')
          .map((cell) => convertChildren(elemChildren(cell), ctx))
      );
      const colCount = Math.max(1, ...parsedRows.map((r) => r.length));
      const rawAligns = (node.attrs?.columnalign || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const mcsXml = Array.from({ length: colCount }, (_, idx) => {
        const a = rawAligns[idx] || rawAligns[rawAligns.length - 1] || 'center';
        const jc = a === 'left' || a === 'right' ? a : 'center';
        return `<m:mc><m:mcPr><m:count m:val="1"/><m:mcJc m:val="${jc}"/></m:mcPr></m:mc>`;
      }).join('');
      const mPr = `<m:mPr><m:mcs>${mcsXml}</m:mcs></m:mPr>`;
      const mrXml = parsedRows
        .map((cells) => {
          const padded = [...cells];
          while (padded.length < colCount) padded.push('');
          return `<m:mr>${padded.map((c) => `<m:e>${c}</m:e>`).join('')}</m:mr>`;
        })
        .join('');
      return `<m:m>${mPr}${mrXml}</m:m>`;
    }

    case 'mfenced': {
      const open = node.attrs?.open ?? '(';
      const close = node.attrs?.close ?? ')';
      const inner = convertChildren(kids, ctx);
      return `<m:d><m:dPr><m:begChr m:val="${escapeXml(open)}"/><m:endChr m:val="${escapeXml(close)}"/></m:dPr><m:e>${inner}</m:e></m:d>`;
    }

    default:
      return convertChildren(kids, ctx);
  }
}

/**
 * 将 LaTeX 字符串编译为 Word 原生 <m:oMath> XML 片段（永不抛异常）
 * @param {string} tex LaTeX 公式源码
 * @param {boolean} displayMode 是否为块级公式
 * @returns {string}
 */
export function latexToOmmlXml(tex, displayMode = false) {
  const source = String(tex || '').trim();
  if (!source) return '';

  try {
    const mathml = katex.renderToString(source, {
      output: 'mathml',
      throwOnError: false,
      strict: 'ignore',
      displayMode: Boolean(displayMode),
    });
    const tree = parseMathMlTree(mathml);
    const mathNode = tree.children.find((c) => c.tag === 'math') || tree;
    const inner = convertNode(mathNode, { displayMode });
    if (inner && inner.trim()) {
      return `<m:oMath>${inner}</m:oMath>`;
    }
  } catch {
    // 兜底：保留原始公式文本进原生公式对象，绝不静默丢内容
  }

  return `<m:oMath>${makeMathRun(source, { normal: true })}</m:oMath>`;
}
