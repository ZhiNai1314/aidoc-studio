/**
 * 页眉、VML 文字水印与页脚/页码域注入模块（复用 zip-rels.js 消除重复包注册逻辑）
 */

import { escapeXmlText, buildRFonts, buildFieldRuns } from './xml-utils.js';
import {
  ensureContentType,
  ensureDocumentRel,
  ensureUpdateFields,
  prependLastSectPr,
} from './zip-rels.js';

const HEADER_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml';
const FOOTER_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml';
const HEADER_REL_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header';
const FOOTER_REL_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer';

function wrapHeaderDocument(innerParagraphs) {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:v="urn:schemas-microsoft-com:vml" ' +
    'xmlns:o="urn:schemas-microsoft-com:office:office">' +
    innerParagraphs +
    '</w:hdr>'
  );
}

/**
 * 注入自定义页眉（左/中/右对齐）与斜向淡灰文字水印（Word/WPS 标准 VML 水印）
 */
export async function injectHeaderText(zip, cfg) {
  if (!cfg.headerText && !cfg.watermarkText) return;
  const fonts = buildRFonts(cfg.cnFont, cfg.enFont);
  const safeText = escapeXmlText(cfg.headerText);
  const safeWatermark = escapeXmlText(cfg.watermarkText);

  const paragraphs = [];
  if (cfg.headerText) {
    paragraphs.push(
      '<w:p>' +
        '<w:pPr>' +
        '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="CBD5E1"/></w:pBdr>' +
        `<w:jc w:val="${cfg.headerAlign || 'center'}"/>` +
        '</w:pPr>' +
        `<w:r><w:rPr>${fonts}<w:color w:val="64748B"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:t xml:space="preserve">${safeText}</w:t></w:r>` +
        '</w:p>'
    );
  }
  if (cfg.watermarkText) {
    paragraphs.push(
      '<w:p>' +
        '<w:r><w:pict>' +
        '<v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e">' +
        '<v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/><v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas>' +
        '<v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/>' +
        '<v:textpath on="t" fitshape="t"/>' +
        '</v:shapetype>' +
        '<v:shape id="PowerPlusWaterMarkObject1" o:spid="_x0000_s2049" type="#_x0000_t136" ' +
        'style="position:absolute;margin-left:0;margin-top:0;width:468pt;height:117pt;rotation:315;z-index:-251657216;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" ' +
        'o:allowincell="f" fillcolor="#94A3B8" stroked="f">' +
        '<v:fill opacity=".32"/>' +
        `<v:textpath style="font-family:&quot;SimHei&quot;;font-size:1pt" string="${safeWatermark}"/>` +
        '</v:shape>' +
        '</w:pict></w:r>' +
        '</w:p>'
    );
  }

  zip.file('word/header1.xml', wrapHeaderDocument(paragraphs.join('')));
  await ensureContentType(zip, '/word/header1.xml', HEADER_CONTENT_TYPE);
  const headerRelId = await ensureDocumentRel(zip, HEADER_REL_TYPE, 'header1.xml', 'rIdHeader1', 10);

  let headerRefs = `<w:headerReference w:type="default" r:id="${headerRelId}"/>`;

  // 同时开启「首页隐藏页眉页脚」和「水印」时，为首页生成仅含水印的 header_first.xml
  if (cfg.differentFirstPage && cfg.watermarkText) {
    const wmOnlyPara = paragraphs[paragraphs.length - 1];
    zip.file('word/header_first.xml', wrapHeaderDocument(wmOnlyPara));
    await ensureContentType(zip, '/word/header_first.xml', HEADER_CONTENT_TYPE);
    const firstRelId = await ensureDocumentRel(
      zip,
      HEADER_REL_TYPE,
      'header_first.xml',
      'rIdHeaderFirst1',
      20
    );
    headerRefs += `<w:headerReference w:type="first" r:id="${firstRelId}"/>`;
  }

  await prependLastSectPr(zip, 'w:headerReference', headerRefs);
}

/**
 * 注入页脚（自定义页脚文字 + 4 种标准页码样式，含 PAGE / NUMPAGES / SECTIONPAGES 域与 updateFields）
 */
export async function injectPageNumbers(zip, cfg) {
  const fonts = buildRFonts(cfg.cnFont, cfg.enFont);
  const isOfficial = cfg.id === 'official';
  const pageNumColor = cfg.bodyColor === '000000' ? '000000' : '64748B';
  // GB/T 9704 公文页码为四号 (14pt -> sz=28) 半角宋体；常规文档为 9.5pt (sz=19)
  const numFonts = isOfficial ? buildRFonts('宋体', 'Times New Roman') : fonts;
  const numSz = isOfficial ? '28' : '19';
  const numRPr = `<w:rPr>${numFonts}<w:color w:val="${pageNumColor}"/><w:sz w:val="${numSz}"/><w:szCs w:val="${numSz}"/></w:rPr>`;
  const textRPr = `<w:rPr>${fonts}<w:color w:val="64748B"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>`;

  const runs = [];
  if (cfg.footerText) {
    const safeFooter = escapeXmlText(cfg.footerText);
    runs.push(`<w:r>${textRPr}<w:t xml:space="preserve">${safeFooter}</w:t></w:r>`);
    if (cfg.pageNumber) {
      runs.push(`<w:r>${textRPr}<w:t xml:space="preserve">   ·   </w:t></w:r>`);
    }
  }

  if (cfg.pageNumber) {
    const style = cfg.pageNumberStyle || 'dash';
    if (style === 'dash') {
      runs.push(`<w:r>${numRPr}<w:t xml:space="preserve">— </w:t></w:r>`);
      runs.push(buildFieldRuns(numRPr, 'PAGE', '1'));
      runs.push(`<w:r>${numRPr}<w:t xml:space="preserve"> —</w:t></w:r>`);
    } else if (style === 'cn') {
      runs.push(`<w:r>${numRPr}<w:t xml:space="preserve">第 </w:t></w:r>`);
      runs.push(buildFieldRuns(numRPr, 'PAGE', '1'));
      runs.push(`<w:r>${numRPr}<w:t xml:space="preserve"> 页</w:t></w:r>`);
    } else if (style === 'cn-total') {
      const totalPagesField = cfg.includeToc ? 'SECTIONPAGES' : 'NUMPAGES';
      runs.push(`<w:r>${numRPr}<w:t xml:space="preserve">第 </w:t></w:r>`);
      runs.push(buildFieldRuns(numRPr, 'PAGE', '1'));
      runs.push(`<w:r>${numRPr}<w:t xml:space="preserve"> / </w:t></w:r>`);
      runs.push(buildFieldRuns(numRPr, totalPagesField, '1'));
      runs.push(`<w:r>${numRPr}<w:t xml:space="preserve"> 页</w:t></w:r>`);
    } else {
      runs.push(buildFieldRuns(numRPr, 'PAGE', '1'));
    }
  }

  const footerBorder = cfg.footerText
    ? '<w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="CBD5E1"/></w:pBdr>'
    : '';

  const footerXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:p>' +
    `<w:pPr>${footerBorder}<w:jc w:val="center"/></w:pPr>` +
    runs.join('') +
    '</w:p>' +
    '</w:ftr>';

  zip.file('word/footer1.xml', footerXml);
  await ensureContentType(zip, '/word/footer1.xml', FOOTER_CONTENT_TYPE);
  const footerRelId = await ensureDocumentRel(zip, FOOTER_REL_TYPE, 'footer1.xml', 'rIdFooter1', 10);
  await prependLastSectPr(
    zip,
    'w:footerReference',
    `<w:footerReference w:type="default" r:id="${footerRelId}"/>`
  );
  await ensureUpdateFields(zip);
}
