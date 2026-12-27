/**
 * Word (.docx) XML 后处理流水线总控模块
 */

import JSZip from 'jszip';
import { resolveStyleOptions } from '../../shared/style/normalizer.js';
import { patchStylesXml } from './styles.js';
import { patchNumberingXml } from './numbering.js';
import { patchDocumentXml } from './document.js';
import { injectHeaderText, injectPageNumbers } from './header-footer.js';
import { ensureUpdateFields } from './zip-rels.js';

/**
 * 对 markdown-docx 生成的 Buffer 执行精细化 XML 后处理
 * @param {Buffer} docxBuffer
 * @param {object} [styleOptions]
 * @param {object} [extras]
 * @returns {Promise<Buffer>}
 */
export async function postprocessDocx(docxBuffer, styleOptions = {}, extras = {}) {
  const cfg = resolveStyleOptions(styleOptions);
  const zip = await JSZip.loadAsync(docxBuffer);

  const stylesFile = zip.file('word/styles.xml');
  if (stylesFile) {
    const stylesXml = await stylesFile.async('string');
    zip.file('word/styles.xml', patchStylesXml(stylesXml, cfg));
  }

  const numberingFile = zip.file('word/numbering.xml');
  if (numberingFile && Array.isArray(extras.orderedListStarts) && extras.orderedListStarts.length > 0) {
    const numberingXml = await numberingFile.async('string');
    zip.file('word/numbering.xml', patchNumberingXml(numberingXml, extras.orderedListStarts));
  }

  const docFile = zip.file('word/document.xml');
  if (docFile) {
    const docXml = await docFile.async('string');
    zip.file('word/document.xml', patchDocumentXml(docXml, cfg, extras));
  }

  if (cfg.pageNumber || cfg.footerText) {
    await injectPageNumbers(zip, cfg);
  }

  if (cfg.includeToc) {
    await ensureUpdateFields(zip);
  }

  // 后注入页眉与水印确保 <w:headerReference> 严格排在 <w:footerReference> 之前
  if (cfg.headerText || cfg.watermarkText) {
    await injectHeaderText(zip, cfg);
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 1 },
  });
}
