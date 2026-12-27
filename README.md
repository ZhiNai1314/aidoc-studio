<div align="center">
  <img src="./public/assets/app-icon.png" alt="PastePress" width="84" height="84" />
  <h1>PastePress · 一粘成稿</h1>
  <p><strong>AI 内容排版与多格式导出工作台（Word / PDF / Markdown / 纯文本）</strong></p>
  <p>
    <a href="https://github.com/ZhiNai1314/aidoc-studio/actions/workflows/ci.yml"><img src="https://github.com/ZhiNai1314/aidoc-studio/actions/workflows/ci.yml/badge.svg" alt="Verify" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
    <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.0.0-339933.svg" alt="Node.js >= 22" /></a>
    <a href="./docker-compose.yml"><img src="https://img.shields.io/badge/Docker-Self--Hosted-2496ed.svg" alt="Docker Self-Hosted" /></a>
    <a href="#目录结构"><img src="https://img.shields.io/badge/Build-Zero%20Build%20ESM-0ea5e9.svg" alt="Zero Build ESM" /></a>
  </p>
  <p>
    简体中文 · <a href="#english-overview">English Overview</a> · <a href="#界面预览与-word-真机导出实拍">真机实拍</a> · <a href="#快速开始">快速开始</a> · <a href="#docker-与反向代理部署">Docker 部署</a>
  </p>
</div>

> **如果说 `MarkItDown` 负责把文档喂给 AI，那么 `PastePress` 负责把 AI 吐出的草稿变成能直接交差、投稿、发通知的正式文档。**  
> 原生可双击编辑公式（OMML） · 学术论文三线表 · GB/T 9704 国标公文 · 零安装零登录不落盘

将 **DeepSeek、ChatGPT、Claude、豆包、Kimi、腾讯元宝、通义千问、智谱清言、文心一言、Gemini、Grok、Perplexity** 等大模型生成的内容直接粘入（支持点平台「复制」按钮，也支持鼠标直接划选网页富文本），在浏览器双画布中实时预览排版，毫秒级导出为可直接交付的 **Word（`.docx`）、PDF、纯净 Markdown（`.md`）或无符号纯文本**。

### 适用人群与典型场景
- **高校学生与科研人员**：把 DeepSeek / ChatGPT / Claude 生成的公式推导、实验对比数据一键转为**宋体小四 + 原生可双击编辑公式 + 标准论文三线表 + 自动目录与页码**；
- **政企与职场办公**：快速把 AI 起草的通知、汇报材料按 **GB/T 9704 国标公文规范**（方正小标宋总标题、黑体/楷体多级标题、仿宋_GB2312 三号正文、固定值 28 磅行距）直出 Word 或 PDF；
- **隐私敏感与内网团队**：零数据库、零账号、零外部 CDN、文档纯内存转换不落盘，单容器 `256MB ~ 512MB` 内存即可离线私有部署。

### 与常见方案的能力对比

| 对比维度 | 直接复制粘贴到 Word | 常见 Markdown 转 Word 工具 | 截图 / 浏览器打印转存 | **PastePress · 一粘成稿（本项目）** |
| :--- | :---: | :---: | :---: | :---: |
| **多格式导出** | 仅粘贴文本 | 多为单一 `.docx` | 仅图片 / PDF | **Word（`.docx`）+ PDF + 纯净 `.md` + 无符号纯文本** |
| **Word 原生可双击编辑公式（OMML）** | 不支持（变 `$` / `\(` 乱码） | 仅支持简单公式，矩阵/多行常错乱 | 不支持（死图片） | **完整支持（含矩阵/积分/分段/表格内公式）** |
| **网页划选富文本防双份乱码** | 易粘出“渲染字+源码”双份乱码 | 不支持 | 不适用 | **支持（DOM 提取原始 LaTeX 与跨行列）** |
| **AI 思考块与联网角标净化** | 需手工逐条删 | 需手工删 | 需手工删 | **一键自动净化（保留论文 `[1][2]` 引用）** |
| **论文三线表 & GB/T 9704 公文预设** | 需手动调几十项样式 | 仅通用网格样式 | 无原生样式 | **开箱即用 + 34 款 Word 字体实时微调** |
| **隐私安全与离线自托管** | 本地 | 多数依赖云端或外部 CDN | 本地 | **MIT 开源 · 零库零外链 · Docker 一键私有部署** |

---

## 界面预览与 Word 真机导出实拍

### 1. 双画布实时预览工作台（高数公式 + 表格公式）
![双画布实时预览工作台](./docs/screenshots/studio-workspace.png)

### 2. 学术论文三线表与右侧排版设置检查器
![学术论文三线表与排版检查器](./docs/screenshots/studio-academic-inspector.png)

### 3. Microsoft Word 真机导出实拍（原生可编辑公式 + 单元格内嵌公式 + 学术三线表）
| 日常高数公式与表格单元格内嵌公式 | 学术论文三线表与页码 |
| :---: | :---: |
| ![Word 真机高数公式与表格](./docs/screenshots/word-math-table.png) | ![Word 真机学术论文三线表](./docs/screenshots/word-academic-paper.png) |

---

## 核心特性

- **Word 原生可编辑数学公式（OMML）**
  - 自研 `LaTeX → KaTeX MathML → Word <m:oMath>` 编译引擎（`src/omml-math.js`），不转死图片、零源码乱码残留；
  - 完整支持行内公式、定积分/多重积分/求和/乘积（`<m:nary>`）、矩阵与分段函数可伸缩大括号（`<m:d>`）、多行对齐推导（`aligned` 按等号对齐 / `cases` 左对齐）、上下重音与极限（`\hat` / `\bar` / `\vec` / `\overline` / `\underbrace` / `\lim`）、数学字体变体（`\mathbb` 空心粗体 / `\mathcal` 花体 / `\mathfrak` 哥特体）以及**表格单元格内嵌公式**；
  - 精准区分美元金额（如 `$100`、`$20 per month`）与行内数学公式，同行混排互不误伤。
- **开箱即用的三大中文场景预设与深度排版检查器**
  - **日常办公**：微软雅黑 + Calibri，五号字，1.35 倍行距，清爽网格表；
  - **学术论文**：宋体 + Times New Roman，小四正文（1.5 倍行距），标题黑体，**自动学术三线表**（顶底线 `1.5pt`、表头下线 `0.75pt`、去竖线与灰底纹）、首行空两格、页脚自动页码；
  - **标准公文**：严格遵循 **GB/T 9704** 公文排版规范——页边距（上 `3.7cm` / 下 `3.5cm` / 左 `2.8cm` / 右 `2.6cm`）、二号方正小标宋总标题居中不加粗、三号黑体/楷体多级标题、三号仿宋_GB2312 正文、固定值 28 磅行距（含高公式与大标题自动降级 `atLeast` 防切顶）与四号宋体页码；
  - **细节全可控**：34 款 Word 标准中英文字体（支持拼音检索与自定义输入）、初号至八号全档字号、12 套配色方案、6 套代码块主题、多级章节自动编号（`1.1` / `一、`）、Word 原生自动更新目录（`TOC`）、VML 斜向文字水印、按内容长度智能加权的表格列宽、个人模板本机保存。
- **AI 杂项智能净化 & 网页划选富文本还原**
  - 一键剔除 `<think>` / `已深度思考` 折叠块、`【1†source】` / `[citation:1]` / `citeturn0search1` 等联网搜索角标（自动保留论文正常 `[1][2]` 参考文献引用）及末尾 AI 免责声明，支持查看净化明细或按项单独开关；
  - 直接用鼠标拖选 AI 网页复制粘贴时，前端 `public/html-to-md.js` 自动从 KaTeX/MathJax DOM 节点提取原始 LaTeX 与跨行跨列表格，彻底告别“渲染字符 + 源码双份乱码”。
- **隐私安全与极致轻量**
  - **零数据库、零账号、文档不落盘**：服务端纯内存流实时编译返回 `.docx`，日志零正文、零文件名、零原始 IP；本地草稿与排版偏好仅保存在用户自己的浏览器 `localStorage`（支持一键彻底清除痕迹）；
  - **零构建框架、零外部 CDN**：基于 Node.js 原生 `node:http` 与原生 ES Module，前端依赖从本地 `node_modules` 直接托管并支持内存 Gzip 与 ETag 缓存，内网/离线环境同样秒开；
  - **多重安全加固**：禁用服务端图片抓取彻底封堵 LFI / SSRF；预览层禁用原始 HTML + 随机 Nonce 文本节点挂载公式 + 严格 CSP 杜绝 XSS；内置单实例并发槽位保护、复杂度熔断与防伪造 `X-Forwarded-For` 滑动窗口限流。

---

## 快速开始

### 环境要求
- **Node.js `>= 22.0.0`**（推荐 Node.js 22 LTS 或 24 LTS）

### 本地运行

```bash
# 1. 安装依赖
npm install

# 2. 运行 19+ 项全自动端到端验收测试（可选）
npm run verify

# 3. 启动工作台（默认监听 http://localhost:3000）
npm start
```

如需生成 3 份用于桌面版 Microsoft Word / WPS 真机核验的样张文件（输出至 `tmp/` 目录）：

```bash
node scripts/verify.js --emit-samples
```

---

## Docker 与反向代理部署

### 1. Docker Compose 一键部署

项目内置 `node:24-alpine` 轻量镜像配置，在 `256MB ~ 512MB` 内存的小型云服务器上即可稳定运行：

```bash
docker compose up -d --build
```

检查健康状态：

```bash
curl http://127.0.0.1:3000/api/health
```

### 2. 前置 Nginx / Caddy 反向代理（推荐线上配置）

前置反向代理时：
1. 将 `docker-compose.yml` 中的端口映射改为仅绑定本机回环：`"127.0.0.1:3000:3000"`；
2. 将环境变量设为 `TRUST_PROXY=true`（按实际可信反代层数设置 `TRUST_PROXY_HOPS=1`）；
3. **务必透传 `Host` 与 `X-Forwarded-For` 请求头**（用于同源防跨站校验与真实客户端 IP 限流）。

**Nginx 配置示例：**

```nginx
server {
    listen 80;
    server_name word.example.com;

    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

**Caddy 配置示例：**

```caddyfile
word.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

---

## 环境变量说明

可在项目根目录新建 `.env`（参考 `.env.example`），所有配置项均提供开箱即用的默认值：

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP 服务监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `MAX_BODY_BYTES` | `1048576` | 单次转换 JSON 请求体最大字节数（默认 `1MB`，与前端 `950KB` 校验对齐） |
| `MAX_CONCURRENT_CONVERSIONS` | `4` | 单实例最大并发转换槽位数，超额快速返回 `503 + Retry-After` 保护小内存容器 |
| `RATE_LIMIT_WINDOW_MS` | `60000` | 单 IP 滑动窗口限流周期（毫秒，默认 60 秒） |
| `RATE_LIMIT_MAX` | `30` | 周期内单 IP 允许的最大转换次数，超限返回 `429` |
| `TRUST_PROXY` | `false` | 是否处于可信反向代理（Nginx / Caddy / Cloudflare / Cloud Run）之后 |
| `TRUST_PROXY_HOPS` | `1` | 可信反向代理层数，用于从 `X-Forwarded-For` 右侧安全回溯真实客户端 IP |
| `SITE_URL` | *(空)* | 可选：线上公开域名（如 `https://word.example.com`），用于生成准确的 `sitemap.xml` 与 `robots.txt` 链接 |

---

## 目录结构

项目采用 **4 层单向依赖**架构（`L1 共享内核 ← L2 专项引擎 ← L3 转换编排 ← L4 传输与表现层`），原顶层入口均保留为兼容转发层：

```text
.
├── shared/                     # L1 前后端同构领域内核（零 I/O、零 DOM、单一事实源）
│   ├── markdown/               # 围栏代码块隔离、CJK 加粗边界、数学/货币扫描、标题编号
│   ├── style/                  # 配色/纸张/边距字典、字体配对库、单位换算、统一归一化
│   ├── cleaner.js              # 多 AI 平台文本清洗流水线
│   ├── presets.js              # 排版预设兼容聚合入口
│   ├── preview-safe.js         # 防 XSS 安全 Markdown 编译与随机 Nonce 公式提取
│   └── filename.js             # 跨端文件名净化
├── src/                        # 服务端核心引擎与传输层
│   ├── omml-math.js            # L2 自研高保真 LaTeX -> MathML -> Word 原生 OMML 编译器
│   ├── docx/                   # L2 OpenXML 后处理（xml-utils / zip-rels / styles / table / document / header-footer / numbering）
│   ├── docx-postprocess.js     # L2 后处理兼容入口
│   ├── converter/              # L3 转换编排（limits 复杂度守卫 / prepare 预处理 / index 降级调度）
│   ├── converter.js            # L3 转换兼容入口
│   ├── http/                   # L4 零框架 HTTP 传输（config / security / static / routes）
│   └── server.js               # L4 服务启动与优雅停机入口
├── public/                     # L4 纯原生 ESM 前端工作台（零打包构建）
│   ├── index.html              # 双画布界面 + Apple Pages 风格三页签排版检查器
│   ├── styles.css              # 响应式桌面/移动端样式与打印媒体查询
│   ├── app.js                  # 装配入口与初始化恢复
│   ├── js/                     # 模块化前端层（dom / state / options / storage / preview / exporter / file-loader / ui/* / events/*）
│   ├── html-to-md.js           # 网页划选富文本粘贴智能还原（KaTeX/MathJax/跨行列 HTML 表格）
│   ├── word-options.js         # 字体/字号/行距兼容转发层
│   ├── samples.js              # 3 套内置示范文稿
│   └── assets/                 # 本地站点图标与空状态插画
├── docs/screenshots/           # README 工作台与 Word 真机导出实拍截图
├── scripts/
│   └── verify.js               # 20 项端到端自动化验收测试套件
├── .github/workflows/ci.yml    # GitHub Actions 自动化验证流水线
├── .env.example                # 环境变量模板
├── Dockerfile / .dockerignore  # 轻量 Alpine 生产容器构建配置
└── docker-compose.yml          # 容器编排与健康检查配置
```

---

## 常见问题（FAQ）

1. **DeepSeek / ChatGPT / 豆包复制到 Word 公式变乱码（带 `\[...\]` 或 `$` 符号）怎么解决？**  
   直接将 AI 回复粘贴到本工作台左侧即可。引擎会自动规整各平台异构 LaTeX 定界符并编译为 Word 原生 `<m:oMath>` 公式，同时智能区分 `$100` 等美元金额，避免误伤价格文本。
2. **导出后的 Word 打开为什么点不了公式编辑？**  
   从浏览器下载的 `.docx` 在 Windows Word 中首次打开可能会显示顶部黄色提示条「受保护的视图」，点击**「启用编辑」**后即可双击任意正文或表格内的公式调用原生公式编辑器修改。
3. **开启「插入自动更新目录」后怎么显示目录页码？**  
   Word 文档本身不内置排版分页引擎，导出后在 Microsoft Word 或 WPS 中打开文档，右键点击目录区域选择**「更新域」**即可一键生成带准确页码的可跳转目录。
4. **为什么网页里的图片导出后显示为 `[图片：...]` 文字占位？**  
   为彻底杜绝服务端代抓外链引发的内网探测（SSRF）及防盗链超时失败，工具默认将图片转换为清晰的文字占位标记，导出 Word 后在对应位置手动插入高清原图即可。
5. **文档内容安全吗？支持无外网环境的企业内网部署吗？**  
   服务端纯内存实时转换不落盘，日志零正文、零文件名、零原始 IP；前端所有依赖均由本地 `node_modules` 静态托管（零外部 CDN），配合 `Dockerfile` 可直接部署在离线内网。
6. **如何配置线上正式域名的 SEO 与 GEO（AI 搜索引擎收录）？**  
   项目已内置 `/robots.txt`（放行主流搜索引擎与 GPTBot / PerplexityBot / ClaudeBot 等 AI 搜索爬虫）、`/sitemap.xml`、`/llms.txt` 及页面 `JSON-LD` 结构化数据；上线绑定域名时在 `.env` 中设置 `SITE_URL=https://你的域名` 即可自动输出完整规范地址。

---

## English Overview

**PastePress** (`aidoc-studio`) is a zero-build, privacy-first web typesetting workbench that turns raw LLM outputs (**ChatGPT, DeepSeek, Claude, Gemini, Perplexity, Doubao, Kimi, Qwen**, etc.) into publication-ready documents in one paste:

- **Multi-Format Delivery**: Export to standard **Microsoft Word (`.docx`)**, print-ready **PDF**, sanitized **Markdown (`.md`)**, or clean **Plain Text**.
- **Native Editable Word Equations (OMML)**: Pure JavaScript `LaTeX → KaTeX MathML → Word <m:oMath>` compiler (no Pandoc or Python required). Supports inline/block equations, matrices, integrals, piecewise `cases`, `aligned` multi-line derivations, `\mathbb`/`\mathcal`/`\mathfrak`, and equations nested inside table cells — double-click to edit directly in Microsoft Word or WPS Office while keeping `$100` currency amounts untouched.
- **AI Noise Sanitizer & Rich-Text Paste Recovery**: Automatically strips `<think>` reasoning blocks, web search citation markers, and trailing AI disclaimers while preserving academic `[1][2]` citations; recovers original LaTeX and merged HTML tables even when dragging and copying rendered web pages directly.
- **Academic & Official Presets**: Built-in presets for daily office reports, **academic three-line tables (1.5pt / 0.75pt)**, and **GB/T 9704 Chinese official documents**, plus 34 fonts, dynamic TOC, page numbering, and watermarks.
- **Zero Database & Air-Gapped Ready**: Pure Node.js (`>= 22`) ESM, in-memory streaming conversion (never writes user documents to disk), zero external CDN requests, and ready for 1-click Docker self-hosting (`docker compose up -d --build`).

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源，所有运行时直接与传递依赖均采用 MIT / ISC / Zlib 兼容宽松许可证，可自由修改、私有部署或商用。
