/**
 * DOCX ZIP 包元数据注册助手（[Content_Types].xml、document.xml.rels、settings.xml、末尾 sectPr）
 * 消除页眉、首页水印与页脚多处重复的包关系写入逻辑。
 */

export async function ensureContentType(zip, partName, contentType) {
  const ctFile = zip.file('[Content_Types].xml');
  if (!ctFile) return;
  let ctXml = await ctFile.async('string');
  if (!ctXml.includes(partName)) {
    ctXml = ctXml.replace(
      '</Types>',
      `<Override PartName="${partName}" ContentType="${contentType}"/></Types>`
    );
    zip.file('[Content_Types].xml', ctXml);
  }
}

export async function ensureDocumentRel(zip, relType, target, fallbackRelId = 'rId11', minStartNum = 10) {
  const relsFile = zip.file('word/_rels/document.xml.rels');
  if (!relsFile) return fallbackRelId;
  let relsXml = await relsFile.async('string');
  const escapedTarget = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existingMatch = relsXml.match(
    new RegExp(`<Relationship\\b[^>]*\\bId="([^"]+)"[^>]*\\bTarget="${escapedTarget}"`, 'i')
  );
  if (existingMatch) {
    return existingMatch[1];
  }
  const existingIds = [...relsXml.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
  const nextNum = (existingIds.length ? Math.max(...existingIds) : minStartNum) + 1;
  const relId = `rId${nextNum}`;
  relsXml = relsXml.replace(
    '</Relationships>',
    `<Relationship Id="${relId}" Type="${relType}" Target="${target}"/></Relationships>`
  );
  zip.file('word/_rels/document.xml.rels', relsXml);
  return relId;
}

export async function ensureUpdateFields(zip) {
  const settingsFile = zip.file('word/settings.xml');
  if (!settingsFile) return;
  let settingsXml = await settingsFile.async('string');
  if (!settingsXml.includes('w:updateFields')) {
    settingsXml = settingsXml.replace(
      '</w:settings>',
      '<w:updateFields w:val="true"/></w:settings>'
    );
    zip.file('word/settings.xml', settingsXml);
  }
}

/**
 * 在 word/document.xml 末尾主节 <w:sectPr> 首位插入引用节点（兼容自闭合 <w:sectPr/>）
 */
export async function prependLastSectPr(zip, guardToken, snippet) {
  const docFile = zip.file('word/document.xml');
  if (!docFile) return;
  const docXml = await docFile.async('string');
  const lastSectIdx = docXml.lastIndexOf('<w:sectPr');
  if (lastSectIdx === -1) return;
  const tail = docXml.slice(lastSectIdx);
  if (guardToken && tail.includes(guardToken)) return;

  const before = docXml.slice(0, lastSectIdx);
  const patchedTail = /<w:sectPr(\b[^>]*?)\s*\/>/.test(tail)
    ? tail.replace(/<w:sectPr(\b[^>]*?)\s*\/>/, `<w:sectPr$1>${snippet}</w:sectPr>`)
    : tail.replace(/<w:sectPr(\b[^>]*?)>/, `<w:sectPr$1>${snippet}`);
  zip.file('word/document.xml', `${before}${patchedTail}`);
}
