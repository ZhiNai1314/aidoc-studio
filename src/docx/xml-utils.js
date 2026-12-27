/**
 * OOXML XML 片段构造与顺序安全插入工具（纯函数，遵循 ECMA-376 元素顺序约束）
 */

export function escapeXmlText(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 将磅值转为 OOXML 半磅值（例如 12pt -> "24"，10.5pt -> "21"）
 */
export function ptToHalfPt(pt) {
  return String(Math.round(pt * 2));
}

/**
 * 生成 OOXML 行距属性字符串（严格遵循 Word auto / exact / atLeast 换算规则）
 */
export function buildSpacingAttrs(lineSpacing) {
  const str = String(lineSpacing || '1.35');
  const fixedMatch = /^fixed(\d+(?:\.\d+)?)$/i.exec(str);
  if (fixedMatch) {
    return `w:line="${Math.round(Number(fixedMatch[1]) * 20)}" w:lineRule="exact"`;
  }
  const atLeastMatch = /^atleast(\d+(?:\.\d+)?)$/i.exec(str);
  if (atLeastMatch) {
    return `w:line="${Math.round(Number(atLeastMatch[1]) * 20)}" w:lineRule="atLeast"`;
  }
  const mult = Number(str);
  if (Number.isFinite(mult) && mult >= 0.8 && mult <= 4.0) {
    return `w:line="${Math.round(mult * 240)}" w:lineRule="auto"`;
  }
  return 'w:line="324" w:lineRule="auto"';
}

/**
 * 生成 OOXML 字体标签（中英文分离）
 */
export function buildRFonts(cnFont, enFont) {
  return `<w:rFonts w:ascii="${enFont}" w:hAnsi="${enFont}" w:eastAsia="${cnFont}" w:cs="${enFont}"/>`;
}

/**
 * 生成 Word 域代码运行序列（PAGE / NUMPAGES / SECTIONPAGES / TOC）
 */
export function buildFieldRuns(rPr, fieldInstr, placeholder = '1') {
  return (
    `<w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r>` +
    `<w:r>${rPr}<w:instrText xml:space="preserve"> ${fieldInstr} </w:instrText></w:r>` +
    `<w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r>` +
    `<w:r>${rPr}<w:t>${placeholder}</w:t></w:r>` +
    `<w:r>${rPr}<w:fldChar w:fldCharType="end"/></w:r>`
  );
}

/**
 * 按 ECMA-376 顺序在指定标签前安全插入子元素，杜绝严格版 Word 修复弹窗
 */
export function insertBeforeTags(inner, snippet, tagRegex) {
  const match = inner.match(tagRegex);
  if (match && typeof match.index === 'number') {
    return `${inner.slice(0, match.index)}${snippet}${inner.slice(match.index)}`;
  }
  return `${inner}${snippet}`;
}

/**
 * 按 ECMA-376 CT_PPrBase 子元素顺序安全插入段落属性片段（位于 jc / outlineLvl / rPr / sectPr 之前）
 */
export function insertBeforePPrTail(inner, snippet) {
  return insertBeforeTags(inner, snippet, /<w:(?:jc|outlineLvl|rPr|sectPr)\b/);
}

/**
 * 替换或注入指定 styleId 块内的 <w:pPr> 与 <w:rPr>
 */
export function replaceStyleBlock(stylesXml, styleId, newPPr, newRPr) {
  const regex = new RegExp(
    `(<w:style\\b[^>]*w:styleId="${styleId}"[^>]*>)([\\s\\S]*?)(<\\/w:style>)`
  );
  return stylesXml.replace(regex, (match, openTag, inner, closeTag) => {
    let updated = inner;
    if (newPPr !== null) {
      if (/<w:pPr>[\s\S]*?<\/w:pPr>/.test(updated)) {
        updated = updated.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, newPPr);
      } else {
        updated += newPPr;
      }
    }
    if (newRPr !== null) {
      if (/<w:rPr>[\s\S]*?<\/w:rPr>/.test(updated)) {
        updated = updated.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, newRPr);
      } else {
        updated += newRPr;
      }
    }
    return `${openTag}${updated}${closeTag}`;
  });
}
