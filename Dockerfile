# 轻量 Alpine 运行时，适配 Google Cloud Run 与 256m 内存容器约束
FROM node:24-alpine

WORKDIR /app

# 仅按锁文件精确安装生产依赖，防止间接依赖漂移
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# 复制业务代码与静态资源
COPY shared ./shared
COPY src ./src
COPY public ./public

# 设置时区、低内存堆上限与默认监听端口（兼顾 256Mi–512Mi 容器防 OOM）
ENV TZ=Asia/Shanghai \
    NODE_ENV=production \
    NODE_OPTIONS="--max-old-space-size=192" \
    PORT=3000 \
    HOST=0.0.0.0

# 使用非 root 用户运行提升安全性
USER node

EXPOSE 3000

CMD ["node", "src/server.js"]
