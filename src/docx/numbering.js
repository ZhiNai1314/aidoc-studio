/**
 * word/numbering.xml 有序列表连续起始编号修正模块
 */

/**
 * 修正 word/numbering.xml 中被顶层块级公式/代码块/表格隔断后的有序列表起始编号（<ol start="N"> -> <w:startOverride w:val="N"/>）
 */
export function patchNumberingXml(numberingXml, orderedListStarts = []) {
  if (!Array.isArray(orderedListStarts) || !orderedListStarts.some((s) => s && s.start > 1)) {
    return numberingXml;
  }

  let decimalAbstractId = null;
  for (const m of numberingXml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    if (/<w:numFmt\s+w:val="decimal"\s*\/>/.test(m[2])) {
      decimalAbstractId = m[1];
      break;
    }
  }
  if (!decimalAbstractId) return numberingXml;

  let decimalInstanceIdx = 0;
  return numberingXml.replace(/<w:num\s+w:numId="\d+"[^>]*>[\s\S]*?<\/w:num>/g, (numBlock) => {
    const absMatch = numBlock.match(/<w:abstractNumId\s+w:val="(\d+)"\s*\/>/);
    if (!absMatch || absMatch[1] !== decimalAbstractId) return numBlock;

    const info = orderedListStarts[decimalInstanceIdx];
    decimalInstanceIdx += 1;
    if (!info || !(info.start > 1)) return numBlock;

    const lvl = Number.isInteger(info.level) ? info.level : 0;
    const overrideRe = new RegExp(
      `(<w:lvlOverride\\s+w:ilvl="${lvl}"[^>]*>\\s*<w:startOverride\\s+w:val=")\\d+("\\s*\\/>\\s*<\\/w:lvlOverride>)`
    );
    if (overrideRe.test(numBlock)) {
      return numBlock.replace(overrideRe, `$1${info.start}$2`);
    }
    return numBlock.replace(
      '</w:num>',
      `<w:lvlOverride w:ilvl="${lvl}"><w:startOverride w:val="${info.start}"/></w:lvlOverride></w:num>`
    );
  });
}
