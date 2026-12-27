/**
 * 核心转换调度模块（清洗 -> 复杂度熔断 -> 样式归一化 -> 标题编号 -> 预处理 -> markdown-docx 编译 -> DOCX 后处理）
 */

import markdownDocx, { Packer } from 'markdown-docx';
import { cleanAiMarkdown } from '../../shared/cleaner.js';
import { applyHeadingNumbering } from '../../shared/markdown/heading-numbering.js';
import { resolveStyleOptions } from '../../shared/style/normalizer.js';
import { postprocessDocx } from '../docx/index.js';
import { assertWithinComplexityLimits, DocumentLimitError } from './limits.js';
import { prepareMarkdownForDocx, buildFallbackMarkdown } from './prepare.js';

export { DocumentLimitError };

const SAFE_DOCX_OPTIONS = {
  // 与前端实时预览保持严格一致：启用 GFM 与单回车软换行（breaks: true -> <w:br/>）
  gfm: true,
  breaks: true,
  // 禁用服务端自动读取本地文件与外链抓图，彻底封堵 LFI / SSRF / 未捕获请求异常宕机
  ignoreImage: true,
  ignoreHtml: true,
  imageAdapter: async () => null,
  theme: {
    // 关闭多余 MdSpace 空段落生成，消除每两段之间强插隐形空回车
    collapseEmptyLines: true,
  },
};

/**
 * 将任意 AI 回复文本转换为标准 Word (.docx) Buffer
 * @param {string} rawMarkdown 原始粘贴内容
 * @param {object} [options]
 * @param {object} [options.clean] 清洗开关
 * @param {object} [options.style] 排版预设与微调参数
 */
export async function convertMarkdownToDocx(rawMarkdown, options = {}) {
  const startedAt = Date.now();
  const { cleaned, stats } = cleanAiMarkdown(rawMarkdown, options.clean || {});

  assertWithinComplexityLimits(cleaned, stats);

  const resolvedStyle = resolveStyleOptions(options.style || {});
  const numberedMd = applyHeadingNumbering(cleaned, resolvedStyle.headingNumbering);
  const prepared = prepareMarkdownForDocx(numberedMd);
  const markdownToCompile = prepared.markdown || ' ';

  let rawDocxBuffer;
  let usedFallback = false;
  let fallbackReason = '';
  let postExtras = prepared.extras;

  try {
    const doc = await markdownDocx(markdownToCompile, SAFE_DOCX_OPTIONS);
    rawDocxBuffer = await Packer.toBuffer(doc);
  } catch (err) {
    usedFallback = true;
    fallbackReason = `compile:${err?.name || 'Error'}`;
    postExtras = { ommlEntries: [], inlineHtmlEntries: [], orderedListStarts: [] };
    console.warn(`[converter] 主编译降级: ${err?.name || 'Error'}: ${String(err?.message || '').slice(0, 120)}`);
    const fallbackMd = buildFallbackMarkdown(cleaned || rawMarkdown);
    const fallbackDoc = await markdownDocx(fallbackMd, SAFE_DOCX_OPTIONS);
    rawDocxBuffer = await Packer.toBuffer(fallbackDoc);
  }

  let finalBuffer = rawDocxBuffer;
  try {
    finalBuffer = await postprocessDocx(rawDocxBuffer, resolvedStyle, postExtras);
  } catch (err) {
    usedFallback = true;
    fallbackReason = fallbackReason || `postprocess:${err?.name || 'Error'}`;
    console.warn(`[converter] 后处理降级: ${err?.name || 'Error'}: ${String(err?.message || '').slice(0, 120)}`);
    finalBuffer = rawDocxBuffer;
  }

  return {
    buffer: finalBuffer,
    cleaned,
    stats,
    style: resolvedStyle,
    usedFallback,
    fallbackReason,
    durationMs: Date.now() - startedAt,
  };
}
