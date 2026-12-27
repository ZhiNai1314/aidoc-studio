/**
 * 前后端共用排版预设兼容聚合入口（薄转发层，单一事实源位于 shared/style/* 与 shared/markdown/*）
 */

export * from './style/tokens.js';
export * from './style/resolvers.js';
export { applyHeadingNumbering } from './markdown/heading-numbering.js';
