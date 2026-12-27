/**
 * 数学公式与美元金额确定性扫描器（前后端同构纯函数）
 */

// 常见无需包裹在 $$ 内但经常被 AI 裸写的独立 LaTeX 数学环境
export const BARE_LATEX_ENVS = [
  'equation',
  'align',
  'aligned',
  'gather',
  'gathered',
  'cases',
  'dcases',
  'matrix',
  'pmatrix',
  'bmatrix',
  'Bmatrix',
  'vmatrix',
  'Vmatrix',
  'split',
  'multline',
  'eqnarray',
  'array',
];

export const BARE_ENV_REGEX = new RegExp(
  `\\\\begin\\{(${BARE_LATEX_ENVS.join('|')})(\\*?)\\}[\\s\\S]*?\\\\end\\{\\1\\2\\}`,
  'g'
);

/**
 * 将 KaTeX 不原生支持的 LaTeX 环境（eqnarray / multline）安全规整为 aligned / gathered
 */
export function normalizeUnsupportedLatexEnvs(tex) {
  let out = String(tex || '');
  out = out.replace(/\\begin\{eqnarray\*?\}([\s\S]*?)\\end\{eqnarray\*?\}/g, (_, body) => {
    const normalized = body.replace(/&\s*=\s*&/g, '&=');
    return `\\begin{aligned}${normalized}\\end{aligned}`;
  });
  out = out.replace(/\\begin\{multline\*?\}([\s\S]*?)\\end\{multline\*?\}/g, (_, body) => {
    return `\\begin{gathered}${body}\\end{gathered}`;
  });
  return out;
}

/**
 * 判断位于 `$...$` 内部的内容是否明显是货币金额跨度（例如 `$10到$30`、`预算$100，满足...`、`$20 per month`）
 * 注意：不误伤纯数字公式 `$252$`（如来自 `\(252\)`）与数学变量 `$2k$`，仅拦截带货币单位、中文散文衔接或英文计价词的跨度。
 */
export function isLikelyCurrencySpan(inner) {
  const trimmed = String(inner || '').trim();
  if (!trimmed) return true;
  // 1. 明确带货币或中文量级单位（$100元、$50USD、$20万；不拦孤立 $2k$ / $4M$ 以免误伤偶奇与维度公式）
  if (/^\d+(?:[.,]\d+)?\s*(?:美元|美金|元|刀|块|USD|RMB|CNY|HKD|EUR|GBP|JPY|万|亿)(?:\b|$)/i.test(trimmed)) {
    return true;
  }
  // 2. 数字开头紧接全角中文标点或汉字（如 "100，满足"、"10到"、"50（原价"、"10元起"），无论后文是否出现等号均属货币跨度
  if (/^\d+(?:[.,]\d+)?\s*[\u4e00-\u9fa5，。、；：！？（）【】《》“”‘’～—–]/.test(trimmed)) {
    return true;
  }
  // 3. 数字开头后跟常见英文计价/区间连接词（如 "10 to 30"、"20 per month"、"0.01/1K tokens"、"5 each"）
  if (
    /^\d+(?:[.,]\d+)?(?:\s*\/\s*[0-9a-zA-Z%]+)?\s*(?:[kKmMbBtT]\b)?\s+\b(?:to|and|or|per|each|for|at|in|of|from|vs|a|an|month|monthly|year|yearly|day|daily|hour|week|user|users|seat|seats|token|tokens|million|billion|thousand|total|off|only|approx|about|around)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  // 4. 数字（含可选 k/M 缩写）紧接区间/分隔符号且不含典型数学运算（如 "10/"、"10-30"、"20k~"、"100, "）
  if (
    /^\d+(?:[.,]\d+)?\s*(?:[kKmMbB])?\s*(?:[~～/,(（]|[-—–](?:\s|$|\d))/.test(trimmed) &&
    !/[\\^_=<>±×÷≤≥≠≈∞∑∫∏√∂∇]/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function countPrecedingBackslashes(str, idx) {
  let count = 0;
  for (let k = idx - 1; k >= 0 && str[k] === '\\'; k -= 1) {
    count += 1;
  }
  return count;
}

function findNextSingleDollar(line, fromIdx) {
  for (let j = fromIdx; j < line.length; j += 1) {
    if (line[j] !== '$') continue;
    if (countPrecedingBackslashes(line, j) % 2 === 1) continue;
    if (line[j + 1] === '$') {
      while (j + 1 < line.length && line[j + 1] === '$') j += 1;
      continue;
    }
    return j;
  }
  return -1;
}

/**
 * 单行确定性扫描紧致行内公式 `$...$`：
 * 当某个 `$` 属于货币符号（如 `预算约$100，满足$x > 0$时成立`）或带首尾空格时，
 * 仅步进当前单个 `$`（i += 1），绝不吞掉后续真实公式的起始 `$`。
 */
export function replaceInlineDollarMath(text, replacer) {
  return String(text || '')
    .split('\n')
    .map((line) => {
      if (!line.includes('$')) return line;
      let out = '';
      let i = 0;
      while (i < line.length) {
        if (line[i] !== '$') {
          out += line[i];
          i += 1;
          continue;
        }
        if (countPrecedingBackslashes(line, i) % 2 === 1) {
          out += '$';
          i += 1;
          continue;
        }
        if (line[i + 1] === '$') {
          let end = i + 2;
          while (end < line.length && line[end] === '$') end += 1;
          out += line.slice(i, end);
          i = end;
          continue;
        }
        const closeIdx = findNextSingleDollar(line, i + 1);
        if (closeIdx === -1) {
          out += line.slice(i);
          break;
        }
        const inner = line.slice(i + 1, closeIdx);
        if (!inner || /^\s|\s$/.test(inner) || isLikelyCurrencySpan(inner)) {
          out += '$';
          i += 1;
          continue;
        }
        out += replacer(inner, line.slice(i, closeIdx + 1));
        i = closeIdx + 1;
      }
      return out;
    })
    .join('\n');
}

/**
 * 判断一段位于 `$ ... $` 中的内容是否像真正的数学公式（用于安全收紧带空格行内公式，避免误伤 `$100` 货币写法）
 */
export function looksLikeMath(inner) {
  const trimmed = String(inner || '').trim();
  if (!trimmed || trimmed.length > 260) return false;
  if (isLikelyCurrencySpan(trimmed)) return false;
  // 含有典型 LaTeX 命令、上下标、运算符、希腊字母、单字母变量或纯数字
  if (/[\\^_=<>±×÷≤≥≠≈∞∑∫∏√∂∇α-ωΑ-Ω]/.test(trimmed)) return true;
  if (/^[a-zA-Z](?:_[a-zA-Z0-9]+|\^[a-zA-Z0-9]+)?$/.test(trimmed)) return true;
  if (/^\d+(?:\.\d+)?%?$/.test(trimmed)) return true;
  if (/[a-zA-Z0-9)\]}]\s*[+\-*/=]\s*[a-zA-Z0-9(\[{]/.test(trimmed)) return true;
  return false;
}

/**
 * 单行确定性收紧带首尾空格的行内公式（如 `$ y^2$` -> `$y^2$`），同样不因前置货币 `$100` 吞掉后续公式定界符
 */
export function tightenSpacedInlineDollarMath(text) {
  return String(text || '')
    .split('\n')
    .map((line) => {
      if (!line.includes('$')) return line;
      let out = '';
      let i = 0;
      while (i < line.length) {
        if (line[i] !== '$') {
          out += line[i];
          i += 1;
          continue;
        }
        if (countPrecedingBackslashes(line, i) % 2 === 1) {
          out += '$';
          i += 1;
          continue;
        }
        if (line[i + 1] === '$') {
          let end = i + 2;
          while (end < line.length && line[end] === '$') end += 1;
          out += line.slice(i, end);
          i = end;
          continue;
        }
        const closeIdx = findNextSingleDollar(line, i + 1);
        if (closeIdx === -1) {
          out += line.slice(i);
          break;
        }
        const inner = line.slice(i + 1, closeIdx);
        const trimmed = inner.trim();
        if (!trimmed) {
          out += '$';
          i += 1;
          continue;
        }
        if (trimmed === inner) {
          if (isLikelyCurrencySpan(trimmed)) {
            out += '$';
            i += 1;
          } else {
            out += line.slice(i, closeIdx + 1);
            i = closeIdx + 1;
          }
          continue;
        }
        if (looksLikeMath(trimmed)) {
          out += `$${trimmed}$`;
          i = closeIdx + 1;
        } else {
          out += '$';
          i += 1;
        }
      }
      return out;
    })
    .join('\n');
}

/**
 * 保护表格行内公式里的竖线（如 $P(A|B)$、$\|x\|$），防止 Markdown 表格按 `|` 劈裂丢列
 */
export function escapePipesInsideTableMath(body) {
  return String(body || '')
    .replace(/\\\|/g, '\\Vert ')
    .replace(/(?<!\\)\|/g, '\\vert ');
}

/**
 * 清理表格行内部公式与 <br> 换行标签（表格单元格内严禁出现真实换行，否则会拆断 Markdown 表格）
 */
export function normalizeTableRowMath(line) {
  let result = line;
  // 单元格内常见的 HTML <br> 转为私用区安全换行标记 \uE00B（不触碰 JS 正则行终止符，预览转 <br>，Word 转 <w:br/>）
  result = result.replace(/<br\s*\/?>/gi, '\uE00B');
  // 单元格里的 \[ ... \] -> $...$
  result = result.replace(/\\\[([\s\S]*?)\\\]/g, (_, body) => {
    const compact = escapePipesInsideTableMath(
      normalizeUnsupportedLatexEnvs(body).replace(/\s*\n\s*/g, ' ').trim()
    );
    return compact ? `$${compact}$` : '';
  });
  // 单元格里的 $$ ... $$ -> $...$
  result = result.replace(/\$\$([\s\S]*?)\$\$/g, (_, body) => {
    const compact = escapePipesInsideTableMath(
      normalizeUnsupportedLatexEnvs(body).replace(/\s*\n\s*/g, ' ').trim()
    );
    return compact ? `$${compact}$` : '';
  });
  // 单元格里的 \( ... \) -> $...$
  result = result.replace(/\\\((.*?)\\\)/g, (_, body) => {
    const compact = escapePipesInsideTableMath(normalizeUnsupportedLatexEnvs(body).trim());
    return compact ? `$${compact}$` : '';
  });
  // 单元格里已有的行内 $...$ 同样保护内部竖线（使用确定性扫描，避免同行货币 $100 干扰）
  result = replaceInlineDollarMath(result, (body, rawMatch) => {
    if (!body.includes('|')) return rawMatch;
    return `$${escapePipesInsideTableMath(body)}$`;
  });
  return result;
}
