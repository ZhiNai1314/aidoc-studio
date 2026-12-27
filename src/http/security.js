/**
 * HTTP 安全与传输基础设施（滑动窗口限流、真实 IP 提取、同源校验、JSON 请求体安全读取与响应输出）
 */

function formatLimitBytes(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * 内存级滑动窗口 IP 限流器（带冷却期清理与硬容量上限 FIFO 淘汰，杜绝 O(N²) 退化与内存泄漏）
 */
export function createRateLimiter(windowMs, maxRequests, maxTrackedIps = 5000) {
  const hits = new Map();
  let lastSweepAt = 0;

  function check(ip) {
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (hits.get(ip) || []).filter((t) => t > cutoff);

    if (timestamps.length >= maxRequests) {
      hits.set(ip, timestamps);
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    timestamps.push(now);
    hits.delete(ip);
    hits.set(ip, timestamps);

    if (hits.size > maxTrackedIps) {
      if (now - lastSweepAt >= windowMs) {
        lastSweepAt = now;
        for (const [key, list] of hits.entries()) {
          const fresh = list.filter((t) => t > cutoff);
          if (fresh.length === 0) hits.delete(key);
          else hits.set(key, fresh);
        }
      }
      while (hits.size > maxTrackedIps) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey === undefined) break;
        hits.delete(oldestKey);
      }
    }

    return { allowed: true, remaining: maxRequests - timestamps.length, retryAfterSec: 0 };
  }

  return { check };
}

/**
 * 安全提取客户端真实 IP：
 * 开启 TRUST_PROXY 时，从 X-Forwarded-For 右侧按可信代理层数（trustProxyHops）回溯取值
 */
export function getClientIp(req, trustProxy, trustProxyHops = 1) {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      const parts = forwarded
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        const idx = Math.max(0, parts.length - trustProxyHops);
        return parts[idx];
      }
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

/**
 * 分类 User-Agent（仅输出匿名类别用于运营观测，不记录原始 UA 或隐私）
 */
export function classifyUaGroup(uaRaw) {
  const ua = String(uaRaw || '');
  if (/MicroMessenger/i.test(ua)) return 'wechat';
  if (/xhsmini|XHS|QQ\/|Weibo|AliApp|IdleFish/i.test(ua)) return 'inapp';
  if (/Mobile|Android|iPhone|iPad/i.test(ua)) return 'mobile';
  return 'desktop';
}

/**
 * 同源 Origin 校验（兼容反向代理透传的 X-Forwarded-Host 与无 Origin 的本地 CLI 直连）
 */
export function isAllowedOrigin(req, trustProxy = false) {
  const origin = req.headers.origin;
  if (!origin) return true;
  let originHost;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const directHost = typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
  if (directHost && originHost === directHost) {
    return true;
  }
  if (trustProxy) {
    const xfHostRaw = req.headers['x-forwarded-host'];
    if (typeof xfHostRaw === 'string' && xfHostRaw.trim()) {
      const firstXfHost = xfHostRaw.split(',')[0].trim().toLowerCase();
      if (firstXfHost && originHost === firstXfHost) {
        return true;
      }
    }
  }
  return false;
}

/**
 * 安全读取 JSON 请求体（独立读体超时防 Slowloris，超限立即拒绝，校验必须为普通 JSON 对象）
 */
export function readJsonBody(req, maxBytes, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const timer = setTimeout(() => {
      req.pause();
      fail(408, '请求数据发送超时，请检查网络后重试');
    }, timeoutMs);

    const fail = (statusCode, message) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const err = new Error(message);
      err.statusCode = statusCode;
      reject(err);
    };

    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > maxBytes) {
      req.pause();
      fail(413, `单次提交内容超过上限（最大允许 ${formatLimitBytes(maxBytes)}）`);
      return;
    }

    req.on('data', (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        req.pause();
        fail(413, `单次提交内容超过上限（最大允许 ${formatLimitBytes(maxBytes)}）`);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = raw ? JSON.parse(raw) : {};
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          const err = new Error('请求体必须为 JSON 对象');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('请求体不是合法的 JSON 格式');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('aborted', () => {
      fail(400, '客户端提前中断连接');
    });

    req.on('error', (err) => {
      fail(400, err.message || '读取请求失败');
    });
  });
}

export function sendJson(res, statusCode, payload, extraHeaders = {}, onFinish = null) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  if (typeof onFinish === 'function') {
    res.end(body, onFinish);
  } else {
    res.end(body);
  }
}
