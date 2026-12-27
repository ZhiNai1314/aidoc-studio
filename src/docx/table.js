/**
 * Word 表格美化与内容加权智能列宽模块（三线表 / 通用网格表 / 跨页重复表头）
 */

import { SHARED_PAPER_SIZES } from '../../shared/style/tokens.js';
import { resolvePageMargins } from '../../shared/style/resolvers.js';
import { insertBeforeTags } from './xml-utils.js';

/**
 * 估算单个表格单元格 `<w:tc>` 的视觉宽度权重（区分汉字双宽、ASCII 单宽、软换行最长行与公式保底宽度）
 */
function estimateCellVisualWeight(tcXml, isHeader = false) {
  const mathCount = (tcXml.match(/<m:oMath\b/g) || []).length;
  const withoutMath = tcXml.replace(/<m:oMath\b[\s\S]*?<\/m:oMath>/g, '');
  const rawText = [...withoutMath.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
    .map((m) => m[1])
    .join('');
  const lines = tcXml.includes('<w:br') ? rawText.split(/\n/) : [rawText];
  let maxLineUnits = 0;
  for (const seg of lines) {
    let units = 0;
    for (const ch of seg.trim()) {
      units += ch.codePointAt(0) >= 0x2e80 ? 2 : 1;
    }
    if (units > maxLineUnits) maxLineUnits = units;
  }
  const total = maxLineUnits + mathCount * 12 + (isHeader ? 2 : 0);
  return Math.max(4, total);
}

/**
 * 按各列真实内容长度智能计算列宽（twips），总和严格等于 contentWidthTwips
 */
function computeSmartColumnWidths(tblXml, colCount, contentWidthTwips) {
  if (colCount <= 0) return [];
  if (colCount === 1) return [contentWidthTwips];

  const colMaxUnits = new Array(colCount).fill(4);
  const rows = tblXml.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) || [];
  rows.forEach((trXml, rIdx) => {
    const cells = trXml.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) || [];
    cells.forEach((tcXml, cIdx) => {
      if (cIdx < colCount) {
        const w = estimateCellVisualWeight(tcXml, rIdx === 0);
        if (w > colMaxUnits[cIdx]) colMaxUnits[cIdx] = w;
      }
    });
  });

  const scores = colMaxUnits.map((u) => {
    const capped = Math.min(64, Math.max(4, u));
    return Math.sqrt(capped) * 2 + capped * 0.45;
  });
  const minColW = Math.min(Math.floor(contentWidthTwips / colCount), 840);
  const scoreSum = scores.reduce((a, b) => a + b, 0) || colCount;

  const widths = scores.map((s) => Math.max(minColW, Math.round((contentWidthTwips * s) / scoreSum)));
  let diff = contentWidthTwips - widths.reduce((a, b) => a + b, 0);

  while (diff !== 0) {
    if (diff > 0) {
      let maxIdx = 0;
      for (let i = 1; i < colCount; i += 1) {
        if (widths[i] > widths[maxIdx]) maxIdx = i;
      }
      widths[maxIdx] += diff;
      diff = 0;
    } else {
      let widestIdx = -1;
      for (let i = 0; i < colCount; i += 1) {
        if (widths[i] > minColW && (widestIdx === -1 || widths[i] > widths[widestIdx])) {
          widestIdx = i;
        }
      }
      if (widestIdx === -1) {
        widths[colCount - 1] += diff;
        diff = 0;
      } else {
        const take = Math.min(-diff, widths[widestIdx] - minColW);
        widths[widestIdx] -= take;
        diff += take;
      }
    }
  }
  return widths;
}

/**
 * 改造单个 <w:tbl> 节点（三线表 / 通用网格表，按实际纸张版心与各列字数智能适配列宽）
 */
export function styleTableXml(tblXml, cfg) {
  const cellMargins =
    '<w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar>';

  const paperDef = SHARED_PAPER_SIZES[cfg.paperSize] || SHARED_PAPER_SIZES.a4;
  const pageWidthTwips = cfg.pageOrientation === 'landscape' ? paperDef.h : paperDef.w;
  const marginDef =
    cfg.pageMarginsResolved || resolvePageMargins(cfg.pageMargins, cfg.pageMarginsCustom, 'normal');
  const contentWidthTwips = Math.max(
    3600,
    pageWidthTwips - (marginDef.twips.left || 1440) - (marginDef.twips.right || 1440)
  );

  const tblBorders =
    cfg.tableMode === 'three-line'
      ? '<w:tblBorders>' +
        '<w:top w:val="single" w:sz="12" w:space="0" w:color="000000"/>' +
        '<w:bottom w:val="single" w:sz="12" w:space="0" w:color="000000"/>' +
        '<w:left w:val="none"/>' +
        '<w:right w:val="none"/>' +
        '<w:insideH w:val="none"/>' +
        '<w:insideV w:val="none"/>' +
        '</w:tblBorders>'
      : '<w:tblBorders>' +
        `<w:top w:val="single" w:sz="4" w:space="0" w:color="${cfg.tableBorderColor}"/>` +
        `<w:bottom w:val="single" w:sz="4" w:space="0" w:color="${cfg.tableBorderColor}"/>` +
        `<w:left w:val="single" w:sz="4" w:space="0" w:color="${cfg.tableBorderColor}"/>` +
        `<w:right w:val="single" w:sz="4" w:space="0" w:color="${cfg.tableBorderColor}"/>` +
        `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="${cfg.tableBorderColor}"/>` +
        `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="${cfg.tableBorderColor}"/>` +
        '</w:tblBorders>';

  let updated = tblXml.replace(/<w:tblPr>([\s\S]*?)<\/w:tblPr>/, (_, inner) => {
    let cleaned = inner
      .replace(/<w:tblW\b[^>]*\/>/g, '')
      .replace(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/g, '')
      .replace(/<w:tblCellMar>[\s\S]*?<\/w:tblCellMar>/g, '')
      .replace(/<w:jc\b[^>]*\/>/g, '');
    cleaned = insertBeforeTags(
      cleaned,
      `<w:tblW w:w="${contentWidthTwips}" w:type="dxa"/>`,
      /<w:(?:jc|tblCellSpacing|tblInd|tblBorders|shd|tblLayout|tblCellMar|tblLook|tblCaption|tblDescription)\b/
    );
    cleaned = insertBeforeTags(
      cleaned,
      '<w:jc w:val="center"/>',
      /<w:(?:tblCellSpacing|tblInd|tblBorders|shd|tblLayout|tblCellMar|tblLook|tblCaption|tblDescription)\b/
    );
    cleaned = insertBeforeTags(
      cleaned,
      tblBorders,
      /<w:(?:shd|tblLayout|tblCellMar|tblLook|tblCaption|tblDescription)\b/
    );
    cleaned = insertBeforeTags(
      cleaned,
      cellMargins,
      /<w:(?:tblLook|tblCaption|tblDescription)\b/
    );
    return `<w:tblPr>${cleaned}</w:tblPr>`;
  });

  const gridColsMatch = updated.match(/<w:gridCol\b[^>]*\/>/g);
  const colCount = gridColsMatch ? gridColsMatch.length : 0;
  if (colCount > 0) {
    const colWidths = computeSmartColumnWidths(updated, colCount, contentWidthTwips);
    updated = updated.replace(/<w:tblGrid>[\s\S]*?<\/w:tblGrid>/, () => {
      const cols = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
      return `<w:tblGrid>${cols}</w:tblGrid>`;
    });
    updated = updated.replace(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g, (trXml) => {
      let cellIdx = 0;
      return trXml.replace(/<w:tcW\b[^>]*\/>/g, () => {
        const w = colWidths[Math.min(cellIdx, colCount - 1)];
        cellIdx += 1;
        return `<w:tcW w:w="${w}" w:type="dxa"/>`;
      });
    });
  }

  let rowIndex = 0;
  updated = updated.replace(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g, (rowXml) => {
    const isHeaderRow = rowIndex === 0;
    rowIndex += 1;

    let tr = rowXml;
    if (cfg.repeatTableHeader) {
      const trPrSnippet = isHeaderRow ? '<w:cantSplit/><w:tblHeader/>' : '<w:cantSplit/>';
      if (/<w:trPr>[\s\S]*?<\/w:trPr>/.test(tr)) {
        tr = tr.replace(/<w:trPr>([\s\S]*?)<\/w:trPr>/, (_, inner) => {
          const clean = inner
            .replace(/<w:cantSplit\b[^>]*\/>/g, '')
            .replace(/<w:tblHeader\b[^>]*\/>/g, '');
          return `<w:trPr>${clean}${trPrSnippet}</w:trPr>`;
        });
      } else {
        tr = tr.replace(/<w:tr(\b[^>]*)>/, `<w:tr$1><w:trPr>${trPrSnippet}</w:trPr>`);
      }
    } else {
      tr = tr.replace(/<w:trPr>([\s\S]*?)<\/w:trPr>/, (_, inner) => {
        const clean = inner.replace(/<w:tblHeader\b[^>]*\/>/g, '');
        return clean.trim() ? `<w:trPr>${clean}</w:trPr>` : '';
      });
    }

    if (cfg.tableMode === 'three-line') {
      if (isHeaderRow) {
        const headerBorders =
          '<w:tcBorders>' +
          '<w:top w:val="single" w:sz="12" w:space="0" w:color="000000"/>' +
          '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>' +
          '<w:left w:val="none"/>' +
          '<w:right w:val="none"/>' +
          '</w:tcBorders>';

        return tr
          .replace(/<w:shd\b[^>]*\/>/g, '')
          .replace(/<w:tcPr>([\s\S]*?)<\/w:tcPr>/g, (_, tcInner) => {
            const cleanTc = tcInner.replace(/<w:tcBorders>[\s\S]*?<\/w:tcBorders>/g, '');
            const ordered = insertBeforeTags(
              cleanTc,
              headerBorders,
              /<w:(?:shd|noWrap|tcMar|textDirection|tcFitText|vAlign|hideMark)\b/
            );
            return `<w:tcPr>${ordered}</w:tcPr>`;
          });
      }
      return tr.replace(/<w:shd\b[^>]*\/>/g, '');
    }

    if (isHeaderRow && cfg.tableHeaderFill) {
      return tr.replace(/<w:shd\b[^>]*\/>/g, `<w:shd w:fill="${cfg.tableHeaderFill}" w:val="clear"/>`);
    }
    return tr;
  });

  return updated;
}
