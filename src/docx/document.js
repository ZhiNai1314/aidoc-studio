/**
 * word/document.xml 正文改写模块（OMML/安全内联 HTML 回填、任务列表、独立公式、首行缩进、目录与页面分节）
 */

import { randomBytes } from 'node:crypto';
import { latexToOmmlXml } from '../omml-math.js';
import { SHARED_PAPER_SIZES } from '../../shared/style/tokens.js';
import { resolvePageMargins, resolveParagraphSpacing } from '../../shared/style/resolvers.js';
import {
  escapeXmlText,
  buildSpacingAttrs,
  buildRFonts,
  buildFieldRuns,
  insertBeforeTags,
  insertBeforePPrTail,
} from './xml-utils.js';
import { styleTableXml } from './table.js';

function isStandaloneMathParagraph(pXml) {
  if (!/<m:oMath\b/.test(pXml)) return false;
  const withoutMath = pXml
    .replace(/<m:oMathPara>[\s\S]*?<\/m:oMathPara>/g, '')
    .replace(/<m:oMath>[\s\S]*?<\/m:oMath>/g, '');
  const textMatches = [...withoutMath.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)];
  const plainText = textMatches.map((m) => m[1]).join('').trim();
  return plainText.length === 0;
}

/**
 * 将 document.xml 中预处理阶段注入的公式占位符与安全行内 HTML 占位符替换为原生 OOXML 节点
 */
function hydrateOmmlAndInlineHtml(docXml, extras = {}) {
  let xml = docXml;
  const ommlEntries = Array.isArray(extras.ommlEntries) ? extras.ommlEntries : [];
  const inlineHtmlEntries = Array.isArray(extras.inlineHtmlEntries) ? extras.inlineHtmlEntries : [];

  if (ommlEntries.length > 0 && !/xmlns:m=/.test(xml)) {
    xml = xml.replace(
      /<w:document\b([^>]*)>/,
      '<w:document$1 xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">'
    );
  }

  const tokenMap = new Map();
  for (const item of ommlEntries) {
    tokenMap.set(item.token, {
      kind: 'omml',
      xml: latexToOmmlXml(item.tex, item.displayMode),
    });
  }
  for (const item of inlineHtmlEntries) {
    tokenMap.set(item.token, {
      kind: 'html',
      tag: item.tag,
      content: item.content,
    });
  }

  if (tokenMap.size > 0) {
    const tokenPattern = new RegExp(
      Array.from(tokenMap.keys())
        .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|'),
      'g'
    );

    xml = xml.replace(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g, (runXml) => {
      if (!tokenPattern.test(runXml)) {
        tokenPattern.lastIndex = 0;
        return runXml;
      }
      tokenPattern.lastIndex = 0;
      const rPrMatch = runXml.match(/<w:rPr>[\s\S]*?<\/w:rPr>/);
      const rPr = rPrMatch ? rPrMatch[0] : '';
      const tMatch = runXml.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/);
      if (!tMatch) return runXml;

      const tStartIdx = runXml.indexOf('<w:t');
      const tEndIdx = runXml.lastIndexOf('</w:t>');
      const hasLeadingBr = tStartIdx > 0 && /<w:br\b[^>]*\/>/.test(runXml.slice(0, tStartIdx));
      const hasTrailingBr = tEndIdx > 0 && /<w:br\b[^>]*\/>/.test(runXml.slice(tEndIdx));

      const rawContent = tMatch[1];
      let lastIdx = 0;
      let rebuilt = hasLeadingBr ? `<w:r>${rPr}<w:br/></w:r>` : '';
      let m;
      while ((m = tokenPattern.exec(rawContent)) !== null) {
        const before = rawContent.slice(lastIdx, m.index);
        if (before) {
          rebuilt += `<w:r>${rPr}<w:t xml:space="preserve">${before}</w:t></w:r>`;
        }
        const entry = tokenMap.get(m[0]);
        if (entry) {
          if (entry.kind === 'omml') {
            rebuilt += entry.xml;
          } else if (entry.kind === 'html') {
            if (entry.tag === 'br') {
              rebuilt += `<w:r>${rPr}<w:br/></w:r>`;
            } else {
              const extraRPr =
                entry.tag === 'u'
                  ? '<w:u w:val="single"/>'
                  : entry.tag === 'sup'
                    ? '<w:vertAlign w:val="superscript"/>'
                    : '<w:vertAlign w:val="subscript"/>';
              const mergedRPr = rPr
                ? rPr.replace('</w:rPr>', `${extraRPr}</w:rPr>`)
                : `<w:rPr>${extraRPr}</w:rPr>`;
              rebuilt += `<w:r>${mergedRPr}<w:t xml:space="preserve">${escapeXmlText(entry.content)}</w:t></w:r>`;
            }
          }
        }
        lastIdx = m.index + m[0].length;
      }
      const after = rawContent.slice(lastIdx);
      if (after) {
        rebuilt += `<w:r>${rPr}<w:t xml:space="preserve">${after}</w:t></w:r>`;
      }
      if (hasTrailingBr) {
        rebuilt += `<w:r>${rPr}<w:br/></w:r>`;
      }
      return rebuilt || runXml;
    });
  }

  // 将表格单元格内的 \uE00B（来自 <br>）替换为真正的 Word 软换行 <w:br/>
  xml = xml.replace(/<w:t\b([^>]*)>([\s\S]*?\uE00B[\s\S]*?)<\/w:t>/g, (_, attrs, inner) => {
    const parts = inner.split('\uE00B');
    return parts
      .map((part) => `<w:t${attrs.includes('xml:space') ? attrs : `${attrs} xml:space="preserve"`}>${part}</w:t>`)
      .join('<w:br/>');
  });

  // 清除用于保留代码块首行前导空格的 \u2060 占位符
  xml = xml.replace(/\u2060/g, '');

  return xml;
}

/**
 * 判断正文段落是否为图题/表题/图片占位/公文主送机关或落款日期（不应首行缩进两格）
 */
function shouldSkipFirstLineIndent(pXml, cfg) {
  const plainText = [...pXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
    .map((m) => m[1])
    .join('')
    .trim();
  if (!plainText) return true;
  if (/^\[图片[：:(（]/.test(plainText)) return true;
  if (plainText.length <= 60 && /^(?:表|图|Table|Figure|Fig\.)\s*\d/i.test(plainText)) return true;
  if (cfg.id === 'official') {
    if (plainText.length <= 50 && /[：:]$/.test(plainText) && !/[。！？]/.test(plainText)) return true;
    if (/^\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日$/.test(plainText)) return true;
  }
  return false;
}

/**
 * 更新 word/document.xml：原生公式注入、任务列表去双重符号、独立公式居中、含公式段防切顶、首行缩进、表格改写、TOC 与页面布局
 */
export function patchDocumentXml(docXml, cfg, extras = {}) {
  let xml = hydrateOmmlAndInlineHtml(docXml, extras);

  xml = xml.replace(/<w:p\b[^>]*>\s*<w:pPr>\s*<w:pStyle\s+w:val="MdSpace"\s*\/>\s*<\/w:pPr>\s*<\/w:p>/g, '');

  // 修复任务列表双重符号及 Windows 专属 MS Gothic 豆腐块问题
  xml = xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (pXml) => {
    if (!/<w:t[^>]*>[☐☑✓✗☒]/.test(pXml) && !/MS Gothic/.test(pXml)) return pXml;
    return pXml
      .replace(/<w:numPr>[\s\S]*?<\/w:numPr>/g, '')
      .replace(/<w:sym\s+w:char="2611"\s+w:font="MS Gothic"\s*\/>/g, '<w:t xml:space="preserve">☑ </w:t>')
      .replace(/<w:sym\s+w:char="2610"\s+w:font="MS Gothic"\s*\/>/g, '<w:t xml:space="preserve">☐ </w:t>')
      .replace(/(?:w14|w):font="MS Gothic"/g, `w14:font="${cfg.cnFont}"`)
      .replace(/w:eastAsia="MS Gothic"/g, `w:eastAsia="${cfg.cnFont}"`)
      .replace(/w:(ascii|hAnsi|cs)="MS Gothic"/g, `w:$1="${cfg.enFont}"`);
  });

  // 使用单次随机占位符保护表格，防止正文碰撞
  const nonce = randomBytes(8).toString('hex');
  const tblTokenPrefix = `__DOCX_TBL_${nonce}_`;
  const tables = [];
  xml = xml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g, (tblXml) => {
    const idx = tables.length;
    tables.push(styleTableXml(tblXml, cfg));
    return `${tblTokenPrefix}${idx}__`;
  });

  const isExactSpacing = /^fixed/i.test(cfg.lineSpacing);
  const safeMathSpacingAttrs = buildSpacingAttrs(cfg.lineSpacing).replace(
    'w:lineRule="exact"',
    'w:lineRule="atLeast"'
  );
  const paraGap =
    cfg.paragraphSpacingResolved ||
    resolveParagraphSpacing(cfg.paragraphSpacing, null, 'standard', cfg.fontSize);
  const paraGapLineAttrs =
    paraGap.unit === 'lines'
      ? ` w:beforeLines="${paraGap.beforeLines}" w:afterLines="${paraGap.afterLines}"`
      : '';
  const firstLineTwips = Math.round(cfg.fontSize * 40);
  let h1SeenCount = 0;

  xml = xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (pXml) => {
    const hasMath = /<m:oMath\b/.test(pXml);

    if (cfg.pageBreakBeforeH1 && /<w:pStyle\s+w:val="MdHeading1"\s*\/>/.test(pXml)) {
      h1SeenCount += 1;
      if (h1SeenCount > 1 && !/<w:pageBreakBefore\b/.test(pXml)) {
        pXml = pXml.replace(
          /(<w:pStyle\s+w:val="MdHeading1"\s*\/>)/,
          '$1<w:pageBreakBefore/>'
        );
      }
    }

    if (hasMath && isStandaloneMathParagraph(pXml)) {
      const mathSpacingXml = isExactSpacing
        ? `<w:spacing w:before="120" w:after="120" ${safeMathSpacingAttrs}/>`
        : '<w:spacing w:before="120" w:after="120"/>';
      const indJcXml = '<w:ind w:firstLine="0" w:firstLineChars="0"/><w:jc w:val="center"/>';

      if (/<w:pPr>[\s\S]*?<\/w:pPr>/.test(pXml)) {
        return pXml.replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/, (_, inner) => {
          const cleaned = inner
            .replace(/<w:pStyle\s+w:val="MdListItem"\s*\/>/g, '<w:pStyle w:val="MdParagraph"/>')
            .replace(/<w:numPr>[\s\S]*?<\/w:numPr>/g, '')
            .replace(/<w:spacing\b[^>]*\/>/g, '')
            .replace(/<w:ind\b[^>]*\/>/g, '')
            .replace(/<w:jc\b[^>]*\/>/g, '');
          return `<w:pPr>${insertBeforePPrTail(cleaned, `${mathSpacingXml}${indJcXml}`)}</w:pPr>`;
        });
      }
      return pXml.replace(/<w:p(\b[^>]*)>/, `<w:p$1><w:pPr>${mathSpacingXml}${indJcXml}</w:pPr>`);
    }

    let updated = pXml;

    const isHeadingPara = /<w:pStyle\s+w:val="MdHeading[1-6]"\s*\/>/.test(updated);
    if (hasMath && isExactSpacing && !isHeadingPara) {
      const inlineSpacingXml = `<w:spacing w:before="${paraGap.beforeTwips}" w:after="${paraGap.afterTwips}"${paraGapLineAttrs} ${safeMathSpacingAttrs}/>`;
      if (/<w:pPr>[\s\S]*?<\/w:pPr>/.test(updated)) {
        updated = updated.replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/, (_, inner) => {
          const cleaned = inner.replace(/<w:spacing\b[^>]*\/>/g, '');
          const indMatch = cleaned.match(/<w:(?:ind|jc|outlineLvl|rPr|sectPr)\b/);
          if (indMatch && typeof indMatch.index === 'number') {
            return `<w:pPr>${cleaned.slice(0, indMatch.index)}${inlineSpacingXml}${cleaned.slice(indMatch.index)}</w:pPr>`;
          }
          return `<w:pPr>${cleaned}${inlineSpacingXml}</w:pPr>`;
        });
      } else {
        updated = updated.replace(/<w:p(\b[^>]*)>/, `<w:p$1><w:pPr>${inlineSpacingXml}</w:pPr>`);
      }
    }

    if (!/<w:pStyle\s+w:val="MdParagraph"\s*\/>/.test(updated)) {
      return updated;
    }

    if (cfg.firstLineIndent && !shouldSkipFirstLineIndent(updated, cfg)) {
      updated = updated.replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/, (_, inner) => {
        if (/<w:ind\b/.test(inner)) return `<w:pPr>${inner}</w:pPr>`;
        const indXml = `<w:ind w:firstLine="${firstLineTwips}" w:firstLineChars="200"/>`;
        return `<w:pPr>${insertBeforePPrTail(inner, indXml)}</w:pPr>`;
      });
    }

    return updated;
  });

  const restoreRegex = new RegExp(`${tblTokenPrefix}(\\d+)__`, 'g');
  xml = xml.replace(restoreRegex, (_, idx) => tables[Number(idx)] || '');

  xml = xml.replace(/\u200A/g, '');

  xml = xml.replace(/<w:rPr>([\s\S]*?<w:rStyle\s+w:val="MdCodespan"\s*\/>[\s\S]*?)<\/w:rPr>/g, (m, inner) => {
    return `<w:rPr>${inner.replace(/<w:u\b[^>]*\/>/g, '')}</w:rPr>`;
  });

  const marginDef =
    cfg.pageMarginsResolved || resolvePageMargins(cfg.pageMargins, cfg.pageMarginsCustom, 'normal');
  const { top, right, bottom, left } = marginDef.twips;
  const paperDef = SHARED_PAPER_SIZES[cfg.paperSize] || SHARED_PAPER_SIZES.a4;
  const pgSzXml =
    cfg.pageOrientation === 'landscape'
      ? `<w:pgSz w:w="${paperDef.h}" w:h="${paperDef.w}" w:orient="landscape"/>`
      : `<w:pgSz w:w="${paperDef.w}" w:h="${paperDef.h}"/>`;
  const pgMarXml = `<w:pgMar w:top="${top}" w:right="${right}" w:bottom="${bottom}" w:left="${left}" w:header="851" w:footer="992" w:gutter="0"/>`;
  const docGridXml = cfg.id === 'official' ? '<w:docGrid w:type="lines" w:linePitch="560"/>' : '';

  if (cfg.includeToc) {
    const tocTitleFonts = buildRFonts(cfg.headingCnFont, cfg.headingEnFont);
    const tocBodyFonts = buildRFonts(cfg.cnFont, cfg.enFont);
    const tocRPr = `<w:rPr>${tocBodyFonts}<w:color w:val="64748B"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>`;
    const tocSectionBreak =
      `<w:p><w:pPr><w:sectPr>${pgSzXml}${pgMarXml}<w:titlePg/></w:sectPr></w:pPr></w:p>`;
    const tocXml =
      '<w:p><w:pPr><w:spacing w:before="120" w:after="200"/><w:jc w:val="center"/></w:pPr>' +
      `<w:r><w:rPr>${tocTitleFonts}<w:b/><w:bCs/><w:color w:val="${cfg.headingColors[0]}"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr><w:t>目 录</w:t></w:r></w:p>` +
      '<w:p><w:pPr><w:spacing w:before="60" w:after="120"/></w:pPr>' +
      buildFieldRuns(
        tocRPr,
        'TOC \\o "1-3" \\h \\z \\u',
        '（在 Word / WPS 中右键此处点击「更新域」即可自动生成完整目录与页码）'
      ) +
      '</w:p>' +
      tocSectionBreak;

    const allH1s = xml.match(/<w:pStyle\s+w:val="MdHeading1"\s*\/>/g) || [];
    const firstParaMatch = xml.match(/(<w:body\b[^>]*>\s*)(<w:p\b[^>]*>[\s\S]*?<\/w:p>)/);
    if (allH1s.length === 1 && firstParaMatch && /<w:pStyle\s+w:val="MdHeading1"\s*\/>/.test(firstParaMatch[2])) {
      xml = xml.replace(/(<w:body\b[^>]*>\s*<w:p\b[^>]*>[\s\S]*?<\/w:p>)/, `$1${tocXml}`);
    } else {
      xml = xml.replace(/<w:body(\b[^>]*)>/, `<w:body$1>${tocXml}`);
    }
  }

  const applySectPageLayout = (openTag, inner) => {
    let cleaned = inner
      .replace(/<w:type\b[^>]*\/>/g, '')
      .replace(/<w:pgSz\b[^>]*\/>/g, '')
      .replace(/<w:pgMar\b[^>]*\/>/g, '')
      .replace(/<w:pgNumType\b[^>]*\/>/g, '')
      .replace(/<w:titlePg\b[^>]*\/>/g, '');
    if (docGridXml) {
      cleaned = cleaned.replace(/<w:docGrid\b[^>]*\/>/g, '');
    }
    const nextPageTypeXml = cfg.includeToc ? '<w:type w:val="nextPage"/>' : '';
    cleaned = insertBeforeTags(
      cleaned,
      `${nextPageTypeXml}${pgSzXml}${pgMarXml}`,
      /<w:(?:paperSrc|pgBorders|lnNumType|pgNumType|cols|formProt|vAlign|noEndnote|titlePg|textDirection|bidi|rtlGutter|docGrid|printerSettings|sectPrChange)\b/
    );
    if (cfg.includeToc) {
      cleaned = insertBeforeTags(
        cleaned,
        '<w:pgNumType w:start="1"/>',
        /<w:(?:cols|formProt|vAlign|noEndnote|titlePg|textDirection|bidi|rtlGutter|docGrid|printerSettings|sectPrChange)\b/
      );
    }
    if (cfg.differentFirstPage) {
      cleaned = insertBeforeTags(
        cleaned,
        '<w:titlePg/>',
        /<w:(?:textDirection|bidi|rtlGutter|docGrid|printerSettings|sectPrChange)\b/
      );
    }
    if (docGridXml) {
      cleaned = insertBeforeTags(cleaned, docGridXml, /<w:(?:printerSettings|sectPrChange)\b/);
    }
    return `${openTag}${cleaned}</w:sectPr>`;
  };

  const lastSectIdx = xml.lastIndexOf('<w:sectPr');
  if (lastSectIdx !== -1) {
    const beforeSect = xml.slice(0, lastSectIdx);
    const tail = xml.slice(lastSectIdx);
    const patchedTail = /<w:sectPr\b[^>]*\/>/.test(tail)
      ? tail.replace(/<w:sectPr(\b[^>]*?)\s*\/>/, (_, attrs) =>
          applySectPageLayout(`<w:sectPr${attrs}>`, '')
        )
      : tail.replace(/(<w:sectPr\b[^>]*>)([\s\S]*?)<\/w:sectPr>/, (_, openTag, inner) =>
          applySectPageLayout(openTag, inner)
        );
    xml = `${beforeSect}${patchedTail}`;
  } else {
    xml = xml.replace('</w:body>', `<w:sectPr>${pgSzXml}${pgMarXml}${docGridXml}</w:sectPr></w:body>`);
  }

  return xml;
}
