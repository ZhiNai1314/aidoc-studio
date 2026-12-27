/**
 * Word (.docx) 后处理兼容入口（薄转发层，真实实现位于 src/docx/* 与 shared/style/normalizer.js）
 */

export { STYLE_PRESETS, resolveStyleOptions } from '../shared/style/normalizer.js';
export { postprocessDocx } from './docx/index.js';
