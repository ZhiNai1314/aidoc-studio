/**
 * 前后端共用文件名净化工具（防止非法路径字符与 HTTP Header 注入）
 */

export function sanitizeFilename(rawName, { fallback = '', stripExts = /\.(docx|md|markdown)$/i } = {}) {
  const cleaned = String(rawName || '')
    .replace(/[\r\n<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(stripExts, '')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}
