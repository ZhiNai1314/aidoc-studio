/**
 * 核心转换兼容入口（薄转发层，真实实现位于 src/converter/*）
 */

export { convertMarkdownToDocx, DocumentLimitError } from './converter/index.js';
