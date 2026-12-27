/**
 * word/styles.xml 样式表精细补丁模块
 */

import { SHARED_CODE_THEMES } from '../../shared/style/tokens.js';
import { resolveHeadingSizes, resolveParagraphSpacing } from '../../shared/style/resolvers.js';
import { ptToHalfPt, buildSpacingAttrs, buildRFonts, replaceStyleBlock } from './xml-utils.js';

/**
 * 更新 word/styles.xml：字体、字号、行距、标题色阶、代码块、引用块与空白间距
 */
export function patchStylesXml(stylesXml, cfg) {
  const bodySz = ptToHalfPt(cfg.fontSize);
  const tableSz = ptToHalfPt(cfg.tableFontSize);
  const spacingAttrs = buildSpacingAttrs(cfg.lineSpacing);
  const bodyFonts = buildRFonts(cfg.cnFont, cfg.enFont);

  let xml = stylesXml;

  // 1. 更新文档全局默认字体、字号与行距
  xml = xml.replace(
    /<w:rPrDefault>[\s\S]*?<\/w:rPrDefault>/,
    `<w:rPrDefault><w:rPr>${bodyFonts}<w:color w:val="${cfg.bodyColor}"/><w:sz w:val="${bodySz}"/><w:szCs w:val="${bodySz}"/></w:rPr></w:rPrDefault>`
  );
  xml = xml.replace(
    /<w:pPrDefault>[\s\S]*?<\/w:pPrDefault>/,
    `<w:pPrDefault><w:pPr><w:spacing ${spacingAttrs}/></w:pPr></w:pPrDefault>`
  );

  // 2. 更新正文、列表、表格单元格、表格表头样式
  xml = replaceStyleBlock(
    xml,
    'Normal',
    `<w:pPr><w:spacing ${spacingAttrs}/></w:pPr>`,
    `<w:rPr>${bodyFonts}<w:color w:val="${cfg.bodyColor}"/><w:sz w:val="${bodySz}"/><w:szCs w:val="${bodySz}"/></w:rPr>`
  );

  const paraGap =
    cfg.paragraphSpacingResolved ||
    resolveParagraphSpacing(cfg.paragraphSpacing, null, 'standard');
  const paraLineAttrs =
    paraGap.unit === 'lines'
      ? ` w:beforeLines="${paraGap.beforeLines}" w:afterLines="${paraGap.afterLines}"`
      : '';

  const bodyJcXml = cfg.bodyAlign === 'justify' ? '<w:jc w:val="both"/>' : '';

  xml = replaceStyleBlock(
    xml,
    'MdParagraph',
    `<w:pPr><w:spacing w:before="${paraGap.beforeTwips}" w:after="${paraGap.afterTwips}"${paraLineAttrs} ${spacingAttrs}/>${bodyJcXml}</w:pPr>`,
    `<w:rPr>${bodyFonts}<w:color w:val="${cfg.bodyColor}"/><w:sz w:val="${bodySz}"/><w:szCs w:val="${bodySz}"/></w:rPr>`
  );

  xml = replaceStyleBlock(
    xml,
    'MdListItem',
    `<w:pPr><w:spacing w:before="40" w:after="60" ${spacingAttrs}/><w:ind w:left="480" w:hanging="240"/></w:pPr>`,
    `<w:rPr>${bodyFonts}<w:color w:val="${cfg.bodyColor}"/><w:sz w:val="${bodySz}"/><w:szCs w:val="${bodySz}"/></w:rPr>`
  );

  xml = replaceStyleBlock(
    xml,
    'MdTableHeader',
    `<w:pPr><w:spacing w:before="40" w:after="40" w:line="260" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>`,
    `<w:rPr>${bodyFonts}<w:b/><w:bCs/><w:color w:val="${cfg.bodyColor}"/><w:sz w:val="${tableSz}"/><w:szCs w:val="${tableSz}"/></w:rPr>`
  );

  xml = replaceStyleBlock(
    xml,
    'MdTableCell',
    `<w:pPr><w:spacing w:before="40" w:after="40" w:line="260" w:lineRule="auto"/></w:pPr>`,
    `<w:rPr>${bodyFonts}<w:color w:val="${cfg.bodyColor}"/><w:sz w:val="${tableSz}"/><w:szCs w:val="${tableSz}"/></w:rPr>`
  );

  // 3. 压缩 markdown-docx 插入的 MdSpace 段落，避免段落间产生过大空白
  xml = replaceStyleBlock(
    xml,
    'MdSpace',
    '<w:pPr><w:spacing w:before="0" w:after="0" w:line="100" w:lineRule="exact"/></w:pPr>',
    '<w:rPr><w:sz w:val="8"/><w:szCs w:val="8"/></w:rPr>'
  );

  // 3.5 修复 markdown-docx 给 MdFootnote 正文整段强加的 superScript
  xml = replaceStyleBlock(
    xml,
    'MdFootnote',
    `<w:pPr><w:spacing w:before="20" w:after="40" w:line="240" w:lineRule="auto"/></w:pPr>`,
    `<w:rPr>${bodyFonts}<w:color w:val="${cfg.bodyColor}"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>`
  );

  // 4. 优化代码块与引用块视觉质感
  const codeThemeDef = SHARED_CODE_THEMES[cfg.codeTheme] || SHARED_CODE_THEMES.light;
  const codeBorderXml =
    codeThemeDef.border === 'none'
      ? `<w:pBdr><w:left w:val="single" w:color="${codeThemeDef.leftBorder}" w:sz="12" w:space="8"/></w:pBdr>`
      : `<w:pBdr><w:top w:val="single" w:color="${codeThemeDef.border}" w:sz="4" w:space="6"/><w:left w:val="single" w:color="${codeThemeDef.leftBorder}" w:sz="12" w:space="8"/><w:bottom w:val="single" w:color="${codeThemeDef.border}" w:sz="4" w:space="6"/><w:right w:val="single" w:color="${codeThemeDef.border}" w:sz="4" w:space="6"/></w:pBdr>`;
  const codeShdXml =
    codeThemeDef.bg === 'FFFFFF' ? '' : `<w:shd w:fill="${codeThemeDef.bg}" w:val="clear"/>`;

  xml = replaceStyleBlock(
    xml,
    'MdCode',
    `<w:pPr>${codeBorderXml}${codeShdXml}<w:spacing w:before="120" w:after="120" w:line="260" w:lineRule="auto"/></w:pPr>`,
    `<w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="${cfg.cnFont}" w:cs="Consolas"/><w:color w:val="${codeThemeDef.color}"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr>`
  );

  xml = replaceStyleBlock(
    xml,
    'MdCodespan',
    null,
    `<w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="${cfg.cnFont}" w:cs="Consolas"/><w:color w:val="${cfg.codeColor || '1E3A5F'}"/><w:shd w:val="clear" w:fill="${cfg.codeBg || 'F1F5F9'}"/></w:rPr>`
  );

  xml = replaceStyleBlock(
    xml,
    'MdDel',
    null,
    `<w:rPr><w:strike/><w:color w:val="64748B"/></w:rPr>`
  );

  const quoteColor = cfg.quoteBorder || (cfg.tableMode === 'three-line' ? '475569' : '1E3A5F');
  let quotePPr;
  let quoteRPr;
  if (cfg.quoteStyle === 'academic') {
    const kaitiFonts = buildRFonts('楷体', cfg.enFont);
    quotePPr = `<w:pPr><w:spacing w:before="100" w:after="100" ${spacingAttrs}/><w:ind w:left="480" w:right="480"/></w:pPr>`;
    quoteRPr = `<w:rPr>${kaitiFonts}<w:color w:val="1F2937"/><w:sz w:val="${bodySz}"/><w:szCs w:val="${bodySz}"/></w:rPr>`;
  } else if (cfg.quoteStyle === 'border') {
    quotePPr = `<w:pPr><w:pBdr><w:top w:val="single" w:color="CBD5E1" w:sz="4" w:space="6"/><w:left w:val="single" w:color="CBD5E1" w:sz="4" w:space="8"/><w:bottom w:val="single" w:color="CBD5E1" w:sz="4" w:space="6"/><w:right w:val="single" w:color="CBD5E1" w:sz="4" w:space="8"/></w:pBdr><w:shd w:fill="F8FAFC" w:val="clear"/><w:spacing w:before="120" w:after="120" ${spacingAttrs}/><w:ind w:left="200" w:right="200"/></w:pPr>`;
    quoteRPr = `<w:rPr>${bodyFonts}<w:color w:val="334155"/><w:sz w:val="${bodySz}"/><w:szCs w:val="${bodySz}"/></w:rPr>`;
  } else {
    quotePPr = `<w:pPr><w:pBdr><w:left w:val="single" w:color="${quoteColor}" w:sz="18" w:space="10"/></w:pBdr><w:shd w:fill="F8FAFC" w:val="clear"/><w:spacing w:before="100" w:after="100" ${spacingAttrs}/><w:ind w:left="280"/></w:pPr>`;
    quoteRPr = `<w:rPr>${bodyFonts}<w:color w:val="475569"/><w:sz w:val="${bodySz}"/><w:szCs w:val="${bodySz}"/></w:rPr>`;
  }
  xml = replaceStyleBlock(xml, 'MdBlockquote', quotePPr, quoteRPr);

  // 5. 标题 1~6 级字体、具体字号与颜色规范化
  const headingSizes = (
    cfg.headingSizesResolved ||
    resolveHeadingSizes({
      fontSize: cfg.fontSize,
      headingSizeMode: cfg.headingSizeMode,
      headingSizesCustom: cfg.headingSizesCustom,
      headingScale: cfg.headingScale,
    })
  ).sizes;
  const headingBefore = [320, 260, 200, 160, 120, 100];
  const headingAfter = [160, 120, 100, 80, 60, 60];
  const headingSpacingAttrs = spacingAttrs.replace('w:lineRule="exact"', 'w:lineRule="atLeast"');

  for (let i = 0; i < 6; i += 1) {
    const level = i + 1;
    const hSz = ptToHalfPt(headingSizes[i]);
    const hColor = cfg.headingColors[i];
    const isDefaultOfficialHeading = cfg.id === 'official' && cfg.headingFont === '黑体';
    let cnFont = cfg.headingCnFont;
    let isBold = true;
    if (isDefaultOfficialHeading) {
      if (level === 1) {
        cnFont = '方正小标宋简体';
        isBold = false;
      } else if (level === 2) {
        cnFont = '黑体';
        isBold = false;
      } else if (level === 3) {
        cnFont = '楷体';
        isBold = false;
      } else if (level === 4) {
        cnFont = cfg.cnFont;
        isBold = true;
      }
    }
    const hFonts = buildRFonts(cnFont, cfg.headingEnFont);
    const boldXml = isBold ? '<w:b/><w:bCs/>' : '';
    const centerXml = cfg.centerH1 && level === 1 ? '<w:jc w:val="center"/>' : '';

    xml = replaceStyleBlock(
      xml,
      `MdHeading${level}`,
      `<w:pPr><w:keepNext/><w:spacing w:before="${headingBefore[i]}" w:after="${headingAfter[i]}" ${headingSpacingAttrs}/>${centerXml}<w:outlineLvl w:val="${i}"/></w:pPr>`,
      `<w:rPr>${hFonts}${boldXml}<w:color w:val="${hColor}"/><w:sz w:val="${hSz}"/><w:szCs w:val="${hSz}"/></w:rPr>`
    );
  }

  return xml;
}
