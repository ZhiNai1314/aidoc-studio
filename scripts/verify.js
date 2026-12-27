/**
 * V1.0 全自动端到端验收测试脚本（npm run verify）
 *
 * 校验项：
 * 1. 代码块与行内代码绝对保护；
 * 2. 多 AI 平台公式清洗、去思考过程、去引用角标、去水印及货币金额防误伤；
 * 3. Word 原生可编辑公式 <m:oMath>（含行内、积分/矩阵/分段函数、表格单元格内公式）且零乱码残留；
 * 4. 学术三线表 XML 精确校验（顶线 1.5pt、表头下线 0.75pt、底线 1.5pt、无竖线与数据行横线）；
 * 5. 三套预设字体（微软雅黑/宋体/仿宋）、字号、首行缩进、独立公式居中与页脚页码校验；
 * 6. 零报错兜底压测（残缺公式/破损表格/纯聊天文本/Emoji/HTML 标签）；
 * 7. HTTP 服务集成测试（健康检查、本地 KaTeX 资源、转换下载、413 体积拦截、429 限流与路径穿越防护）。
 */

import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { Marked } from 'marked';
import { cleanAiMarkdown } from '../shared/cleaner.js';
import { createSafeMarked, compileSafePreviewMarkdown } from '../shared/preview-safe.js';
import { convertMarkdownToDocx } from '../src/converter.js';
import { createAppServer } from '../src/server.js';
import { TEST_SAMPLES } from '../public/samples.js';

let passed = 0;

async function runCase(name, fn) {
  const t0 = Date.now();
  await fn();
  passed += 1;
  console.log(`  [PASS] ${name} (${Date.now() - t0}ms)`);
}

async function unzipDocx(buffer) {
  assert.ok(Buffer.isBuffer(buffer), '输出应为 Buffer');
  assert.equal(buffer[0], 0x50, 'DOCX 文件头第 1 字节应为 P');
  assert.equal(buffer[1], 0x4b, 'DOCX 文件头第 2 字节应为 K');
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file('word/document.xml').async('string');
  const stylesXml = await zip.file('word/styles.xml').async('string');
  return { zip, documentXml, stylesXml };
}

console.log('\n=== 开始运行 AI 转 Word V1.0 自动化验收测试 ===\n');

// 用例 1：代码块与行内代码绝对保护
await runCase('1. 代码块与行内代码符号绝对保护', async () => {
  const raw = [
    '正文含行内代码 `\\[keep_inline\\]` 和 `<think>keep</think>`。',
    '',
    '```python',
    '# 注释里的 \\[x\\] 和 \\(y\\) 以及 <think>hi</think> 不能被改动',
    'val = arr[0]',
    '```',
  ].join('\n');

  const { cleaned } = cleanAiMarkdown(raw);
  assert.ok(cleaned.includes('`\\[keep_inline\\]`'), '行内代码中的 \\[...\\] 不应被替换');
  assert.ok(cleaned.includes('`<think>keep</think>`'), '行内代码中的 <think> 不应被删除');
  assert.ok(cleaned.includes('# 注释里的 \\[x\\] 和 \\(y\\) 以及 <think>hi</think>'), '围栏代码块内容必须原样保留');
  assert.ok(cleaned.includes('val = arr[0]'), '代码中的数组索引 arr[0] 必须原样保留');
});

// 用例 2：多 AI 平台清洗 + 去噪 + 货币防误伤
await runCase('2. 多 AI 平台公式标准化、智能去噪与货币金额防误伤', async () => {
  const raw = [
    '<think>内部思考：先推导再回答</think>',
    '已深度思考（用时 8 秒）',
    '> 正在检索文献...',
    '',
    '##核心结论',
    '模型成本在 $10 到 $30 之间【1†source】，准确率为 \\( 98.5\\% \\)[1](https://example.com)[2]。',
    '测试 citeturn0search3 清理。',
    '',
    '\\begin{cases}',
    'x, & x > 0 \\\\',
    '0, & x \\le 0',
    '\\end{cases}',
    '',
    '| 项 | 表达式 |',
    '| — | — |',
    '| 积分 | \\[\\int_0^1 x dx\\] |',
    '',
    '以上内容由 AI 生成，仅供参考。',
  ].join('\n');

  const { cleaned, stats } = cleanAiMarkdown(raw);
  assert.ok(!cleaned.includes('<think>'), '<think> 块应被清理');
  assert.ok(!cleaned.includes('已深度思考'), '顶部思考折叠块应被清理');
  assert.ok(!cleaned.includes('【1†source】'), '全角引用角标应被清理');
  assert.ok(!cleaned.includes('citeturn0search3'), 'ChatGPT 引用 token 应被清理');
  assert.ok(!cleaned.includes('https://example.com'), '数字链接角标应被清理');
  assert.ok(cleaned.includes('[2]'), '论文常规孤立引用角标 [2] 不应被误删');
  assert.ok(!cleaned.includes('以上内容由 AI 生成'), '末尾水印应被清理');
  assert.ok(cleaned.includes('$10 到 $30'), '货币金额 $10 到 $30 不应被误判为公式');
  assert.ok(cleaned.includes('## 核心结论'), '缺失空格的标题应自动修复');
  assert.ok(cleaned.includes('$98.5\\%$'), '行内公式 \\(...\\) 应转为紧致 $...$');
  assert.ok(cleaned.includes('$$\n\\begin{cases}'), '裸 \\begin{cases} 应被包裹为块级公式');
  assert.ok(cleaned.includes('| 积分 | $\\int_0^1 x dx$ |'), '表格行内 \\[...\\] 应转为单行 $...$ 防止拆断表格');
  assert.ok(stats.removedThinking >= 2 && stats.removedCitations >= 3 && stats.removedWatermark >= 1);
});

// 用例 3：Word 原生 OMML 公式校验（行内 + 积分/矩阵/分段函数 + 表格单元格内公式）
await runCase('3. 原生 Word OMML 公式校验（含表格单元格内嵌公式，零源码残留）', async () => {
  const md = [
    '# 数学公式综合测试',
    '',
    '行内公式：\\(E = mc^2\\) 与 $a^2 + b^2 = c^2$。',
    '',
    '\\[',
    '\\int_0^1 x^2 \\, dx = \\frac{1}{3}',
    '\\]',
    '',
    '\\begin{pmatrix}',
    '1 & 0 \\\\',
    '0 & 1',
    '\\end{pmatrix}',
    '',
    '| 指标 | 公式 |',
    '| --- | --- |',
    '| 面积 | \\(S = \\pi r^2\\) |',
    '| 均值 | \\[\\bar{x} = \\frac{1}{n}\\sum_{i=1}^n x_i\\] |',
  ].join('\n');

  const res = await convertMarkdownToDocx(md, { style: { preset: 'general' } });
  const { documentXml } = await unzipDocx(res.buffer);

  const oMathMatches = documentXml.match(/<m:oMath\b/g) || [];
  assert.ok(oMathMatches.length >= 6, `应至少生成 6 个原生 <m:oMath> 公式节点，实际为 ${oMathMatches.length}`);

  // 校验表格内部 <w:tc> 确实存在 <m:oMath>
  const tableXml = documentXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/)?.[0] || '';
  const tableMathCount = (tableXml.match(/<m:oMath\b/g) || []).length;
  assert.ok(tableMathCount >= 2, `表格单元格内应至少包含 2 个 <m:oMath> 节点，实际为 ${tableMathCount}`);

  // 校验正文中零原始公式定界符残留
  const plainTextRuns = [...documentXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join(' ');
  assert.ok(!plainTextRuns.includes('\\['), '正文不应残留 \\[');
  assert.ok(!plainTextRuns.includes('\\('), '正文不应残留 \\(');
  assert.ok(!plainTextRuns.includes('$$'), '正文不应残留 $$');
});

// 用例 4：学术论文三线表 XML 精确校验
await runCase('4. 学术论文三线表 XML 边框与表头去底纹精确校验', async () => {
  const md = [
    '# 实验对比',
    '',
    '正文段落用于验证首行缩进与宋体字体。',
    '',
    '\\[ y = ax + b \\]',
    '',
    '| 方法 | 准确率 | 耗时 |',
    '| --- | --- | --- |',
    '| 基线 | 88.2% | 90ms |',
    '| 本文 | 99.1% | 35ms |',
  ].join('\n');

  const res = await convertMarkdownToDocx(md, {
    style: { preset: 'academic', fontSize: 12, lineSpacing: '1.5', firstLineIndent: true, pageNumber: true },
  });
  const { zip, documentXml, stylesXml } = await unzipDocx(res.buffer);

  // 校验三线表边框
  const tableXml = documentXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/)?.[0] || '';
  assert.ok(tableXml.includes('<w:top w:val="single" w:sz="12" w:space="0" w:color="000000"/>'), '缺少 1.5pt 顶线');
  assert.ok(tableXml.includes('<w:bottom w:val="single" w:sz="12" w:space="0" w:color="000000"/>'), '缺少 1.5pt 底线');
  assert.ok(tableXml.includes('<w:left w:val="none"/>') && tableXml.includes('<w:right w:val="none"/>'), '三线表左右竖线必须为 none');
  assert.ok(tableXml.includes('<w:insideH w:val="none"/>') && tableXml.includes('<w:insideV w:val="none"/>'), '三线表内部横竖线必须为 none');
  assert.ok(tableXml.includes('<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>'), '缺少表头下 0.75pt 分隔线');
  assert.ok(!tableXml.includes('w:fill="F2F2F2"'), '学术三线表表头不应残留灰色底纹');

  // 校验中文字体与字号
  assert.ok(stylesXml.includes('w:eastAsia="宋体"'), '学术模式正文应为宋体');
  assert.ok(stylesXml.includes('w:ascii="Times New Roman"'), '学术模式西文应为 Times New Roman');
  assert.ok(stylesXml.includes('w:sz w:val="24"'), '小四字号应为 w:sz=24');

  // 校验正文首行缩进（含 twips 与 chars 兜底）& 独立公式居中不缩进且遵循 ECMA-376 子节点顺序
  assert.ok(documentXml.includes('w:firstLine="480" w:firstLineChars="200"'), '小四正文段落应同时包含 twips=480 与 firstLineChars=200');
  const mathPara = documentXml.match(/<w:p\b[^>]*>(?:(?!<\/w:p>).)*<m:oMath\b[\s\S]*?<\/w:p>/)?.[0] || '';
  assert.ok(mathPara.includes('<w:jc w:val="center"/>'), '独立块级公式段落应居中');
  assert.ok(!mathPara.includes('w:firstLineChars="200"'), '独立公式段落不应被首行缩进');
  assert.ok(
    mathPara.indexOf('<w:spacing') < mathPara.indexOf('<w:ind') &&
      mathPara.indexOf('<w:ind') < mathPara.indexOf('<w:jc'),
    '独立公式段落 <w:pPr> 必须严格满足 spacing -> ind -> jc 的 OOXML 顺序'
  );

  // 校验页脚页码注入
  const footerFile = zip.file('word/footer1.xml');
  assert.ok(footerFile, '开启页码时应生成 word/footer1.xml');
  const footerXml = await footerFile.async('string');
  assert.ok(footerXml.includes('PAGE'), '页脚应包含标准 PAGE 域');
  assert.ok(documentXml.includes('<w:footerReference w:type="default"'), 'document.xml 应绑定 footerReference');
});

// 用例 5：国标公文模式字体、三号字、固定值 28 磅行距及标题/公式自动降级 atLeast 防切顶校验
await runCase('5. 国标公文模式（仿宋_GB2312 + 三号 + 固定 28 磅 + 标题/公式防切顶）校验', async () => {
  const res = await convertMarkdownToDocx(
    '# 工作汇报\n\n## 一、进展情况\n\n项目按期推进，含行内公式 \\(\\frac{a}{b}\\)。\n\n- 列表行内公式 \\(\\sum_{i=1}^n x_i\\)\n\n\\[\\int_0^1 x\\,dx\\]',
    { style: { preset: 'official' } }
  );
  const { documentXml, stylesXml } = await unzipDocx(res.buffer);
  assert.ok(stylesXml.includes('w:eastAsia="仿宋_GB2312"'), '公文模式正文应为仿宋_GB2312');
  assert.ok(stylesXml.includes('w:eastAsia="楷体"'), '公文模式二级标题应为楷体');
  assert.ok(stylesXml.includes('w:line="560" w:lineRule="exact"'), '公文模式正文应设置固定值 28 磅行距');
  assert.ok(stylesXml.includes('w:sz w:val="32"'), '公文模式默认国标三号字应为 w:sz=32');
  const h1Block = stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(h1Block.includes('w:line="560" w:lineRule="atLeast"'), '公文标题应自动降级为 atLeast 避免切顶');
  assert.ok(
    h1Block.indexOf('<w:spacing') < h1Block.indexOf('<w:jc'),
    '公文一级标题 <w:pPr> 必须满足 spacing 在 jc 之前'
  );
  assert.ok(documentXml.includes('w:line="560" w:lineRule="atLeast"'), '固定行距下含公式段落应自动降级为 atLeast 防切顶');
});

// 用例 6：零报错铁律容错压测
await runCase('6. 零报错兜底压测（残缺公式 / 畸形表格 / 纯文本 / Emoji / HTML 标签）', async () => {
  const uglySamples = [
    '你好呀！这是一段完全没有 Markdown 语法的日常聊天记录 😀🚀✨',
    '未闭合的公式 $x + y = 1 和未闭合的块级 \\[\n\\frac{1}{2',
    '| 列1 | 列2\n| ---\n| 缺一格 | <div>奇怪标签</div> | 多一格 |',
    '   ',
  ];

  for (const sample of uglySamples) {
    const res = await convertMarkdownToDocx(sample);
    const { documentXml } = await unzipDocx(res.buffer);
    assert.ok(documentXml.includes('<w:body>'), '所有杂乱输入均须产出合法 Word XML');
  }
});

// 用例 7：HTTP 服务集成校验
await runCase('7. HTTP 服务集成（健康检查 / 本地 KaTeX / 转换下载 / 413 / 429 / 路径穿越防护）', async () => {
  const { server } = createAppServer({
    port: 0,
    host: '127.0.0.1',
    maxBodyBytes: 4096, // 测试用小上限，方便验证 413
    rateLimitWindowMs: 60_000,
    rateLimitMax: 3, // 测试用小配额，验证第 4 次触发 429
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 7.1 健康检查
    const healthResp = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthResp.status, 200);
    const healthData = await healthResp.json();
    assert.equal(healthData.status, 'ok');

    // 7.2 本地托管的 KaTeX 与共用 cleaner.js
    const katexResp = await fetch(`${baseUrl}/vendor/katex/katex.min.js`);
    assert.equal(katexResp.status, 200);
    const cleanerResp = await fetch(`${baseUrl}/shared/cleaner.js`);
    assert.equal(cleanerResp.status, 200);

    // 7.3 路径穿越防护、非法编码 400 与 HEAD 空响应体校验
    const traversalResp = await fetch(`${baseUrl}/%2e%2e/package.json`);
    assert.ok([403, 404].includes(traversalResp.status), `路径穿越应返回 403/404，实际 ${traversalResp.status}`);

    const badEncResp = await fetch(`${baseUrl}/%E0%A4%A`);
    assert.equal(badEncResp.status, 400, '非法 URI 编码应返回 400 而非 500');

    const headResp = await fetch(`${baseUrl}/styles.css`, { method: 'HEAD' });
    assert.equal(headResp.status, 200, 'HEAD /styles.css 应返回 200');
    assert.ok(Number(headResp.headers.get('content-length')) > 0, 'HEAD 应返回真实 Content-Length');
    const headBody = await headResp.arrayBuffer();
    assert.equal(headBody.byteLength, 0, 'HEAD 请求不应下发响应体');

    // 7.4 正常转换下载（消耗限流 1/3）
    const convResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        markdown: '# 测试文档\n\n行内公式 \\(x^2 + y^2 = r^2\\)',
        filename: '验收测试文档',
        style: { preset: 'academic' },
      }),
    });
    assert.equal(convResp.status, 200);
    assert.ok(
      (convResp.headers.get('content-disposition') || '').includes(encodeURIComponent('验收测试文档.docx')),
      'Content-Disposition 应包含编码后的中文文件名'
    );
    const buf = Buffer.from(await convResp.arrayBuffer());
    const { documentXml } = await unzipDocx(buf);
    assert.ok(documentXml.includes('<m:oMath'), '接口返回的 Word 应包含原生公式');

    // 7.5 超大请求体拦截 413（消耗限流 2/3）
    const bigResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markdown: 'A'.repeat(5000) }),
    });
    assert.equal(bigResp.status, 413, '超过 maxBodyBytes 应返回 413');

    // 7.6 限流拦截 429（第 3 次成功，第 4 次被拦截）
    const thirdResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markdown: '第三次请求' }),
    });
    assert.equal(thirdResp.status, 200);

    const fourthResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markdown: '第四次触发限流' }),
    });
    assert.equal(fourthResp.status, 429, '超出速率上限应返回 429');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// 用例 8：反代 TRUST_PROXY=true 防伪造 X-Forwarded-For 限流校验
await runCase('8. 反代 TRUST_PROXY=true 取真实客户端 IP（防伪造 X-Forwarded-For 绕过限流）', async () => {
  const { server } = createAppServer({
    port: 0,
    host: '127.0.0.1',
    trustProxy: true,
    trustProxyHops: 1,
    rateLimitWindowMs: 60_000,
    rateLimitMax: 2,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 同一真实客户端 203.0.113.5 连续伪造不同左侧 IP，仍应共享 2 次配额，第 3 次触发 429
    const r1 = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '1.1.1.1, 203.0.113.5' },
      body: JSON.stringify({ markdown: '第1次' }),
    });
    assert.equal(r1.status, 200);

    const r2 = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '8.8.8.8, 203.0.113.5' },
      body: JSON.stringify({ markdown: '第2次' }),
    });
    assert.equal(r2.status, 200);

    const r3 = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '9.9.9.9, 203.0.113.5' },
      body: JSON.stringify({ markdown: '第3次应被拦' }),
    });
    assert.equal(r3.status, 429, '伪造左侧 X-Forwarded-For 不应绕过同客户端限流');

    // 另一真实客户端 203.0.113.9 应拥有独立配额不被误伤
    const rOther = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '1.1.1.1, 203.0.113.9' },
      body: JSON.stringify({ markdown: '另一用户正常通过' }),
    });
    assert.equal(rOther.status, 200, '不同真实客户端应拥有独立限流配额');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// 用例 9：独立自定义字体、三号字与三线表开关覆盖校验
await runCase('9. 自定义中文字体（楷体）+ 三号字 + 独立三线表开关覆盖校验', async () => {
  const md = [
    '# 自定义格式测试',
    '',
    '这里验证手动选择字体与独立三线表开关。',
    '',
    '| 项目 | 数值 |',
    '| --- | --- |',
    '| A | 100 |',
  ].join('\n');

  const res = await convertMarkdownToDocx(md, {
    style: { preset: 'general', fontFamily: '楷体', fontSize: 16, threeLineTable: true },
  });
  const { documentXml, stylesXml } = await unzipDocx(res.buffer);

  assert.ok(stylesXml.includes('w:eastAsia="楷体"'), '自定义字体应输出 楷体');
  assert.ok(stylesXml.includes('w:ascii="Times New Roman"'), '楷体西文应自动搭配 Times New Roman');
  assert.ok(stylesXml.includes('w:sz w:val="32"'), '三号字（16pt）应为 w:sz=32');
  const h1Block = stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(h1Block.includes('w:eastAsia="楷体"'), '日常模式切换字体时标题应同步跟随');

  const tableXml = documentXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/)?.[0] || '';
  assert.ok(tableXml.includes('<w:top w:val="single" w:sz="12" w:space="0" w:color="000000"/>'), '日常模式开启独立三线表开关后应有 1.5pt 顶线');
  assert.ok(tableXml.includes('<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>'), '应有表头 0.75pt 分隔线');
  assert.ok(tableXml.includes('<w:insideV w:val="none"/>'), '三线表不应有内部竖线');

  // 反向校验：论文模式手动关闭三线表，应切回带浅灰表头与边框的网格表；同时验证 Word 扩展字体/半磅字号/最小值行距与 XML 注入过滤
  const gridRes = await convertMarkdownToDocx(md, {
    style: { preset: 'academic', fontFamily: '方正小标宋简体', fontSize: 13.5, lineSpacing: 'atleast22', threeLineTable: false },
  });
  const { documentXml: gridDocXml, stylesXml: gridStylesXml } = await unzipDocx(gridRes.buffer);
  const gridTableXml = gridDocXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/)?.[0] || '';
  assert.ok(gridTableXml.includes('w:insideV w:val="single"'), '论文模式关闭三线表后应恢复网格内部竖线');
  assert.ok(gridTableXml.includes('w:fill="F1F5F9"'), '论文模式切回网格表后应有清爽表头底纹');
  assert.ok(gridStylesXml.includes('w:eastAsia="方正小标宋简体"'), 'Word 印刷字体 方正小标宋简体 应正确写入 styles.xml');
  assert.ok(gridStylesXml.includes('w:sz w:val="27"'), '13.5pt 半磅字号应为 w:sz=27');
  assert.ok(gridStylesXml.includes('w:line="440" w:lineRule="atLeast"'), 'Word 最小值 22 磅行距应为 w:line=440 atLeast');

  // 非法字体名与非法配色（含 XML 特殊字符）必须被安全忽略回退到预设默认值
  const safeRes = await convertMarkdownToDocx(md, {
    style: { preset: 'general', fontFamily: '宋体"/><bad/>', lineSpacing: '2.5', colorTheme: '000000"/><bad/>' },
  });
  const { stylesXml: safeStylesXml } = await unzipDocx(safeRes.buffer);
  assert.ok(!safeStylesXml.includes('<bad/>'), '非法字体名或配色不可注入 XML');
  assert.ok(safeStylesXml.includes('w:eastAsia="微软雅黑"'), '非法字体名应安全回退预设字体');
  assert.ok(safeStylesXml.includes('w:line="600" w:lineRule="auto"'), '2.5 倍行距应为 w:line=600 auto');

  // 校验文档主题配色覆盖：内置「公文朱红」与自定义十六进制 #2563EB
  const redRes = await convertMarkdownToDocx(md, {
    style: { preset: 'official', colorTheme: 'official-red' },
  });
  const { stylesXml: redStylesXml } = await unzipDocx(redRes.buffer);
  const redH1Block = redStylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(redH1Block.includes('w:color w:val="B91C1C"'), '公文朱红一级标题应写入 B91C1C');

  const customHexRes = await convertMarkdownToDocx(md, {
    style: { preset: 'general', colorTheme: '#2563EB' },
  });
  const { stylesXml: hexStylesXml } = await unzipDocx(customHexRes.buffer);
  const hexH1Block = hexStylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(hexH1Block.includes('w:color w:val="2563EB"'), '自定义色值 #2563EB 应写入标题颜色');
});

// 用例 13：Stage 0 核心质量回归（中文紧邻公式 / OOXML 顺序 / 多页 updateFields / 新版 AI 清洗 / 无空格货币保护）
await runCase('13. 质量回归：中文紧邻公式、三线表 OOXML 顺序、updateFields、新版 AI 清洗与无空格货币保护', async () => {
  const md = [
    '已思考（用时 6 秒）',
    '> 内部推导中...',
    '',
    '# 公式与清洗回归',
    '',
    '包含行内公式 \\( E = mc^2 \\)、定积分，以及令$x=1$时（$n\\ge 1$），单侧空格 $ y^2$ 也应识别[citation:1]citeturn0search1turn0search4。',
    '费用在$10到$30之间不应被当成公式，且 ~~旧方案~~ 不应标大红。',
    '',
    '| 列1 | 列2 |',
    '| --- | --- |',
    '| 第一行<br>第二行 | \\(a+b\\) |',
    '',
    '本回答由 AI 生成，内容仅供参考，请仔细甄别。',
  ].join('\n');

  const { cleaned } = cleanAiMarkdown(md);
  assert.ok(!cleaned.includes('已思考'), '新版「已思考」思考块应被清理');
  assert.ok(!cleaned.includes('[citation:1]'), '[citation:1] 应被清理');
  assert.ok(!cleaned.includes('citeturn0search1'), '多源 citeturn 应被清理');
  assert.ok(!cleaned.includes('请仔细甄别'), 'DeepSeek 新版尾注应被清理');
  assert.ok(!cleaned.includes('<br>'), '表格内 <br> 应被清洗');
  assert.ok(cleaned.includes('$y^2$'), '单侧空格行内公式 $ y^2$ 应被收紧');

  // 预览安全层不应把无空格货币 $10到$30 误识别为公式
  const safeMarked = createSafeMarked(Marked);
  const previewRes = compileSafePreviewMarkdown('费用在$10到$30之间，公式$x=1$时成立。', safeMarked);
  assert.equal(previewRes.mathTokens.length, 1, '预览层应仅提取 1 个真实公式 $x=1$，不误判 $10到$30');

  const res = await convertMarkdownToDocx(md, { style: { preset: 'academic', pageNumber: true } });
  const { zip, documentXml, stylesXml } = await unzipDocx(res.buffer);

  // 中文紧邻公式全部产出原生 <m:oMath> 且零 $ 与 \u200A 残留
  const oMathCount = (documentXml.match(/<m:oMath\b/g) || []).length;
  assert.ok(oMathCount >= 5, `应至少产出 5 个 <m:oMath>（含中文紧邻与表格内公式），实际 ${oMathCount}`);
  assert.ok(!documentXml.includes('\u200A'), '输出 document.xml 不应残留临时 \\u200A');
  const textRuns = [...documentXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join(' ');
  assert.ok(!textRuns.includes('$E = mc^2$'), '紧跟顿号的公式不应残留字面量 $E = mc^2$');
  assert.ok(!textRuns.includes('$x=1$'), '紧跟汉字的公式不应残留字面量 $x=1$');
  assert.ok(!textRuns.includes('$n\\ge 1$'), '紧跟中文右括号的公式不应残留字面量');

  // 三线表表头 <w:tcBorders> 严格排在 <w:vAlign> 之前（符合 ECMA-376）
  const firstTcPr = documentXml.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/)?.[0] || '';
  if (firstTcPr.includes('<w:vAlign')) {
    assert.ok(
      firstTcPr.indexOf('<w:tcBorders>') < firstTcPr.indexOf('<w:vAlign'),
      '三线表表头 <w:tcBorders> 必须位于 <w:vAlign> 之前'
    );
  }

  // settings.xml 自动更新页码域 + MdDel 覆写为非大红
  const settingsFile = zip.file('word/settings.xml');
  assert.ok(settingsFile, '应存在 word/settings.xml');
  const settingsXml = await settingsFile.async('string');
  assert.ok(settingsXml.includes('w:updateFields'), '开启页码时应在 settings.xml 写入 updateFields');
  const delBlock = stylesXml.match(/<w:style\b[^>]*w:styleId="MdDel"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(!delBlock.includes('FF0000'), 'MdDel 删除线不应保持默认大红 FF0000');
});

// 用例 14：Stage 0 运维与防护回归（gzip / ETag 304 / 跨站 Origin 403 / 复杂度熔断 413）
await runCase('14. 运维回归：静态资源 gzip + ETag 304、跨站 Origin 403 与超量公式复杂度熔断 413', async () => {
  const { server } = createAppServer({
    port: 0,
    host: '127.0.0.1',
    rateLimitMax: 20,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 14.1 gzip + ETag / 304
    const cssResp = await fetch(`${baseUrl}/styles.css`, {
      headers: { 'Accept-Encoding': 'gzip' },
    });
    assert.equal(cssResp.status, 200);
    const etag = cssResp.headers.get('etag');
    assert.ok(etag, '静态资源应返回 ETag');
    assert.equal(cssResp.headers.get('content-encoding'), 'gzip', '支持 gzip 客户端应返回 gzip 压缩');

    const notModResp = await fetch(`${baseUrl}/styles.css`, {
      headers: { 'If-None-Match': etag },
    });
    assert.equal(notModResp.status, 304, '匹配 ETag 应返回 304 Not Modified');

    // 14.2 跨站 Origin 拦截 403
    const evilOriginResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-wrapper.example.com',
      },
      body: JSON.stringify({ markdown: '# 跨站白嫖测试' }),
    });
    assert.equal(evilOriginResp.status, 403, '跨站 Origin 调用应返回 403');

    // 14.3 公式炸弹复杂度熔断 413
    const mathBomb = Array.from({ length: 480 }, (_, i) => `$x_${i}=1$`).join(' ');
    const bombResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markdown: mathBomb }),
    });
    assert.equal(bombResp.status, 413, '超过单次公式数量上限应返回 413 熔断');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// 用例 15：扩展排版检查器 5 项 OOXML 校验（页边距 / 横向 A4 / 段距 / 自定义页眉防注入 / 一级标题居中）
await runCase('15. 页面设置回归：横向 A4、窄页边距、宽松段距、一级标题居中与自定义页眉防 XML 注入', async () => {
  const res = await convertMarkdownToDocx('# 页面扩展测试\n\n第一段正文内容。\n\n第二段正文内容。', {
    style: {
      preset: 'general',
      pageOrientation: 'landscape',
      pageMargins: 'narrow',
      paragraphSpacing: 'relaxed',
      centerH1: true,
      pageNumber: true,
      headerText: '2026 <实验> & "报告"',
    },
  });
  const { zip, documentXml, stylesXml } = await unzipDocx(res.buffer);

  // 1. 宽松段距（段前 4 磅 = 80 twips / 段后 10 磅 = 200 twips）与日常模式下手动居中 H1
  const paraBlock = stylesXml.match(/<w:style\b[^>]*w:styleId="MdParagraph"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(paraBlock.includes('w:before="80" w:after="200"'), '宽松段距应写入 before=80 after=200 (4/10磅)');
  const h1Block = stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(h1Block.includes('<w:jc w:val="center"/>'), '开启 centerH1 后一级标题应居中');

  // 2. 自定义「行」单位段距（段前 0.5 行 / 段后 1 行）与「无段距」（0/0 磅）精确写入校验
  const customLinesRes = await convertMarkdownToDocx('# 自定义行段距\n\n第一段。\n\n第二段。', {
    style: {
      preset: 'general',
      paragraphSpacing: 'custom',
      paragraphSpacingCustom: { before: 0.5, after: 1, unit: 'lines' },
    },
  });
  const customLinesZip = await unzipDocx(customLinesRes.buffer);
  const customParaBlock =
    customLinesZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdParagraph"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(
    customParaBlock.includes('w:beforeLines="50"') && customParaBlock.includes('w:afterLines="100"'),
    '自定义行段距应精确写入 beforeLines=50 (0.5行) 与 afterLines=100 (1行)'
  );

  const noneRes = await convertMarkdownToDocx('# 无段距测试\n\n第一段。', {
    style: { preset: 'academic', paragraphSpacing: 'none' },
  });
  const noneZip = await unzipDocx(noneRes.buffer);
  const noneParaBlock =
    noneZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdParagraph"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(noneParaBlock.includes('w:before="0" w:after="0"'), '无段距模式应写入 before=0 after=0');

  // 2.1 自定义上下左右页边距（cm -> twips 精确换算校验）
  const customMarginRes = await convertMarkdownToDocx('# 自定义页边距\n\n第一段。', {
    style: {
      preset: 'general',
      pageMargins: 'custom',
      pageMarginsCustom: { top: 2.5, bottom: 2.0, left: 3.0, right: 1.5 },
    },
  });
  const customMarginZip = await unzipDocx(customMarginRes.buffer);
  const customMarginSect =
    customMarginZip.documentXml.match(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/)?.[0] || '';
  assert.ok(
    customMarginSect.includes('w:top="1417" w:right="850" w:bottom="1134" w:left="1701"'),
    '自定义厘米页边距 (2.5/2.0/3.0/1.5cm) 应精确换算并写入 twips'
  );

  // 2.2 独立标题字体 + 两端对齐 + B5 纸张 + 自定义页脚与第 X/N 页 + 章节大标题分页（跳过首章）
  const richLayoutRes = await convertMarkdownToDocx(
    '# 第一章 引言\n\n第一段正文。\n\n# 第二章 方法\n\n第二段正文。',
    {
      style: {
        preset: 'general',
        headingFont: '方正小标宋简体',
        bodyAlign: 'justify',
        paperSize: 'b5',
        pageBreakBeforeH1: true,
        pageNumber: true,
        pageNumberStyle: 'cn-total',
        footerText: '内部资料 <机密>',
      },
    }
  );
  const richZip = await unzipDocx(richLayoutRes.buffer);
  const richH1 = richZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  const richPara = richZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdParagraph"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(richH1.includes('w:eastAsia="方正小标宋简体"'), '独立标题字体应写入 MdHeading1');
  assert.ok(richPara.includes('<w:jc w:val="both"/>'), '两端对齐应写入 MdParagraph <w:jc w:val="both"/>');
  assert.ok(richZip.documentXml.includes('w:w="9979" w:h="14175"'), 'B5 纸张应写入 9979x14175 twips');
  const pageBreakCount = (richZip.documentXml.match(/<w:pageBreakBefore\/>/g) || []).length;
  assert.equal(pageBreakCount, 1, '大标题自动分页应仅在第 2 个起的一级标题写入 pageBreakBefore（首页不留白）');
  const richFooterXml = await richZip.zip.file('word/footer1.xml').async('string');
  assert.ok(
    richFooterXml.includes('内部资料 &lt;机密&gt;') &&
      richFooterXml.includes('PAGE') &&
      richFooterXml.includes('NUMPAGES'),
    '自定义页脚与第 1/N 页应写入转义文字、PAGE 与 NUMPAGES 域'
  );

  // 2.3 专业级扩展：独立英文字体 + 大气标题 + 暗色代码块 + 居右页眉 + 斜向水印 + 首页不同 + TOC 目录域 + 跨页重复表头
  const proRes = await convertMarkdownToDocx(
    '# 专业排版总测\n\n```js\nconsole.log(1);\n```\n\n| 列A | 列B |\n| --- | --- |\n| 1 | 2 |',
    {
      style: {
        preset: 'general',
        enFontOverride: 'Times New Roman',
        headingScale: 'large',
        codeTheme: 'dark',
        headerText: '右对齐页眉',
        headerAlign: 'right',
        watermarkText: '内部<机密>',
        differentFirstPage: true,
        includeToc: true,
        repeatTableHeader: true,
      },
    }
  );
  const proZip = await unzipDocx(proRes.buffer);
  assert.ok(proZip.stylesXml.includes('w:ascii="Times New Roman"'), '独立英文字体应覆盖 ascii/hAnsi');
  const proH1 = proZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(proH1.includes('w:sz w:val="37"'), '大气标题比例下 10.5pt 正文对应 H1 应为 18.5pt (sz=37)');
  const proCode = proZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdCode"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(proCode.includes('w:fill="1E293B"') && proCode.includes('w:color w:val="F1F5F9"'), '暗色代码块应写入深灰底色与浅色文字');
  assert.ok(proZip.documentXml.includes('TOC \\o "1-3"'), '开启自动目录应写入 Word 原生 TOC 域');
  assert.ok(proZip.documentXml.includes('<w:titlePg/>'), '开启首页隐藏页眉页脚应写入 <w:titlePg/>');
  assert.ok(
    proZip.documentXml.includes('<w:tblHeader/>') && proZip.documentXml.includes('<w:cantSplit/>'),
    '开启长表格跨页重复表头应写入 tblHeader 与 cantSplit'
  );
  const proHdrXml = await proZip.zip.file('word/header1.xml').async('string');
  assert.ok(proHdrXml.includes('<w:jc w:val="right"/>'), '页眉居右对齐应写入 w:jc="right"');
  assert.ok(proHdrXml.includes('string="内部&lt;机密&gt;"'), '文字水印应写入 VML textpath 并严格 XML 转义');
  const proSettingsXml = await proZip.zip.file('word/settings.xml').async('string');
  assert.ok(proSettingsXml.includes('<w:updateFields w:val="true"/>'), '开启自动目录应启用 updateFields');

  // 2.4 新增 12 套配色（academic-indigo）与 6 套代码块（terminal）+ 具体标题字号（custom 二号/小三/小四 与 official 国标二号/三号）导出校验
  const themeCodeRes = await convertMarkdownToDocx('# 配色与终端代码\n\n## 二级标题\n\n### 三级标题\n\n```bash\necho hello\n```', {
    style: {
      preset: 'general',
      colorTheme: 'academic-indigo',
      codeTheme: 'terminal',
      headingSizeMode: 'custom',
      headingSizesCustom: { h1: 22, h2: 15, h3: 12 },
    },
  });
  const themeCodeZip = await unzipDocx(themeCodeRes.buffer);
  const indigoH1 =
    themeCodeZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  const indigoH2 =
    themeCodeZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading2"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  const indigoH3 =
    themeCodeZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading3"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  const termCode =
    themeCodeZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdCode"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(indigoH1.includes('w:color w:val="312E81"'), '学术靛紫配色应写入 312E81 一级标题色');
  assert.ok(indigoH1.includes('w:sz w:val="44"'), '自定义一级标题二号 (22pt) 应写入 w:sz=44');
  assert.ok(indigoH2.includes('w:sz w:val="30"'), '自定义二级标题小三 (15pt) 应写入 w:sz=30');
  assert.ok(indigoH3.includes('w:sz w:val="24"'), '自定义三级标题小四 (12pt) 应写入 w:sz=24');
  assert.ok(
    termCode.includes('w:fill="111827"') && termCode.includes('w:color w:val="D1FAE5"'),
    '纯黑终端代码块应写入 111827 底色与 D1FAE5 文字色'
  );

  // 2.5 公文预设默认标题字号应严格对齐 GB/T 9704（H1 二号 22pt=sz44 / H2 三号 16pt=sz32）
  const officialHeadRes = await convertMarkdownToDocx('# 公文大标题\n\n## 一、正文小节\n\n正文内容。', {
    style: { preset: 'official' },
  });
  const officialHeadZip = await unzipDocx(officialHeadRes.buffer);
  const offH1 =
    officialHeadZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  const offH2 =
    officialHeadZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading2"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(offH1.includes('w:sz w:val="44"'), '公文国标一级标题应为二号 (22pt -> sz=44)');
  assert.ok(offH2.includes('w:sz w:val="32"'), '公文国标二级标题应为三号 (16pt -> sz=32)');

  // 2.6 细节排版三项：标题自动编号（中文一、+ 跳过总标题与代码块）、表格独立字号（小五 9pt）、引用样式（楷体引文 / 细线框）
  const detailMd = [
    '# 论文总标题',
    '',
    '## 1. 引言',
    '',
    '### 背景介绍',
    '',
    '> 这是一段学术引用文字。',
    '',
    '```python',
    '# 代码注释绝不能被编号',
    'x = 1',
    '```',
    '',
    '| 指标 | 数值 |',
    '| --- | --- |',
    '| F1 | 0.96 |',
  ].join('\n');

  const detailRes = await convertMarkdownToDocx(detailMd, {
    style: {
      preset: 'academic',
      headingNumbering: 'chinese',
      tableFontSize: 9,
      quoteStyle: 'academic',
    },
  });
  const detailZip = await unzipDocx(detailRes.buffer);
  const detailText = [...detailZip.documentXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
    .map((m) => m[1])
    .join('\n');
  assert.ok(detailText.includes('论文总标题') && !detailText.includes('一、论文总标题'), '唯一 H1 总标题不应被自动编号');
  assert.ok(detailText.includes('一、引言'), 'H2 应去除旧前缀并编号为 一、引言');
  assert.ok(detailText.includes('（一）背景介绍'), 'H3 应编号为 （一）背景介绍');
  assert.ok(detailText.includes('# 代码注释绝不能被编号'), '代码块内 # 注释必须原样保留');

  const tblCellStyle =
    detailZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdTableCell"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  const academicQuoteStyle =
    detailZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdBlockquote"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(tblCellStyle.includes('w:sz w:val="18"'), '小五表格字号 (9pt) 应写入 w:sz=18');
  assert.ok(
    academicQuoteStyle.includes('w:eastAsia="楷体"') &&
      academicQuoteStyle.includes('w:left="480" w:right="480"') &&
      !academicQuoteStyle.includes('<w:pBdr>'),
    '楷体引文样式应写入楷体、左右缩进 480 且无边框'
  );

  const borderQuoteRes = await convertMarkdownToDocx(detailMd, {
    style: { preset: 'general', headingNumbering: 'decimal', quoteStyle: 'border' },
  });
  const borderQuoteZip = await unzipDocx(borderQuoteRes.buffer);
  const borderText = [...borderQuoteZip.documentXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
    .map((m) => m[1])
    .join('\n');
  assert.ok(borderText.includes('1. 引言') && borderText.includes('1.1 背景介绍'), '数字多级编号应输出 1. 与 1.1');
  const borderQuoteBlock =
    borderQuoteZip.stylesXml.match(/<w:style\b[^>]*w:styleId="MdBlockquote"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(borderQuoteBlock.includes('<w:top w:val="single"'), '细线框引用样式应写入四边单线边框');

  // 2. 横向 A4、窄页边距与 sectPr 严格子元素顺序（headerReference -> footerReference -> pgSz -> pgMar）
  const sectPr = documentXml.match(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/)?.[0] || '';
  assert.ok(sectPr.includes('w:w="16838" w:h="11906" w:orient="landscape"'), '横向 A4 应写入 16838x11906 landscape');
  assert.ok(sectPr.includes('w:top="720" w:right="720" w:bottom="720" w:left="720"'), '窄页边距应写入 720 twips');
  assert.ok(
    sectPr.indexOf('<w:headerReference') < sectPr.indexOf('<w:footerReference') &&
      sectPr.indexOf('<w:footerReference') < sectPr.indexOf('<w:pgSz') &&
      sectPr.indexOf('<w:pgSz') < sectPr.indexOf('<w:pgMar'),
    'sectPr 必须满足 headerReference -> footerReference -> pgSz -> pgMar 顺序'
  );

  // 3. 自定义页眉 XML 严格转义防注入
  const headerFile = zip.file('word/header1.xml');
  assert.ok(headerFile, '填写页眉文字后应生成 word/header1.xml');
  const headerXml = await headerFile.async('string');
  assert.ok(headerXml.includes('2026 &lt;实验&gt; &amp; &quot;报告&quot;'), '页眉特殊字符必须完成 XML 转义');
});

// 用例 10：LFI / SSRF / 不可达图片宕机免疫 + 字面量占位符碰撞防护
await runCase('10. 安全回归：Markdown 图片 LFI/SSRF/宕机免疫与占位符防碰撞校验', async () => {
  const hostileMd = [
    '# 安全压测',
    '',
    '![本地文件读取](/etc/passwd)',
    '![不可达地址防宕机](http://127.0.0.1:1/never-reachable.png)',
    '![内网元数据](http://169.254.169.254/latest/meta-data/)',
    '正文含字面量 @@DOCX_TABLE_0@@ 不应破坏表格还原。',
    '',
    '| 列1 | 列2 |',
    '| --- | --- |',
    '| 值1 | 值2 |',
  ].join('\n');

  const res = await convertMarkdownToDocx(hostileMd, { style: { preset: 'general' } });
  const { documentXml } = await unzipDocx(res.buffer);
  assert.ok(documentXml.includes('@@DOCX_TABLE_0@@'), '正文字面量 @@DOCX_TABLE_0@@ 应原样保留');
  assert.ok(documentXml.includes('<w:tbl'), '表格应正常输出不被字面量占位符破坏');
  assert.ok(!documentXml.includes('root:x:0:0'), '不应读取本地文件内容');
});

// 用例 11：前端共享预览安全模块 XSS / 危险链接 / 图片 alt 逃逸拦截校验
await runCase('11. 安全回归：预览 Markdown 禁用原始 HTML、危险链接协议与图片 alt 注入防护', async () => {
  const safeMarked = createSafeMarked(Marked);
  const xssMd = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '[恶意链接](javascript:alert(1))',
    '[安全链接](https://example.com)',
    '![x" onerror="alert(1)](https://evil.test/track.png)',
    '行内公式 $E = mc^2$ 与块级公式：',
    '',
    '$$\\int_0^1 x\\,dx$$',
  ].join('\n\n');

  const { html, mathTokens, mathPrefix } = compileSafePreviewMarkdown(xssMd, safeMarked);
  assert.ok(!/<script\b/i.test(html), '原始 <script> 必须被转义');
  assert.ok(!/<img\b/i.test(html), '预览区不应输出原始 <img> 标签以防 alt 注入与外链探测');
  assert.ok(!/javascript:/i.test(html), 'javascript: 链接必须被剥离');
  assert.ok(html.includes('href="https://example.com"'), '合法 https 链接应正常保留');
  assert.ok(html.includes('rel="noopener noreferrer"'), '合法外链应附带 noopener noreferrer');
  assert.equal(mathTokens.length, 2, '应提取出 2 个公式 token');
  assert.ok(html.includes(`${mathPrefix}0END`), 'HTML 中应仅含随机 nonce 公式占位符');
});

// 用例 12：并发 503 保护、非对象 JSON 400、CSP 安全头与共用静态路由校验
await runCase('12. 运维安全：单实例并发 503 保护、CSP 响应头、非对象 JSON 400 与共享模块路由', async () => {
  let releaseFirst;
  const firstEntered = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  let finishFirst;
  const holdFirst = new Promise((resolve) => {
    finishFirst = resolve;
  });

  const { server } = createAppServer({
    port: 0,
    host: '127.0.0.1',
    maxConcurrentConversions: 1,
    rateLimitMax: 20,
    convertFn: async (md, opts) => {
      releaseFirst();
      await holdFirst;
      return convertMarkdownToDocx(md, opts);
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 12.1 首页 CSP 头与共享脚本路由
    const homeResp = await fetch(`${baseUrl}/`);
    assert.equal(homeResp.status, 200);
    const csp = homeResp.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("script-src 'self'") && csp.includes("style-src 'self' 'unsafe-inline'"), '首页应下发兼容 KaTeX 的严格 CSP');

    const presetsResp = await fetch(`${baseUrl}/shared/presets.js`);
    assert.equal(presetsResp.status, 200, '/shared/presets.js 必须可访问');
    const previewSafeResp = await fetch(`${baseUrl}/shared/preview-safe.js`);
    assert.equal(previewSafeResp.status, 200, '/shared/preview-safe.js 必须可访问');

    // 12.2 非对象 JSON 返回 400 而非 500
    const nullJsonResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'null',
    });
    assert.equal(nullJsonResp.status, 400, 'JSON null 请求体应返回 400');

    // 12.3 并发保护：第 1 个占满槽位，第 2 个立即返回 503 + Retry-After
    const p1 = fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markdown: '# 第一个请求' }),
    });
    await firstEntered;

    const r2 = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markdown: '# 第二个并发请求' }),
    });
    assert.equal(r2.status, 503, '超出单实例并发上限应快速返回 503');
    assert.ok(Number(r2.headers.get('retry-after')) >= 1, '503 应返回 Retry-After');

    finishFirst();
    const r1 = await p1;
    assert.equal(r1.status, 200, '首个请求应正常完成并释放并发槽');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// 用例 16：高保真原生 OMML 公式全量回归（重音/极限/下括号/多行对齐/分段函数/组合数/加粗包公式/252公式）
await runCase('16. 原生 OMML 公式回归：重音/极限/多行aligned/cases定界符/加粗公式与样例3修复', async () => {
  const md = [
    '# 复杂公式回归测试',
    '',
    '重音与向量：$\\hat{x}$、$\\bar{y}$、$\\vec{a}$、$\\overline{AB}$，三角函数 $\\cos\\theta$，组合数 $\\binom{n}{k}$，年化交易日取 \\(252\\) 天。',
    '',
    '加粗强调公式：**$x^2 + 1$**，以及**年化夏普比率（Sharpe Ratio）**与**最大回撤（Max Drawdown）**。',
    '',
    '$$\\lim_{n \\to \\infty} \\frac{1}{n} = 0$$',
    '',
    '$$\\underbrace{a+b}_{\\text{two}} = \\overset{\\text{def}}{=} c$$',
    '',
    '$$\\begin{aligned} y &= ax + b \\\\ z &= cx + d \\end{aligned}$$',
    '',
    '$$\\begin{cases} x, & x > 0 \\\\ 0, & x \\le 0 \\end{cases}$$',
  ].join('\n');

  // 预览安全层不应把 \(252\) 当美元，且中文全角括号加粗正常生成 <strong>
  const { cleaned } = cleanAiMarkdown(md);
  const safeMarked = createSafeMarked(Marked);
  const preview = compileSafePreviewMarkdown(cleaned, safeMarked);
  assert.ok(!preview.html.includes('$252$'), '预览不应把 \\(252\\) 退化成字面量 $252$');
  assert.ok(
    preview.html.includes('<strong>年化夏普比率（Sharpe Ratio）</strong>与<strong>最大回撤（Max Drawdown）</strong>'),
    '中文全角括号紧邻加粗星号应正确拆分为两个 <strong>'
  );

  const res = await convertMarkdownToDocx(md, { style: { preset: 'academic' } });
  assert.equal(res.usedFallback, false, '复杂公式回归不应触发降级');
  const { documentXml } = await unzipDocx(res.buffer);

  // 校验重音/上划线底数完整保留，且不含导致 Word 显示豆腐块的不可见操作符 U+2061~U+2064
  assert.ok(!/[\u2061-\u2064]/.test(documentXml), 'OMML 不应包含导致 Word 豆腐块的不可见操作符 U+2061~U+2064');
  assert.ok(documentXml.includes('<m:acc>') && documentXml.includes('>x</m:t>'), '\\hat{x} 必须保留底数 x');
  assert.ok(
    documentXml.includes('<m:bar>') && documentXml.includes('>A</m:t>') && documentXml.includes('>B</m:t>'),
    '\\overline{AB} 必须保留底数 A 与 B'
  );
  // 校验极限与下括号/上标等号
  assert.ok(documentXml.includes('<m:limLow>') && documentXml.includes('>lim</m:t>'), '\\lim 必须保留 lim 与下标');
  assert.ok(documentXml.includes('<m:groupChr>') && documentXml.includes('>def</m:t>'), '\\underbrace 与 \\overset 内容必须保留');
  // 校验多行 aligned 完整保留两行与全部变量（不再被腰斩）
  assert.ok(
    documentXml.includes('<m:m>') &&
      documentXml.includes('>y</m:t>') &&
      documentXml.includes('>z</m:t>') &&
      documentXml.includes('>d</m:t>'),
    '\\begin{aligned} 多行推导必须完整保留全部行与左端变量'
  );
  // 校验分段函数可伸缩定界符与组合数无分数线
  assert.ok(documentXml.includes('<m:d>') && documentXml.includes('m:begChr m:val="{"'), '\\begin{cases} 应生成可伸缩 <m:d> 大括号');
  assert.ok(documentXml.includes('<m:type m:val="noBar"/>'), '\\binom{n}{k} 不应画多余分数线');
  // 校验 **$x^2 + 1$** 零裸星号残留
  const plainRuns = [...documentXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join(' ');
  assert.ok(!plainRuns.includes('**'), '加粗包裹公式与全角括号加粗不应残留裸 ** 星号');
  assert.ok(!plainRuns.includes('$252$'), 'Word 中不应把 \\(252\\) 退化成字面量 $252$');
});

// 用例 17：清洗边界、空代码块、表格竖线、标题年份保护、图片占位、无 MdSpace 空行、假开关与扩展元素回归
await runCase('17. 边界回归：空代码块/表格竖线/年份编号/图片占位/无空行/假开关/任务列表与HTML标签', async () => {
  const md = [
    '# 年度工作报告',
    '',
    '```',
    '```',
    '',
    '## 2026 年度工作总结',
    '',
    '参见第【1】条说明，含化学式 H<sub>2</sub>O、上标 x<sup>2</sup> 与 <u>重点标注</u>，以及空代码块后的公式 \\[E=mc^2\\]。',
    '',
    '![系统架构图](https://example.com/arch.png)',
    '',
    '| 概率表达式 | 多行说明 |',
    '| --- | --- |',
    '| $P(A|B)$ | 第一行<br>第二行 |',
    '',
    '- [x] 已完成任务',
    '',
    '```latex',
    '\\frac{a}{b}',
    '```',
    '',
    '正文中段提到思考过程：',
    '> 这是正常引用内容，不能被误删。',
  ].join('\n');

  const { cleaned, stats } = cleanAiMarkdown(md);
  assert.ok(cleaned.includes('【1】'), '正文普通中文序号【1】不应被误删');
  assert.ok(cleaned.includes('这是正常引用内容'), '正文中段普通“思考过程”引用不应被误删');
  assert.ok(stats.blockMath >= 1, '空代码块之后的 \\[E=mc^2\\] 必须正常被识别');

  const res = await convertMarkdownToDocx(md, {
    style: {
      preset: 'academic',
      headingNumbering: 'chinese',
      repeatTableHeader: false,
    },
  });
  const { documentXml, stylesXml } = await unzipDocx(res.buffer);

  // 1. 标题编号不吞 2026 年份
  const textAll = [...documentXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join('\n');
  assert.ok(textAll.includes('一、2026 年度工作总结'), '标题编号不应吞掉年份 2026');
  // 2. 图片保留文字占位
  assert.ok(textAll.includes('[图片：系统架构图]'), '导出 Word 应保留图片文字占位而非静默蒸发');
  // 3. 无 MdSpace 隐形空行段落
  assert.ok(!documentXml.includes('w:val="MdSpace"'), '开启 collapseEmptyLines 后不应插入 MdSpace 隐形空行');
  // 4. 关闭 repeatTableHeader 后真正剥离 tblHeader
  assert.ok(!documentXml.includes('<w:tblHeader/>'), '关闭跨页重复表头后不应残留 <w:tblHeader/>');
  // 5. 表格内 $P(A|B)$ 完整转为公式且 <br> 转为 <w:br/>，表格宽度适配 A4 版心（<= 9000 twips）
  const tblXml = documentXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/)?.[0] || '';
  assert.ok(tblXml.includes('<m:oMath>') && tblXml.includes('<w:br/>'), '表格内 $P(A|B)$ 应正常成公式且 <br> 转为软换行');
  const tblWMatch = tblXml.match(/<w:tblW\s+w:w="(\d+)"\s+w:type="dxa"\/>/);
  assert.ok(tblWMatch && Number(tblWMatch[1]) <= 9000, `A4 常规页边距表格总宽应适配版心 <= 9000，实际 ${tblWMatch?.[1]}`);
  // 6. 安全行内 HTML 转为 Word 原生格式，不印出字面标签
  assert.ok(documentXml.includes('w:val="subscript"') && documentXml.includes('w:val="superscript"') && documentXml.includes('<w:u w:val="single"/>'), 'sub/sup/u 标签应转为 Word 原生样式');
  assert.ok(!textAll.includes('<sub>') && !textAll.includes('<u>'), '正文不应印出原始 HTML 标签字面量');
  // 7. ```latex 代码块保持为 MdCode 而非误转居中公式
  assert.ok(documentXml.includes('w:val="MdCode"') && textAll.includes('\\frac{a}{b}'), '```latex 代码块应作为代码块导出而非强转公式');
  // 8. 任务列表不带 MS Gothic 豆腐块字体且脚注样式不强加整段上标
  assert.ok(!documentXml.includes('MS Gothic'), '任务列表不应硬编码 Windows 专属 MS Gothic');
  const fnBlock = stylesXml.match(/<w:style\b[^>]*w:styleId="MdFootnote"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(!fnBlock.includes('vertAlign w:val="superscript"'), 'MdFootnote 脚注正文不应整段上标');
});

// 用例 18：GB/T 9704 国标公文规范（一二级字体顺序与不加粗、四号页码、行网格）与首页不同保留水印回归
await runCase('18. 国标公文规范（小标宋/黑体/楷体顺序与四号页码）+ 首页不同保留水印回归', async () => {
  const md = '# 关于推进信息化建设的通知\n\n各部门：\n\n## 工作进展\n\n### 具体举措\n\n正文内容按计划推进。';
  const res = await convertMarkdownToDocx(md, {
    style: {
      preset: 'official',
      headingNumbering: 'chinese',
      differentFirstPage: true,
      watermarkText: '内部机密',
      pageNumber: true,
    },
  });
  const { zip, documentXml, stylesXml } = await unzipDocx(res.buffer);

  const h1 = stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  const h2 = stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading2"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  const h3 = stylesXml.match(/<w:style\b[^>]*w:styleId="MdHeading3"[^>]*>[\s\S]*?<\/w:style>/)?.[0] || '';
  assert.ok(h1.includes('w:eastAsia="方正小标宋简体"') && !h1.includes('<w:b/>'), '公文 H1 总标题应为方正小标宋简体且不加粗');
  assert.ok(h2.includes('w:eastAsia="黑体"') && !h2.includes('<w:b/>'), '公文 H2（一、）应为黑体且不加粗');
  assert.ok(h3.includes('w:eastAsia="楷体"') && !h3.includes('<w:b/>'), '公文 H3（（一））应为楷体且不加粗');

  const footerXml = await zip.file('word/footer1.xml').async('string');
  assert.ok(footerXml.includes('w:sz w:val="28"') && footerXml.includes('w:eastAsia="宋体"'), '公文页码应为四号 (14pt/sz=28) 宋体');
  assert.ok(documentXml.includes('<w:docGrid w:type="lines" w:linePitch="560"/>'), '公文应写入 28 磅行网格');

  // 首页隐藏页眉页脚 + 水印同时开启时，首页 header_first.xml 应保留水印
  const firstHdr = zip.file('word/header_first.xml');
  assert.ok(firstHdr, '首页不同且带水印时应生成 word/header_first.xml');
  const firstHdrXml = await firstHdr.async('string');
  assert.ok(firstHdrXml.includes('string="内部机密"'), '首页 header_first.xml 必须保留水印');
  assert.ok(documentXml.includes('<w:headerReference w:type="first"'), 'document.xml 应绑定首页 headerReference');
});

// 用例 19：深度审查修复回归（同行货币+公式防吞、列表内块级公式连续编号、软换行同步、括号图片URL、数学变体与列对齐、智能列宽与目录分节总页数）
await runCase('19. 深度修复回归：同行金额防吞公式、有序列表公式不重置序号、软换行、mathbb/mathcal、智能列宽与SECTIONPAGES', async () => {
  // 19.1 同行货币与公式并存：既不吞后续公式定界符，也不把英文价格跨度误编译为公式，同时保留 $2k$ 数学变量
  const mixedCurrencyMd = [
    '预算约$100，满足$x > 0$时成立，偶数记作 $2k$。',
    '订阅费 $20 per month，年付共$200，折扣公式 $ y = 0.8x $。',
  ].join('\n\n');

  const { cleaned: cleanedMix, stats: mixStats } = cleanAiMarkdown(mixedCurrencyMd);
  assert.equal(mixStats.inlineMath, 3, `应精确识别 3 个行内公式 ($x > 0$, $2k$, $y = 0.8x$)，实际 ${mixStats.inlineMath}`);
  const safeMarked = createSafeMarked(Marked);
  const mixPreview = compileSafePreviewMarkdown(cleanedMix, safeMarked);
  assert.equal(mixPreview.mathTokens.length, 3, '预览层同样应精确提取 3 个公式且不误伤货币');

  const mixDocRes = await convertMarkdownToDocx(mixedCurrencyMd);
  const mixZip = await unzipDocx(mixDocRes.buffer);
  const mixOmathCount = (mixZip.documentXml.match(/<m:oMath\b/g) || []).length;
  assert.equal(mixOmathCount, 3, `Word 应精确生成 3 个 <m:oMath>，实际 ${mixOmathCount}`);
  const mixPlain = [...mixZip.documentXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join('');
  assert.ok(mixPlain.includes('预算约$100，满足') && !mixPlain.includes('$x'), '$100 保留且 $x > 0$ 不应残留源码');
  assert.ok(mixPlain.includes('$20 per month，年付共$200'), '英文计价跨度 $20 per month...$200 必须原样保留');

  // 19.2 有序列表包含块级公式（缩进写法 & 顶格隔断写法）：序号均不得重置回 1.
  const indentedListMd = '1. 第一步推导：\n   $$E = mc^2$$\n2. 第二步推导：\n   $$F = ma$$';
  const indListZip = await unzipDocx((await convertMarkdownToDocx(indentedListMd)).buffer);
  const indNumIds = [...indListZip.documentXml.matchAll(/<w:numId\s+w:val="(\d+)"\s*\/>/g)].map((m) => m[1]);
  assert.equal(indNumIds.length, 2, '缩进块级公式自身不应占用列表编号，仅两个列表项拥有 numId');
  assert.equal(indNumIds[0], indNumIds[1], '缩进块级公式不应打断同一有序列表 numId');

  const splitListMd = '1. 第一步推导：\n\n$$\nE = mc^2\n$$\n\n2. 第二步推导：\n\n$$\nF = ma\n$$';
  const splitListZip = await unzipDocx((await convertMarkdownToDocx(splitListMd)).buffer);
  const splitNumberingXml = await splitListZip.zip.file('word/numbering.xml').async('string');
  assert.ok(
    splitNumberingXml.includes('<w:startOverride w:val="2"/>'),
    '顶格块级公式隔断有序列表后，第 2 项列表必须在 numbering.xml 写入 startOverride=2'
  );

  // 19.3 单回车软换行（含第二行紧跟公式）+ 含括号图片 URL + \mathbb / \mathcal / aligned 对齐 + 智能列宽 + 目录 SECTIONPAGES
  const richEdgeMd = [
    '# 边界综合验证',
    '',
    '姓名：张三\n学号：2026001（满足 $n \\ge 1$）',
    '',
    '架构示意：![系统模块图](https://en.wikipedia.org/wiki/Module_(A_B).png)',
    '',
    '$$\\mathbb{E}[X] \\in \\mathbb{R}, \\quad \\mathcal{L}\\{f(t)\\}, \\quad \\mathfrak{g}$$',
    '',
    '$$\\begin{aligned} y &= ax + b \\\\ z &= c \\end{aligned}$$',
    '',
    '| 序号 | 指标 | 详细分析与工程落地说明（长文本列应分配显著更宽的版心比例避免被挤成细条） |',
    '| --- | --- | --- |',
    '| 1 | 吞吐率 | 在 512MB 容器约束下保持毫秒级响应并杜绝阻塞事件循环的异常复杂度放大输入 |',
  ].join('\n');

  const edgeRes = await convertMarkdownToDocx(richEdgeMd, {
    style: {
      preset: 'academic',
      includeToc: true,
      pageNumber: true,
      pageNumberStyle: 'cn-total',
    },
  });
  const edgeZip = await unzipDocx(edgeRes.buffer);

  // 软换行必须在同一段落内生成 <w:br/>，不再粘成一行
  const studentPara =
    edgeZip.documentXml.match(/<w:p\b[^>]*>[\s\S]*?姓名：张三[\s\S]*?<\/w:p>/)?.[0] || '';
  assert.ok(studentPara.includes('<w:br/>') && studentPara.includes('<m:oMath>'), '单回车软换行与同行公式应同时保留 <w:br/> 与 <m:oMath>');

  // 带括号的图片 URL 不应残留 .png)
  const edgePlain = [...edgeZip.documentXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join(' ');
  assert.ok(edgePlain.includes('[图片：系统模块图]') && !edgePlain.includes('.png)'), '含括号图片 URL 不应残留 .png) 尾巴');

  // \mathbb{E}, \mathbb{R}, \mathcal{L}, \mathfrak{g} 映射为标准数学字符且 aligned 生成 right/left 列对齐
  assert.ok(
    edgeZip.documentXml.includes('𝔼') &&
      edgeZip.documentXml.includes('ℝ') &&
      edgeZip.documentXml.includes('ℒ') &&
      edgeZip.documentXml.includes('𝔤'),
    '\\mathbb / \\mathcal / \\mathfrak 应输出高保真数学字符而非退化为普通斜体字母'
  );
  assert.ok(
    edgeZip.documentXml.includes('<m:mcJc m:val="right"/>') &&
      edgeZip.documentXml.includes('<m:mcJc m:val="left"/>'),
    '\\begin{aligned} 应按等号生成 right + left 列对齐'
  );

  // 智能加权列宽：第 3 列（长说明列）宽度应显著大于第 1 列（短序号列）的 2 倍
  const gridCols = [...edgeZip.documentXml.matchAll(/<w:gridCol\s+w:w="(\d+)"\s*\/>/g)].map((m) => Number(m[1]));
  assert.equal(gridCols.length, 3, '应生成 3 列 tblGrid');
  assert.ok(
    gridCols[2] > gridCols[0] * 2,
    `长文本列 (${gridCols[2]}) 应显著宽于短序号列 (${gridCols[0]}) 的 2 倍`
  );

  // 开启自动目录 + 第 1/N 页时，正文节应使用 SECTIONPAGES 避免把目录页算进总页数
  const edgeFooterXml = await edgeZip.zip.file('word/footer1.xml').async('string');
  assert.ok(
    edgeFooterXml.includes('SECTIONPAGES') && !edgeFooterXml.includes('NUMPAGES'),
    '开启自动目录时第 1/N 页应使用 SECTIONPAGES'
  );
});

// 用例 20：反向代理 TRUST_PROXY=true 下 X-Forwarded-Host 同源放行与跨站拦截校验
await runCase('20. 反代同源校验：TRUST_PROXY=true 兼容 X-Forwarded-Host 正常导出并拦截外站 Origin', async () => {
  const { server } = createAppServer({
    port: 0,
    host: '127.0.0.1',
    trustProxy: true,
    trustProxyHops: 1,
    rateLimitMax: 20,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 模拟反代未改写 Host (127.0.0.1) 但透传了 X-Forwarded-Host: word.example.com
    const okResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://word.example.com',
        'X-Forwarded-Host': 'word.example.com',
      },
      body: JSON.stringify({ markdown: '# 反代正常同源请求' }),
    });
    assert.equal(okResp.status, 200, '匹配 X-Forwarded-Host 的合法反代同源请求应返回 200');

    // 外站伪造 Origin 依然必须被 403 拒绝
    const badResp = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://attacker.example.net',
        'X-Forwarded-Host': 'word.example.com',
      },
      body: JSON.stringify({ markdown: '# 跨站非法请求' }),
    });
    assert.equal(badResp.status, 403, '不匹配 Host 与 X-Forwarded-Host 的跨站请求仍应返回 403');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// 可选：带 --emit-samples 运行时生成 3 份实机 Word/WPS 验货样张到 tmp/
if (process.argv.includes('--emit-samples')) {
  const outDir = path.resolve(process.cwd(), 'tmp');
  await fsp.mkdir(outDir, { recursive: true });
  const fixtures = [
    { name: '01_日常_高数公式与表格.docx', md: TEST_SAMPLES.mathTable.content, style: { preset: 'general' } },
    { name: '02_论文_学术三线表与页码.docx', md: TEST_SAMPLES.academicPaper.content, style: { preset: 'academic' } },
    {
      name: '03_公文_国标三号固定28磅.docx',
      md: '# 关于 AI 转 Word 工具阶段性进展的汇报\n\n## 一、核心功能完成情况\n\n目前已完成多平台 AI 回复直粘转标准 Word 能力，支持行内公式 \\(E = mc^2\\) 与表格内嵌公式。\n\n## 二、性能与安全核验\n\n| 核验项 | 当前状态 | 备注 |\n| --- | --- | --- |\n| 原生公式编辑 | 已通过 | 支持分式 \\(\\frac{a+b}{c}\\) |\n| 并发与体量防护 | 已通过 | 单次 1MB / 并发 4 |\n\n\\[\\int_0^1 x^2\\,dx = \\frac{1}{3}\\]',
      style: { preset: 'official' },
    },
  ];
  for (const item of fixtures) {
    const res = await convertMarkdownToDocx(item.md, { style: item.style });
    await fsp.writeFile(path.join(outDir, item.name), res.buffer);
  }
  console.log(`  [INFO] 已生成 3 份真机 Word/WPS 验货样张至：${outDir}`);
}

console.log(`\n=== 验收完成：${passed}/20 项全部通过 ===\n`);
