/**
 * HTTP 服务环境配置、目录路径与安全响应头定义
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..', '..');

export const PATHS = {
  publicDir: path.join(ROOT_DIR, 'public'),
  sharedDir: path.join(ROOT_DIR, 'shared'),
  katexDir: path.join(ROOT_DIR, 'node_modules', 'katex', 'dist'),
  markedDir: path.join(ROOT_DIR, 'node_modules', 'marked'),
  lucideDir: path.join(ROOT_DIR, 'node_modules', 'lucide', 'dist', 'umd'),
};

export const HTML_SECURITY_HEADERS = {
  // KaTeX 与实时字体预览依赖内联样式与本地字体，脚本严格锁死同源且禁内嵌/禁外域
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
};

function readPackageVersion() {
  try {
    const pkgRaw = fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw);
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : '1.1.0';
  } catch {
    return '1.1.0';
  }
}

export const APP_VERSION = readPackageVersion();

/**
 * 轻量读取根目录 .env（不覆盖外部已注入的环境变量）
 */
export function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function normalizeSiteUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return `${u.protocol}//${u.host}${u.pathname === '/' ? '' : u.pathname}`;
  } catch {
    return '';
  }
}

export function getDefaultConfig(defaultConvertFn) {
  const hops = Number(process.env.TRUST_PROXY_HOPS || 1);
  const maxConc = Number(process.env.MAX_CONCURRENT_CONVERSIONS || 4);
  return {
    port: Number(process.env.PORT || 3000),
    host: process.env.HOST || '0.0.0.0',
    siteUrl: normalizeSiteUrl(process.env.SITE_URL || ''),
    maxBodyBytes: Number(process.env.MAX_BODY_BYTES || 1024 * 1024),
    maxConcurrentConversions: Number.isFinite(maxConc) && maxConc >= 1 ? Math.floor(maxConc) : 4,
    rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
    rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 30),
    trustProxy: String(process.env.TRUST_PROXY || 'false').toLowerCase() === 'true',
    trustProxyHops: Number.isFinite(hops) && hops >= 1 ? Math.floor(hops) : 1,
    convertFn: defaultConvertFn,
  };
}
