/**
 * 文档结构复杂度熔断守卫（防低配容器 OOM，领域语义错误与 HTTP 协议解耦）
 */

import { extractFencedCodeBlocks } from '../../shared/markdown/fence.js';

export const COMPLEXITY_LIMITS = {
  maxChars: 150_000,
  maxMathNodes: 450,
  maxTableCells: 3_500,
};

export class DocumentLimitError extends Error {
  constructor(message, code = 'DOCUMENT_LIMIT_EXCEEDED') {
    super(message);
    this.name = 'DocumentLimitError';
    this.code = code;
    // 兼容历史直接捕获 err.statusCode 的调用方；HTTP 层优先按 DocumentLimitError 映射 413
    this.statusCode = 413;
  }
}

/**
 * 估算 Markdown 表格单元格总数（先跳过围栏代码块，防日志/ASCII 表格误触熔断）
 */
export function countTableCells(markdown) {
  const { text: withoutCode } = extractFencedCodeBlocks(String(markdown || ''), () => '');
  let cells = 0;
  for (const line of withoutCode.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') && !trimmed.endsWith('|')) continue;
    const pipes = (trimmed.match(/\|/g) || []).length;
    if (pipes >= 2) {
      cells += Math.max(0, pipes - 1);
    }
  }
  return cells;
}

/**
 * 校验清洗后的文档是否超出单次处理复杂度上限
 */
export function assertWithinComplexityLimits(cleaned, stats, limits = COMPLEXITY_LIMITS) {
  if (stats.chars > limits.maxChars) {
    throw new DocumentLimitError(
      `文档字数超过单次上限（最大支持 ${limits.maxChars.toLocaleString()} 字），请分段导出`,
      'MAX_CHARS_EXCEEDED'
    );
  }
  const totalMath = stats.inlineMath + stats.blockMath;
  if (totalMath > limits.maxMathNodes) {
    throw new DocumentLimitError(
      `单次公式数量超过上限（最多支持 ${limits.maxMathNodes} 个公式），请分章节导出`,
      'MAX_MATH_EXCEEDED'
    );
  }
  const tableCells = countTableCells(cleaned);
  if (tableCells > limits.maxTableCells) {
    throw new DocumentLimitError(
      `单次表格单元格数量超过上限（最多支持 ${limits.maxTableCells} 格），请分篇导出`,
      'MAX_TABLE_CELLS_EXCEEDED'
    );
  }
}
