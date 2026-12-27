/**
 * 内置 3 套高还原测试样例（一键体验不同 AI 平台输出与排版风格）
 */

export const TEST_SAMPLES = {
  mathTable: {
    id: 'mathTable',
    label: '高数公式 + 表格公式',
    recommendedPreset: 'general',
    filename: '高等数学核心公式汇总',
    content: `# 高等数学与概率论常用核心公式汇总

这是一份直接从 DeepSeek / 豆包 复制的常见回复，包含行内公式 \\( E = mc^2 \\)、定积分、矩阵、分段函数，以及写在**表格单元格内部的数学公式**。

## 1. 微积分与级数展开

对于在区间 \\([a, b]\\) 上连续的函数 \\(f(x)\\)，牛顿-莱布尼茨公式给出定积分计算方法：

\\[
\\int_{a}^{b} f(x) \\, dx = F(b) - F(a)
\\]

常见的拉普拉斯变换与高斯积分如下：

\\[
\\int_{-\\infty}^{+\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}, \\qquad \\mathcal{L}\\{f(t)\\}(s) = \\int_{0}^{\\infty} f(t) e^{-st} \\, dt
\\]

## 2. 矩阵与分段函数

线性变换的特征值方程 \\( A\\mathbf{x} = \\lambda \\mathbf{x} \\) 中，二维旋转矩阵可写为：

\\begin{pmatrix}
\\cos\\theta & -\\sin\\theta \\\\
\\sin\\theta & \\cos\\theta
\\end{pmatrix}

深度学习常用的 ReLU 与 LeakyReLU 激活函数定义为：

\\begin{cases}
x, & x > 0 \\\\
\\alpha x, & x \\le 0
\\end{cases}

## 3. 常见分布与核心指标速查表（含单元格内嵌公式）

| 分布名称 | 概率密度 / 分布律 | 数学期望 | 方差 |
| --- | --- | --- | --- |
| 正态分布 | \\(f(x) = \\frac{1}{\\sqrt{2\\pi}\\sigma} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}\\) | \\(\\mu\\) | \\(\\sigma^2\\) |
| 泊松分布 | \\(P(X=k) = \\frac{\\lambda^k e^{-\\lambda}}{k!}\\) | \\(\\lambda\\) | \\(\\lambda\\) |
| 指数分布 | \\[f(x) = \\lambda e^{-\\lambda x}, \\; x \\ge 0\\] | \\(\\frac{1}{\\lambda}\\) | \\(\\frac{1}{\\lambda^2}\\) |
| 样本均值与方差 | $\\bar{x} = \\frac{1}{n}\\sum_{i=1}^n x_i$ | $E(\\bar{x}) = \\mu$ | $D(\\bar{x}) = \\frac{\\sigma^2}{n}$ |

> 提示：导出 Word 后，请直接**双击上方正文或表格中的任意公式**，均可调用 Word 原生公式编辑器继续修改。`,
  },

  academicPaper: {
    id: 'academicPaper',
    label: '学术论文三线表',
    recommendedPreset: 'academic',
    filename: '多模态模型实验对比分析',
    content: `# 基于自适应特征融合的轻量级文本排版质量评估研究

## 1. 研究背景与评估模型

针对大语言模型生成文档在工程与学术场景中的结构化还原难题，本文提出一种基于语法树约束与原生数学标记映射的轻量化转换流水线。设输入文档包含 \\(N\\) 个语义块，其综合保真度得分 \\(Q\\) 定义为结构完整度与公式可编辑率的加权调和平均：

\\[
Q = \\frac{(1 + \\beta^2) \\cdot S_{\\text{struct}} \\cdot S_{\\text{math}}}{\\beta^2 \\cdot S_{\\text{struct}} + S_{\\text{math}}}
\\]

其中 \\(\\beta = 1.2\\) 用于强调数学公式在理工科论文中的高权重，实验在标准测试集（含 1,200 份混合公式、代码块与多栏表格的真实对话样本）上完成验证。

## 2. 不同方法在多平台数据集上的对比结果

如表 1 所示，在同等硬件资源约束下（单核内存上限 256MB），本文方法在平均转换耗时、复杂公式原生还原率与表格嵌套公式成功率三项关键指标上均显著优于传统正则替换与客户端浏览器打印方案。

| 转换方案 | 平均耗时 (ms) | 公式原生可编辑率 (%) | 表格内公式通过率 (%) | 综合得分 \\(Q\\) |
| --- | --- | --- | --- | --- |
| 传统纯文本粘贴 | 12.4 | 0.0 | 0.0 | 0.00 |
| 常规 Markdown 转换器 | 94.8 | 68.5 | 21.4 | 61.32 |
| 浏览器截图转图片嵌入 | 418.2 | 0.0 | 0.0 | 42.10 |
| 本文方案（自动排版） | 38.6 | 99.6 | 98.8 | 99.18 |

## 3. 消融实验与结论

在移除“表格行内公式单行化保护”与“代码块隔离占位”两个前置清洗子模块后，综合得分分别下降 14.3% 与 6.8%。实验表明，在进入 OpenXML 打包前对多平台异构定界符进行统一规整，是保证学术文档零报错直出与原生可编辑性的核心前提。`,
  },

  messyAiReply: {
    id: 'messyAiReply',
    label: '含思考过程 + 代码块杂乱回复',
    recommendedPreset: 'general',
    filename: 'Python量化回测与风险指标说明',
    content: `<think>
用户想要了解常见量化策略的风险评估指标，并给一段 Python 计算夏普比率的代码示例。
注意：需要给出公式和代码，并结合最新行情说明。这部分思考过程在最终导出 Word 时通常不需要保留。
</think>

已深度思考（用时 9 秒）
> 正在检索常见风险指标定义与年化系数规范...
> 确认 A 股与美股常用交易日历均近似取 252 天。

# 量化策略核心绩效指标速览

在回测多因子或趋势跟踪策略时，仅看总收益率容易忽略回撤风险【1†source】，因此通常需要联合评估**年化夏普比率（Sharpe Ratio）**与**最大回撤（Max Drawdown）**[1](https://example.com/finance-metrics)（经典评估框架参见文献[2]）。

## 1. 核心计算公式

假设策略日收益率序列为 \\(r_1, r_2, \\dots, r_T\\)，无风险日利率为 \\(r_f\\)，年化交易日取 \\(252\\) 天，则年化夏普比率为：

\\[
\\text{Sharpe} = \\frac{\\mathbb{E}[r_t - r_f]}{\\sigma(r_t - r_f)} \\times \\sqrt{252}
\\]

## 2. Python 参考实现

下面这段代码中包含 \`\\[x\\]\`、\`\\(y\\)\`、\`<think>\` 和 \`arr[0]\` 等代码符号，转换时会原样保留：

\`\`\`python
import numpy as np

def calc_sharpe(returns, rf_daily=0.0):
    # 注释中的 \\[x\\] 与 <think> 保持原样
    excess = np.array(returns) - rf_daily
    first_val = excess[0]
    if excess.std(ddof=1) == 0:
        return 0.0
    return float((excess.mean() / excess.std(ddof=1)) * np.sqrt(252))
\`\`\`

## 3. 算力成本说明

搭建一套轻量回测环境，云端基础算力费用通常在 $10 到 $30 每月之间，无需高昂投入【2†source】。

本回答由 AI 生成，内容仅供参考，请仔细甄别。`,
  },
};
