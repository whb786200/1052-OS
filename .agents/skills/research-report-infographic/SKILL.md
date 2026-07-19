---
name: research-report-infographic
description: Convert securities research reports, industry reports, and investment research PDFs into a vertical Chinese infographic summary. Use when the user asks to analyze a research PDF, make a report long image, extract core conclusions, KPIs, investment logic, risks, and chart evidence, or says "研报分析图", "研报长图", "PDF研报做图", "分析这份研报", or "/research-report-infographic".
---

# Research Report Infographic

## 功能介绍

将证券研报、行业研究或深度报告 PDF 整理成一张适合微信、小红书、知识库和群分享的竖版研报分析长图。工作重点不是逐页截图或复刻原 PDF，而是先读懂报告，再压缩出核心结论、关键数字、投资逻辑、图表证据、催化剂、风险提示和资料来源。

默认产物包括：

- `source.txt`：从 PDF 抽取的原始文本
- `analysis.json`：结构化研报分析数据
- `report-infographic.html`：可预览的长图页面
- `report-infographic.png`：导出的竖版长图

本技能是通用 baseline 版，不依赖 Phoenix、memect-ppx 或专用研报抽取服务。除非用户明确要求工具增强版，否则使用通用 PDF 文本抽取、模型阅读和本地渲染流程完成。

## 适用场景

- 用户提供证券研报、行业研究、深度报告 PDF，希望生成一张总结图。
- 用户说“研报分析图”“研报长图”“长图总结”“投资逻辑图”“PDF 研报做图”。
- 用户希望快速提取报告里的核心判断、关键指标、逻辑链条、公司观点和风险。
- 默认输出 750px 宽长图，适合移动端阅读和社交平台分享。

不适合：

- 逐页截图拼接。
- 完整复刻券商 PDF 版式。
- 替用户做投资决策或输出交易建议。

必须保留“非投资建议，仅供研究整理”之类的风险提示。

## 工作流

### 1. 建工作目录

在当前项目或用户指定目录下创建输出目录：

```bash
mkdir -p 输出/research-report-infographic/<短标题>
```

建议文件：

- `source.txt`
- `analysis.json`
- `report-infographic.html`
- `report-infographic.png`

### 2. 抽取 PDF 文本

优先使用 `pdftotext`：

```bash
pdftotext -layout "$PDF_PATH" "$OUT_DIR/source.txt"
```

如果文本乱码或缺少关键图表，补充检查：

```bash
pdfinfo "$PDF_PATH"
pdftotext -layout -f 1 -l 8 "$PDF_PATH" -
```

必要时用 PDF 截图或 OCR 辅助读取图表，但不要把整页截图直接塞进长图。

### 3. 分析原则

先从 PDF 中提取这些信息：

| 模块 | 要点 |
| --- | --- |
| 元信息 | 标题、机构、日期、行业、评级、作者 |
| 一句话结论 | 用 1 句说清报告真正想表达什么 |
| 关键数字 | 6-9 个指标，优先使用报告原文数字，并标明口径 |
| 核心逻辑 | 3-5 条，每条包含“判断 + 证据 + 含义” |
| 图表证据 | 2-4 个适合重画的小图，不照搬复杂图 |
| 公司/标的 | 如报告提及，列出关注点、弹性、风险点 |
| 催化剂 | 未来 3-6 个月可能验证的变量 |
| 风险 | 3-5 条，不省略券商原文风险 |

压缩规则：

- 数字必须来自报告，或明确标注为“根据报告表述归纳”。
- 图表只重画能支持结论的内容，不追求全量搬运。
- 每个段落控制在 40-90 字，长图上不放大段文字。
- 评级和个股只做“报告观点整理”，不要写成交易建议。

### 4. 生成 `analysis.json`

按下面 schema 写结构化数据。字段可少量留空，但不要改顶层 key。

```json
{
  "meta": {
    "title": "渠道变革下的新秩序",
    "subtitle": "啤酒逐浪深度报告系列首篇",
    "institution": "国海证券",
    "date": "2026-06-10",
    "industry": "啤酒行业",
    "rating": "推荐",
    "authors": ["刘旭德"]
  },
  "thesis": "一句话核心结论",
  "badges": ["渠道变革", "高端化放缓", "新零售", "精酿起势"],
  "kpis": [
    {"label": "喜力销量增速", "value": "约20%", "note": "渠道反馈"},
    {"label": "超高端价格带", "value": "15元+", "note": "静待需求复苏"}
  ],
  "logic": [
    {
      "title": "高端化节奏放缓，但方向未改",
      "body": "近三年需求偏弱，吨价短期承压；次高端仍扩容，中低档升级空间充足。",
      "signal": "看结构升级是否恢复"
    }
  ],
  "charts": [
    {
      "type": "bar",
      "title": "价格带景气度",
      "labels": ["超高端", "高端", "次高端", "中低档"],
      "values": [40, 35, 72, 65],
      "unit": "景气度",
      "note": "根据报告表述归纳，非原始财务数值"
    },
    {
      "type": "rank",
      "title": "企业经营状态",
      "labels": ["华润啤酒", "燕京啤酒", "青岛啤酒", "重庆啤酒", "百威亚太"],
      "values": [85, 82, 76, 72, 45],
      "unit": "确定性/弹性",
      "note": "根据报告观点整理"
    }
  ],
  "companies": [
    {"name": "华润啤酒", "view": "质价双优，新零售布局较前瞻", "tag": "龙头确定性"},
    {"name": "燕京啤酒", "view": "U8 放量，新品 A10 有望接力", "tag": "改革弹性"}
  ],
  "catalysts": ["旺季临近", "餐饮场景修复", "世界杯", "可能出现的厄尔尼诺"],
  "risks": ["消费复苏不及预期", "高端化受阻", "渠道变革抢占空间", "成本大幅波动"],
  "footer": "资料来源：研报原文；整理生成不构成投资建议"
}
```

### 5. 渲染长图

如果技能目录包含渲染脚本，优先使用脚本：

```bash
SKILL_DIR="${CODEX_HOME:-$HOME/.codex}/skills/research-report-infographic"
python3 "$SKILL_DIR/scripts/render_report_infographic.py" \
  "$OUT_DIR/analysis.json" \
  --out "$OUT_DIR" \
  --name report-infographic
```

如果没有可用脚本，则按 `analysis.json` 生成静态 HTML，并用 Playwright 或浏览器导出 PNG。

跨模型或跨机器运行要求：

- 保持 `analysis.json` schema 不变，不要自由发挥字段名。
- 先产出 `analysis.json`，再渲染 HTML/PNG。
- 如果 Playwright 不可用，至少交付 HTML，并说明 PNG 未导出的原因。

### 6. 视觉规范

默认风格：

- 米白纸底，红色标题线，深灰正文。
- 顶部展示标题、机构、日期、评级。
- 其次展示摘要卡片和关键数字宫格。
- 中段展示核心逻辑列表和重画图表。
- 下段展示公司观点、催化剂、风险、免责声明。
- 无法读取原始图表数值时，明确写“根据报告表述归纳”。

如果用户指定 01fish 体系，改用墨绿 `#1A3328`、宣纸 `#F2EDE3`、鱼红 `#C44536`，并保持克制的数据报告感。

### 7. 交付前检查

- HTML 是否存在。
- 如果要求 PNG，确认 PNG 已导出。
- CSS 版面宽度为 750px；如用 Playwright，优先导出 2x 高清图。
- 长图文字没有溢出、重叠或过小。
- 核心数字能在 PDF 文本中找到，或已标注为归纳。
- 风险提示和“非投资建议”已保留。
- 最终回复给出 HTML/PNG 的绝对路径。
