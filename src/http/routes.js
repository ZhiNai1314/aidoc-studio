/**
 * HTTP 请求路由分发模块（API 接口 + 静态资源与本地化预览库）
 */

import { sanitizeFilename } from '../../shared/filename.js';
import { DocumentLimitError } from '../converter/limits.js';
import { APP_VERSION, HTML_SECURITY_HEADERS, PATHS } from './config.js';
import {
  classifyUaGroup,
  getClientIp,
  isAllowedOrigin,
  readJsonBody,
  sendJson,
} from './security.js';

const SHARED_JS_EXTS = new Set(['.js', '.mjs']);

function resolvePublicOrigin(req, config) {
  if (config.siteUrl) return config.siteUrl;
  let host = '';
  if (config.trustProxy) {
    const xfHost = req.headers['x-forwarded-host'];
    if (typeof xfHost === 'string' && xfHost.trim()) {
      host = xfHost.split(',')[0].trim();
    }
  }
  if (!host && typeof req.headers.host === 'string') {
    host = req.headers.host.trim();
  }
  // 严格校验 Host 仅含合法域名/端口字符，杜绝 Host Header 注入
  if (!/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(host)) {
    return '';
  }
  let proto = 'http';
  if (config.trustProxy) {
    const xfProto = req.headers['x-forwarded-proto'];
    if (typeof xfProto === 'string' && /^https$/i.test(xfProto.split(',')[0].trim())) {
      proto = 'https';
    }
  }
  return `${proto}://${host}`;
}

function sendTextResponse(res, statusCode, contentType, bodyText, isHead = false, cacheControl = 'public, max-age=3600') {
  const buf = Buffer.from(bodyText, 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': contentType,
    'Content-Length': buf.length,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });
  if (isHead) res.end();
  else res.end(buf);
}

export function createRequestHandler(config, { limiter, serveStaticFile }) {
  let activeConversions = 0;

  return async function handleRequest(req, res) {
    try {
      let urlObj;
      try {
        urlObj = new URL(req.url || '/', 'http://localhost');
      } catch {
        sendJson(res, 400, { error: '非法请求地址' });
        return;
      }
      const pathname = urlObj.pathname;
      const method = (req.method || 'GET').toUpperCase();

      // 1. 健康检查接口（供 Docker / Cloud Run 探针使用）
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          status: 'ok',
          version: APP_VERSION,
          uptimeSec: Math.round(process.uptime()),
        });
        return;
      }

      // 2. 核心转换接口：POST /api/convert
      if (method === 'POST' && pathname === '/api/convert') {
        if (!isAllowedOrigin(req, config.trustProxy)) {
          sendJson(res, 403, { error: '禁止跨站调用转换接口' });
          return;
        }

        const clientIp = getClientIp(req, config.trustProxy, config.trustProxyHops);
        const rate = limiter.check(clientIp);
        if (!rate.allowed) {
          sendJson(
            res,
            429,
            { error: `请求过于频繁，请在 ${rate.retryAfterSec} 秒后再试` },
            { 'Retry-After': String(rate.retryAfterSec) }
          );
          return;
        }

        let body;
        try {
          body = await readJsonBody(req, config.maxBodyBytes, 8000);
        } catch (err) {
          const status = err.statusCode || 400;
          if (status === 413 || status === 408) {
            sendJson(res, status, { error: err.message || '请求超出限制' }, { Connection: 'close' }, () => {
              req.destroy();
            });
          } else {
            sendJson(res, status, { error: err.message || '请求无效' });
          }
          return;
        }

        const rawMarkdown = typeof body.markdown === 'string' ? body.markdown : '';
        if (!rawMarkdown.trim()) {
          sendJson(res, 400, { error: '请先粘贴或输入需要转换的内容' });
          return;
        }

        if (activeConversions >= config.maxConcurrentConversions) {
          sendJson(
            res,
            503,
            { error: '当前转换人数较多，请稍后重试' },
            { 'Retry-After': '2' }
          );
          return;
        }

        activeConversions += 1;
        try {
          let result;
          try {
            result = await config.convertFn(rawMarkdown, {
              clean: body.clean || {},
              style: body.style || {},
            });
          } catch (err) {
            if (err instanceof DocumentLimitError) {
              sendJson(res, 413, { error: err.message || '文档超出单次处理上限' });
              return;
            }
            if (err && err.statusCode) {
              sendJson(res, err.statusCode, { error: err.message || '文档超出单次处理上限' });
              return;
            }
            throw err;
          }

          const baseName = sanitizeFilename(body.filename, {
            fallback: 'AI整理文档',
            stripExts: /\.docx$/i,
          });
          const encodedName = encodeURIComponent(`${baseName}.docx`);

          // 零 PII 匿名结构化日志（绝不打印正文、文件名或原始 IP）
          console.log(
            JSON.stringify({
              event: 'convert',
              status: 200,
              ms: result.durationMs,
              fallback: result.usedFallback,
              preset: result.style?.id || 'general',
              colorTheme: result.style?.colorTheme || 'classic-black',
              chars: result.stats?.chars || 0,
              math: (result.stats?.inlineMath || 0) + (result.stats?.blockMath || 0),
              tables: result.stats?.tables || 0,
              uaGroup: classifyUaGroup(req.headers['user-agent']),
            })
          );

          res.writeHead(200, {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'Content-Length': result.buffer.length,
            'Content-Disposition': `attachment; filename="document.docx"; filename*=UTF-8''${encodedName}`,
            'Cache-Control': 'no-store',
            'X-Convert-Duration-Ms': String(result.durationMs),
            'X-Convert-Fallback': result.usedFallback ? '1' : '0',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(result.buffer);
          return;
        } finally {
          activeConversions = Math.max(0, activeConversions - 1);
        }
      }

      // 3. SEO / GEO 发现端点（robots.txt / sitemap.xml）与静态资源路由（GET / HEAD）
      if (method === 'GET' || method === 'HEAD') {
        const isHead = method === 'HEAD';
        if (pathname === '/robots.txt') {
          const origin = resolvePublicOrigin(req, config);
          const lines = [
            '# Allow traditional search engines and AI/GEO search crawlers',
            'User-agent: *',
            'Allow: /',
            'Disallow: /api/',
            '',
            'User-agent: GPTBot',
            'Allow: /',
            'Disallow: /api/',
            '',
            'User-agent: OAI-SearchBot',
            'Allow: /',
            'Disallow: /api/',
            '',
            'User-agent: ChatGPT-User',
            'Allow: /',
            'Disallow: /api/',
            '',
            'User-agent: PerplexityBot',
            'Allow: /',
            'Disallow: /api/',
            '',
            'User-agent: ClaudeBot',
            'Allow: /',
            'Disallow: /api/',
            '',
            'User-agent: Google-Extended',
            'Allow: /',
            'Disallow: /api/',
            '',
            'User-agent: Bytespider',
            'Allow: /',
            'Disallow: /api/',
          ];
          if (origin) {
            lines.push('', `Sitemap: ${origin}/sitemap.xml`, `# LLM-friendly summary: ${origin}/llms.txt`);
          }
          sendTextResponse(res, 200, 'text/plain; charset=utf-8', `${lines.join('\n')}\n`, isHead);
          return;
        }
        if (pathname === '/sitemap.xml') {
          const origin = resolvePublicOrigin(req, config) || 'http://localhost:3000';
          const safeOrigin = origin.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const xml = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
            '  <url>',
            `    <loc>${safeOrigin}/</loc>`,
            '    <changefreq>weekly</changefreq>',
            '    <priority>1.0</priority>',
            '  </url>',
            '  <url>',
            `    <loc>${safeOrigin}/llms.txt</loc>`,
            '    <changefreq>monthly</changefreq>',
            '    <priority>0.6</priority>',
            '  </url>',
            '</urlset>',
          ].join('\n');
          sendTextResponse(res, 200, 'application/xml; charset=utf-8', `${xml}\n`, isHead);
          return;
        }
        if (pathname === '/' || pathname === '/index.html') {
          await serveStaticFile(
            req,
            res,
            PATHS.publicDir,
            'index.html',
            'no-cache',
            isHead,
            HTML_SECURITY_HEADERS
          );
          return;
        }
        if (pathname.startsWith('/shared/')) {
          await serveStaticFile(
            req,
            res,
            PATHS.sharedDir,
            pathname.slice('/shared/'.length),
            'no-cache',
            isHead,
            {},
            SHARED_JS_EXTS
          );
          return;
        }
        if (pathname.startsWith('/vendor/katex/')) {
          await serveStaticFile(
            req,
            res,
            PATHS.katexDir,
            pathname.slice('/vendor/katex/'.length),
            'public, max-age=86400',
            isHead
          );
          return;
        }
        if (pathname === '/vendor/marked/marked.min.js') {
          await serveStaticFile(
            req,
            res,
            PATHS.markedDir,
            'marked.min.js',
            'public, max-age=86400',
            isHead
          );
          return;
        }
        if (pathname === '/vendor/lucide/lucide.min.js') {
          await serveStaticFile(
            req,
            res,
            PATHS.lucideDir,
            'lucide.min.js',
            'public, max-age=86400',
            isHead
          );
          return;
        }
        const staticCache = pathname.startsWith('/assets/') ? 'public, max-age=86400' : 'no-cache';
        await serveStaticFile(req, res, PATHS.publicDir, pathname, staticCache, isHead);
        return;
      }

      sendJson(res, 405, { error: '不支持的请求方法' });
    } catch (err) {
      console.error('[server] 未捕获异常:', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: '文档转换服务发生内部错误，请稍后重试' });
      }
    }
  };
}
