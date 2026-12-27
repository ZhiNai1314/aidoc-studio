/**
 * 轻量化零框架 HTTP 服务入口（装配 src/http/* 与转换引擎，管理进程启停生命周期）
 */

import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertMarkdownToDocx } from './converter/index.js';
import { getDefaultConfig, loadDotEnv } from './http/config.js';
import { createRateLimiter } from './http/security.js';
import { createStaticFileServer } from './http/static.js';
import { createRequestHandler } from './http/routes.js';

const __filename = fileURLToPath(import.meta.url);

loadDotEnv();

/**
 * 创建可复用的 HTTP Server 实例（便于本地启动与自动化测试）
 */
export function createAppServer(customConfig = {}) {
  const config = { ...getDefaultConfig(convertMarkdownToDocx), ...customConfig };
  const limiter = createRateLimiter(config.rateLimitWindowMs, config.rateLimitMax);
  const serveStaticFile = createStaticFileServer();
  const handleRequest = createRequestHandler(config, { limiter, serveStaticFile });

  const server = http.createServer(handleRequest);

  // 配置防慢连接超时（keepAliveTimeout 高于 Cloud Run 默认 60s 空闲超时，避免 502 Reset）
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 65_000;

  return { server, config };
}

// 直接运行时启动服务（支持 SIGTERM/SIGINT 优雅停机）
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const { server, config } = createAppServer();
  server.listen(config.port, config.host, () => {
    const displayHost = config.host === '0.0.0.0' ? 'localhost' : config.host;
    console.log(`\n  AI 内容转 Word / PDF / Markdown 工作台已启动：http://${displayHost}:${config.port}`);
    console.log(`  健康检查：http://${displayHost}:${config.port}/api/health\n`);
  });

  const shutdown = (signal) => {
    console.log(`[server] 收到 ${signal}，正在等待进行中的转换完成并优雅退出...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 15_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
