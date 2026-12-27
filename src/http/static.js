/**
 * 安全静态资源托管模块（路径穿越防护 + ETag 304 协商缓存 + Gzip 内存缓存 + HEAD 兼容）
 */

import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { sendJson } from './security.js';

const gzipAsync = promisify(zlib.gzip);
const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg', '.txt', '.xml']);
const MAX_GZIP_CACHE_ENTRIES = 96;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

export function createStaticFileServer() {
  const staticGzipCache = new Map();

  return async function serveStaticFile(
    req,
    res,
    baseDir,
    relPath,
    cacheControl = 'public, max-age=300',
    isHead = false,
    extraHeaders = {},
    allowedExts = null
  ) {
    let decoded;
    try {
      decoded = decodeURIComponent(relPath.replace(/^\/+/, ''));
    } catch {
      sendJson(res, 400, { error: '非法请求路径编码' });
      return;
    }
    const resolved = path.resolve(baseDir, decoded);
    const safeBase = path.resolve(baseDir);

    if (resolved !== safeBase && !resolved.startsWith(safeBase + path.sep)) {
      sendJson(res, 403, { error: '禁止访问该路径' });
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    if (allowedExts && !allowedExts.has(ext)) {
      sendJson(res, 404, { error: '资源未找到' });
      return;
    }

    try {
      const stat = await fsp.stat(resolved);
      if (!stat.isFile()) {
        sendJson(res, 404, { error: '文件不存在' });
        return;
      }
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;

      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, {
          ETag: etag,
          'Cache-Control': cacheControl,
          'X-Content-Type-Options': 'nosniff',
          ...extraHeaders,
        });
        res.end();
        return;
      }

      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      const useGzip =
        COMPRESSIBLE_EXTS.has(ext) && stat.size >= 1024 && /\bgzip\b/i.test(acceptEncoding);

      let payload;
      if (useGzip) {
        const cacheKey = `${resolved}::${etag}`;
        payload = staticGzipCache.get(cacheKey);
        if (!payload) {
          const raw = await fsp.readFile(resolved);
          payload = await gzipAsync(raw, { level: 6 });
          if (staticGzipCache.size >= MAX_GZIP_CACHE_ENTRIES) {
            const oldest = staticGzipCache.keys().next().value;
            if (oldest !== undefined) staticGzipCache.delete(oldest);
          }
          staticGzipCache.set(cacheKey, payload);
        }
      } else if (!isHead) {
        payload = await fsp.readFile(resolved);
      }

      const headers = {
        'Content-Type': contentType,
        'Content-Length': useGzip ? payload.length : stat.size,
        ETag: etag,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
        ...extraHeaders,
      };
      if (useGzip) {
        headers['Content-Encoding'] = 'gzip';
        headers.Vary = 'Accept-Encoding';
      }

      res.writeHead(200, headers);
      if (isHead) {
        res.end();
        return;
      }
      res.end(payload);
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        sendJson(res, 404, { error: '资源未找到' });
        return;
      }
      sendJson(res, 500, { error: '读取静态资源失败' });
    }
  };
}
