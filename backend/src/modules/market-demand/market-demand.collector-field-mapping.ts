export type MarketDemandCollectorFieldMapping = {
  generatedAt: string
  templateHeaders: string[]
  required: Array<{ label: string; fields: string[] }>
  recommended: Array<{ label: string; fields: string[] }>
  boundaries: string[]
}

export function getMarketDemandCollectorFieldMapping(): MarketDemandCollectorFieldMapping {
  return {
    generatedAt: new Date().toISOString(),
    templateHeaders: [
      'platform',
      'sourceName',
      'rankingSource',
      'rank',
      'heatScore',
      'publishedAt',
      'articleTitle',
      'articleUrl',
      'author',
      'content',
      'replyTo',
    ],
    required: [
      {
        label: '评论正文',
        fields: ['content', 'comment_content', 'commentText', '评论内容', '评论文本', '回复内容', '文本内容'],
      },
      {
        label: '可追溯链接',
        fields: [
          'articleUrl',
          'sourceUrl',
          'noteUrl',
          'awemeUrl',
          'videoUrl',
          'pageUrl',
          '当前页面网址',
          '采集网址',
          '原文链接',
          '作品链接',
        ],
      },
    ],
    recommended: [
      {
        label: '平台',
        fields: ['platform', '平台', '平台名称', '微博', '小红书', '抖音', '快手'],
      },
      {
        label: '作者',
        fields: ['author', 'nickname', 'userName', '用户昵称', '评论用户', '作者'],
      },
      {
        label: '时间',
        fields: ['publishedAt', 'create_time', 'comment_time', '评论时间', '采集时间'],
      },
      {
        label: '回复关系',
        fields: ['replyTo', 'parent_comment_id', 'root_comment_id', '父评论ID', '上级评论', '回复对象'],
      },
      {
        label: '热度',
        fields: ['heatScore', 'liked_count', 'comment_like_count', '点赞数', '评论点赞数', '播放量'],
      },
      {
        label: '标题',
        fields: ['articleTitle', 'noteTitle', 'videoTitle', '页面标题', '作品标题', '标题'],
      },
    ],
    boundaries: [
      '登录页、验证码页、错误页、工具日志、模板文件、榜单标题不能作为评论证据。',
      '不绕过登录、验证码、签名、风控、频率限制、访问控制或付费权限。',
      '真实文件先放入 `data\\market-demand\\collector-return-inbox`，运行 dry-run 预检后再 commit。',
    ],
  }
}

export function renderMarketDemandCollectorReturnTemplateCsv(mapping: MarketDemandCollectorFieldMapping): string {
  return `${mapping.templateHeaders.join(',')}\n`
}

export function renderMarketDemandCollectorFieldMappingMarkdown(mapping: MarketDemandCollectorFieldMapping): string {
  return [
    '# 采集导出字段映射说明',
    '',
    `生成时间：${mapping.generatedAt}`,
    '',
    '本项目会把八爪鱼、MediaCrawler、人工表格等授权导出统一转换为客户需求证据表。',
    '',
    '## 必须字段',
    '',
    ...mapping.required.map((item) => `- ${item.label}：${item.fields.map((field) => `\`${field}\``).join('、')} 等。`),
    '',
    '缺少评论正文或可追溯链接的文件不会进入最终客户需求报告。',
    '',
    '## 标准 CSV 模板',
    '',
    `表头：${mapping.templateHeaders.map((field) => `\`${field}\``).join('、')}`,
    '',
    '## 推荐字段',
    '',
    ...mapping.recommended.map((item) => `- ${item.label}：${item.fields.map((field) => `\`${field}\``).join('、')} 等。`),
    '',
    '## 红线',
    '',
    ...mapping.boundaries.map((item) => `- ${item}`),
    '',
  ].join('\n')
}
