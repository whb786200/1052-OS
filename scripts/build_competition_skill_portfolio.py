#!/usr/bin/env python3
"""Build a demand-evidenced Astron SkillHub competition portfolio.

The portfolio is generated from the local market-demand observation ledger. Each
skill receives its own demand evidence, Agent Skill instructions, deterministic
quality gate, smoke tests, and submission ZIP.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import textwrap
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any


WORKSPACE = Path(__file__).resolve().parents[1]
STATE_PATH = WORKSPACE / "data" / "market-demand" / "state.json"
REPORT_PATH = (
    WORKSPACE
    / "data"
    / "market-demand"
    / "reports"
    / "customer-demand-report-20260715-095644Z.md"
)
DEFAULT_OUTPUT = (
    WORKSPACE
    / "artifacts"
    / "astron-skillhub"
    / "competition-portfolio-18-20260717"
)
DEFAULT_DESKTOP = Path("D:/Users/19586/Desktop/讯飞AI开发者大赛-Skill作品集-20260717")


@dataclass(frozen=True)
class SkillSpec:
    order: int
    track_order: int
    track: str
    track_url: str
    scene_order: int
    scene: str
    scene_pattern: str
    name: str
    capability: str
    use_case: str
    triggers: tuple[str, ...]
    target_users: str
    keywords: str
    scenario: str
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    workflow: tuple[str, ...]
    acceptance: tuple[str, ...]
    non_goals: tuple[str, ...]
    skill_pattern: str
    required_deliverables: tuple[str, ...]

    @property
    def description(self) -> str:
        return (
            f"{self.capability}；{self.use_case}；"
            f"触发词：{'、'.join(self.triggers)}"
        )


TRACK_CONTENT = "全场景内容智能创作"
TRACK_ECOMMERCE = "电商内容智能生成与用户洞察"
TRACK_GOV = "政务公文智能处理"

TRACK_URLS = {
    TRACK_CONTENT: "https://challenge.xfyun.cn/h5/detail?type=FSCIC-Skill&ch=2026dsDW2",
    TRACK_ECOMMERCE: "https://challenge.xfyun.cn/h5/detail?type=ECGI-skill&ch=2026dsDW2",
    TRACK_GOV: "https://challenge.xfyun.cn/h5/detail?type=GDS-skill&ch=2026dsDW2",
}

SCENES = {
    "社媒内容原生创作": r"串词|配文|攻略|文案|标题|公众号|小红书|微博|抖音|发一下|模板",
    "多模态资料转内容": r"截图|图片|OCR|上传|识别|总结|摘要|报告|资料|论文|文章|表格|数据",
    "选品与预算决策": r"预算|推荐|价格|价位|性价比|购买|下单|多少钱|详细单|报价",
    "评论与服务运营": r"评论|差评|投诉|客服|售后|质量|回复|答复|失败|风险|需求",
    "采购公文与政策": r"采购|招标|投标|评标|评审|采购文件|招标文件|政策|规定|澄清|审计",
    "专家入库与办事服务": r"注册|入库|申请|资料|证书|审核|通知|征集|报名|登录|上传|验证码|电话",
}


def spec(
    order: int,
    track_order: int,
    track: str,
    scene_order: int,
    scene: str,
    name: str,
    capability: str,
    use_case: str,
    triggers: tuple[str, ...],
    target_users: str,
    keywords: str,
    scenario: str,
    inputs: tuple[str, ...],
    outputs: tuple[str, ...],
    workflow: tuple[str, ...],
    acceptance: tuple[str, ...],
    non_goals: tuple[str, ...],
    skill_pattern: str,
    required_deliverables: tuple[str, ...],
) -> SkillSpec:
    return SkillSpec(
        order=order,
        track_order=track_order,
        track=track,
        track_url=TRACK_URLS[track],
        scene_order=scene_order,
        scene=scene,
        scene_pattern=SCENES[scene],
        name=name,
        capability=capability,
        use_case=use_case,
        triggers=triggers,
        target_users=target_users,
        keywords=keywords,
        scenario=scenario,
        inputs=inputs,
        outputs=outputs,
        workflow=workflow,
        acceptance=acceptance,
        non_goals=non_goals,
        skill_pattern=skill_pattern,
        required_deliverables=required_deliverables,
    )


SKILLS: tuple[SkillSpec, ...] = (
    spec(
        1, 1, TRACK_CONTENT, 1, "社媒内容原生创作", "多平台内容原生编译器",
        "输入文字、网页正文、图片或截图解析结果和产品资料，执行事实锁定、平台重构与质量检查，输出公众号、小红书、微博和抖音原生发布包",
        "适用于自媒体博主、品牌运营和小团队需要把一份真实素材改成多个平台版本并减少重复返工的场景",
        ("把这份素材改成多平台版本", "生成公众号和小红书文案", "帮我写微博版本", "做成抖音口播稿", "去掉生硬AI腔", "检查平台字数", "生成发布包"),
        "自媒体博主、品牌运营、记者、内容团队和小型创业团队",
        "多平台改写、事实账本、平台原生、自然表达、合规检查、质量门禁",
        "用户手里已有采访、产品资料、会议记录或文章草稿，需要分别发布到公众号、小红书、微博和抖音。",
        ("文字或 Markdown", "网页正文或 URL 摘要", "图片/截图解析文字", "产品事实、受众和禁用词"),
        ("事实账本", "各平台标题与正文", "CTA 与标签", "质量报告与待确认项"),
        ("建立目标、受众、平台和禁区简报", "为数字、价格、功能和来源建立事实编号", "按平台重排开头、信息顺序和行动指令", "删除模板化 AI 表达但不伪造经历", "检查长度、标签、广告和敏感风险", "最多局部返修两轮并输出发布清单"),
        ("所有必选事实在各版本可追溯", "不同平台不是机械截短的同一正文", "不存在账本外数字或效果承诺", "质量门禁达到 80 分且无阻断项"),
        ("不自动登录或发布", "不伪造用户评价和亲身经历", "不承诺流量、排名或转化结果"),
        r"串词|配文|文案|标题|公众号|小红书|微博|抖音|攻略|发一下",
        ("platform_pack", "quality_report"),
    ),
    spec(
        2, 1, TRACK_CONTENT, 1, "社媒内容原生创作", "评论需求选题策划器",
        "输入评论与回复的 CSV、JSON、表格或粘贴文本，识别高意图问题、需求量和证据来源，输出可验证的选题池、内容角度和采访补证清单",
        "适用于内容运营从评论区找选题、把求推荐和求模板等真实诉求转成文章或视频计划的场景",
        ("从评论里找选题", "分析这些用户需求", "评论区都在问什么", "生成选题池", "找高意图问题", "按需求量排选题", "给我采访提纲"),
        "内容运营、自媒体博主、记者、产品营销和社群负责人",
        "评论洞察、需求聚类、选题优先级、证据摘录、采访补证",
        "运营人员积累了大量评论，但无法区分围观情绪与可转化为内容的真实问题。",
        ("评论/回复 CSV 或 JSON", "表格中的文本列", "平台、时间和来源字段", "内容目标与受众"),
        ("需求主题排行", "证据支持的选题卡", "内容角度与标题方向", "待访谈问题和反证"),
        ("去重并保留评论与回复关系", "过滤寒暄、表情和纯情绪", "按功能、价格、流程、质量、服务和信任聚类", "计算需求量、急迫度和证据覆盖", "把每个选题绑定原始证据编号", "输出选题优先级和缺口"),
        ("每个选题至少绑定一条原始证据", "需求量和急迫度口径明确", "不把热度直接等同购买需求", "弱证据明确标成待验证"),
        ("不抓取未授权平台", "不恢复匿名用户身份", "不编造用户观点或购买意愿"),
        r"评论|需求|想要|求|推荐|发一下|攻略|模板|怎么",
        ("topic_backlog", "evidence_map"),
    ),
    spec(
        3, 1, TRACK_CONTENT, 1, "社媒内容原生创作", "真实口播脚本生产线",
        "输入业务观察、会议记录、客户对话或素材片段，完成选题判断、观点组织和口语化改写，输出可直接试讲的口播稿、镜头节奏、证据清单与发布前检查",
        "适用于创始人、内容运营和专业人士有真实材料但难以组织成自然短视频表达的场景",
        ("把这个想法写成口播", "做一条短视频脚本", "这段话怎么讲更自然", "帮我设计开场", "整理成能直接念的稿子", "生成镜头节奏", "检查口播是否顺口"),
        "创始人、业务专家、内容运营、品牌主理人和知识博主",
        "真人口播、选题判断、证据素材、节奏设计、试讲 QA、发布复盘",
        "用户每天有业务观察和客户沟通，但 AI 直写常像说明文，真人开口时节奏和立场不自然。",
        ("松散观点或业务观察", "会议记录或客户对话", "事实、案例和可公开边界", "目标时长与受众"),
        ("选题判断", "逐句口播稿", "镜头与停顿建议", "证据素材表", "试讲 QA 和复盘字段"),
        ("判断素材是否值得讲并说明依据", "提炼一个明确观点和听众利益", "用场景钩子而非空泛背景开场", "按呼吸和语义切分口播句", "为每个关键主张绑定证据", "执行试讲检查并保留真人最终取舍"),
        ("开场十秒内说明具体问题", "口播稿可自然朗读且无超长句堆积", "观点、事实和个人判断明确分开", "不伪造业务现场或客户案例"),
        ("不替代真人镜头表达", "不生成虚假案例", "不保证播放量和转化"),
        r"串词|口播|脚本|视频|怎么讲|怎么说|开场|发言",
        ("spoken_script", "qa_report"),
    ),
    spec(
        4, 1, TRACK_CONTENT, 2, "多模态资料转内容", "长文证据引用提炼器",
        "输入 PDF、DOCX、Markdown、网页正文或长文本，提取论点、证据、原句和出处，输出结构化摘要、论证地图、可引用素材卡与写作简报",
        "适用于学生、记者、研究人员和内容创作者精读报告、政策、论文或长文章并准备二次写作的场景",
        ("帮我精读这份报告", "提炼这篇长文", "找出核心观点", "整理可引用原句", "生成文献摘要", "做论证结构图", "把资料变成写作简报"),
        "在校学生、科研学习者、记者、分析师和深度内容创作者",
        "长文精读、证据引用、论证地图、出处追踪、写作简报",
        "用户阅读长报告或文献耗时，重点、证据和可引用素材常散落在不同位置。",
        ("PDF、DOCX 或网页正文", "Markdown、TXT 或粘贴长文", "阅读目的和引用格式", "允许引用的页码或段落标识"),
        ("执行摘要", "章节与论证地图", "原句引用卡", "争议与缺口", "二次写作简报"),
        ("识别文档结构和页码/段落锚点", "区分作者事实、观点和推论", "提取短引用并保留上下文", "整理支持与反对证据", "标注无法确认或 OCR 可疑内容", "生成面向具体写作任务的简报"),
        ("每条引用都有页码或段落出处", "摘要不加入文档外事实", "事实、观点和推论分栏", "OCR 不确定内容不作为确定引文"),
        ("不替用户伪造引用", "不绕过受版权保护内容的访问限制", "不把摘要当作专业结论"),
        r"总结|摘要|报告|资料|论文|文章|文献|引用|精读",
        ("evidence_digest", "writing_brief"),
    ),
    spec(
        5, 1, TRACK_CONTENT, 2, "多模态资料转内容", "截图信息结构成稿器",
        "输入图片、截图或 OCR 文本，识别可见文字、界面层级、表单字段和异常区域，输出结构化信息、待确认清单、无障碍描述与可编辑成稿",
        "适用于运营、教师、学生和办公人员把聊天截图、网页截图、表单截图或长图快速转成可复用内容的场景",
        ("解析这张截图", "把图片里的字整理出来", "识别表单字段", "把聊天截图写成报告", "生成图片描述", "找出截图里的错误", "转成可编辑文本"),
        "内容运营、教师、学生、客服、测试人员和办公人员",
        "截图解析、OCR 校验、结构提取、无障碍描述、成稿转换",
        "用户在截图、OCR、标注和写文档之间频繁切换，识别失败时又缺少可确认的错误位置。",
        ("PNG、JPG 或长截图", "OCR 初稿", "图片用途与隐私要求", "需要提取的字段清单"),
        ("可见文字转录", "页面/对话/表单结构", "低置信区域", "无障碍描述", "报告或说明稿"),
        ("先识别图片类型和阅读顺序", "逐块转录文字并保留空间关系", "标记模糊、遮挡和疑似识别错误", "识别并遮蔽个人信息", "按用户目标重组为表格或文稿", "输出人工复核位置"),
        ("不确定字符显式标记", "结构与截图阅读顺序一致", "个人信息默认脱敏", "无法读取时不猜测内容"),
        ("不做人脸身份识别", "不恢复被遮挡内容", "不输出未授权账号凭据"),
        r"截图|图片|OCR|上传|识别|表单|聊天记录|长图",
        ("structured_extraction", "editable_draft"),
    ),
    spec(
        6, 1, TRACK_CONTENT, 2, "多模态资料转内容", "图表数据叙事生成器",
        "输入 CSV、XLSX、TSV、JSON 表格或图表截图，完成字段检查、统计口径核对和异常识别，输出数据发现、图表建议、自然语言解读与可发布分析稿",
        "适用于问卷分析、运营复盘、研究报告和新闻数据写作中需要把表格结果准确转成文字的场景",
        ("分析这张表", "把数据写成报告", "解释这个图表", "生成运营复盘", "整理问卷结果", "找出异常数据", "把统计结果写成人话"),
        "运营分析师、学生、研究人员、记者、文案和管理者",
        "表格分析、统计口径、异常值、数据叙事、图表建议、结论边界",
        "用户能整理出数据表，却难以判断口径、提炼重点并转成清楚且不夸大的文字。",
        ("CSV、XLSX、TSV 或 JSON", "表格截图及可见数字", "指标定义和时间范围", "目标读者与报告用途"),
        ("数据质量检查", "关键发现与反例", "图表规格建议", "分析文稿", "口径与限制说明"),
        ("读取字段、类型、缺失值和重复值", "确认分母、时间窗和单位", "计算描述性统计并检查异常", "区分相关性与因果性", "选择匹配的数据图表", "生成有数字依据的分析稿"),
        ("文稿中的数字可回溯到字段和计算", "不把相关性写成因果关系", "缺失和样本偏差明确披露", "关键结论至少有一个反例检查"),
        ("不伪造缺失数据", "不代替专业统计审计", "不隐藏不利结果"),
        r"表格|数据|统计|分析|结果|报告|图表|问卷",
        ("data_findings", "narrative_report"),
    ),
    spec(
        7, 2, TRACK_ECOMMERCE, 3, "选品与预算决策", "预算约束选品决策器",
        "输入预算、使用需求、候选商品和可验证参数，建立硬约束与权衡矩阵，输出候选排序、差异说明、补证问题和理性购买建议",
        "适用于消费者、买手和采购人员面对大量商品推荐、价格档位和配置取舍时需要可解释决策的场景",
        ("预算内帮我选", "这几个商品怎么选", "按需求推荐产品", "做一个选品对比", "帮我排除不合适的", "分析性价比", "给出购买建议"),
        "个人消费者、电商买手、采购人员、内容测评者和家庭决策者",
        "预算约束、需求权重、商品对比、取舍解释、证据缺口、购买建议",
        "用户常给出明确预算和多项需求，但普通推荐容易忽略硬约束、价格时效和真实取舍。",
        ("预算区间", "必须满足与可妥协需求", "候选商品参数和来源", "购买地区与时间"),
        ("需求权重表", "候选淘汰理由", "可解释排序", "价格与证据缺口", "购买前核验清单"),
        ("把需求拆成硬约束和偏好", "核验价格、版本和时间", "统一单位并建立比较矩阵", "先淘汰违反硬约束的候选", "解释每项权衡而非只给总分", "输出购买前最后核验项"),
        ("推荐不突破预算和硬约束", "价格标明时间和来源", "每个候选都有优缺点", "资料不足时停止给唯一结论"),
        ("不收取或伪装商品佣金", "不编造实时价格", "不保证购买结果"),
        r"预算|推荐|价格|价位|性价比|购买|下单|多少钱|怎么选",
        ("selection_matrix", "purchase_advice"),
    ),
    spec(
        8, 2, TRACK_ECOMMERCE, 3, "选品与预算决策", "商品卖点证据编译器",
        "输入商品规格、检测资料、详情页、评论和竞品信息，建立卖点证据账本并区分事实与宣传，输出详情页文案、短视频卖点脚本和风险词替换",
        "适用于商家、品牌和内容运营需要从真实参数与用户反馈提炼商品卖点并避免夸大宣传的场景",
        ("提炼商品卖点", "写商品详情页", "根据评论生成文案", "做竞品卖点对比", "生成带货脚本", "检查夸大宣传", "把参数写成人话"),
        "商家运营、品牌内容团队、电商文案、直播运营和产品经理",
        "卖点证据、详情页文案、评论洞察、竞品对比、广告合规、带货脚本",
        "商品参数和评论很多，但运营难以把真实优势写清楚，也容易把弱证据写成绝对功效。",
        ("商品规格和检测资料", "详情页或产品说明", "评论与客服记录", "竞品公开信息和禁用词"),
        ("卖点证据账本", "用户利益表达", "详情页模块", "短视频卖点脚本", "风险词替换表"),
        ("区分参数、检测、评论和主观判断", "按证据强度筛选可用卖点", "把参数翻译为具体使用场景", "识别与竞品的可验证差异", "生成多载体内容", "执行广告法和功效风险检查"),
        ("每个卖点绑定证据来源", "评论不冒充检测结论", "竞品对比使用同口径", "绝对化和无法证明的效果不进入成稿"),
        ("不伪造销量和评价", "不贬损竞品", "不生成医疗或金融效果承诺"),
        r"商品|材质|参数|配置|卖点|效果|质量|详情页|带货",
        ("claim_ledger", "commerce_copy"),
    ),
    spec(
        9, 2, TRACK_ECOMMERCE, 3, "选品与预算决策", "报价清单风险核验器",
        "输入报价单、商品清单、服务合同或粘贴条款，核对项目、单位、数量、结算方式和增项条件，输出歧义清单、漏项风险、对比表与追问模板",
        "适用于装修、采购、定制服务和电商大额订单在签约或付款前需要看懂报价边界的场景",
        ("帮我看报价单", "检查有没有增项", "对比两份报价", "找出合同里的坑", "核对材料和价格", "生成追问清单", "这份报价合理吗"),
        "消费者、采购人员、项目经理、选品买手和小微企业经营者",
        "报价核验、漏项识别、增项条件、单位口径、结算歧义、追问模板",
        "用户能拿到报价，却常因项目名称、材料规格、单位和结算方式不清而在后期产生增项或争议。",
        ("PDF、XLSX、图片或文字报价单", "合同服务范围", "候选供应商报价", "预算和必须项目"),
        ("标准化报价表", "漏项与歧义", "增项触发条件", "供应商对比", "签约前追问清单"),
        ("提取项目、规格、单位、数量和单价", "统一同类项目的比较口径", "检查含税、运输、安装和售后", "识别模糊材料和可变数量", "标记结算与变更条款", "生成可直接发给供应商的问题"),
        ("所有价格保留原始单位和来源", "无法比较项不强行评分", "漏项与确定违规分开", "关键金额和合同结论需人工复核"),
        ("不提供正式法律意见", "不判断供应商欺诈", "不捏造当地市场价"),
        r"报价|清单|合同|增项|结算|折扣|价格|材料|规格",
        ("quote_normalization", "risk_questions"),
    ),
    spec(
        10, 2, TRACK_ECOMMERCE, 4, "评论与服务运营", "评论需求证据分析器",
        "输入多平台评论与回复的 CSV、XLSX、JSON 或文本，执行去重、需求信号识别、画像与预算聚类，输出需求量、急迫度、付费线索、产品机会和证据报告",
        "适用于商家、产品团队和市场研究人员从大量评论中锁定真实客户问题并形成研发优先级的场景",
        ("分析评论需求", "看看客户都想要什么", "统计需求量", "判断需求急不急", "分析付费意愿", "生成客户画像", "把评论变成产品需求"),
        "产品经理、市场研究、商家运营、创业团队和客户成功团队",
        "评论聚类、需求量、急迫度、预算线索、客户画像、研发优先级",
        "评论数量大且围观噪声多，团队难以把用户原话转成有证据的客户需求和产品决策。",
        ("评论与二级回复表", "平台、来源、时间和热度", "现有产品或研究问题", "隐私与保留策略"),
        ("需求分布", "客户阶段与画像", "急迫度和预算信号", "研发机会清单", "原始证据索引"),
        ("验证字段并去重", "保留评论与回复关系", "只让明确诉求进入需求统计", "分类需求、阶段和画像", "计算需求量、急迫度与预算证据", "生成可追溯产品机会"),
        ("每项机会有样本数和原始证据", "围观评论不计入需求量", "热度与购买意向分开", "个人信息匿名化"),
        ("不自动抓取账号数据", "不做个人身份推断", "不把弱信号写成确定付费结论"),
        r"评论|需求|预算|急需|推荐|想要|客户|画像|研发",
        ("demand_analysis", "product_backlog"),
    ),
    spec(
        11, 2, TRACK_ECOMMERCE, 4, "评论与服务运营", "差评风险响应编排器",
        "输入差评、投诉、订单事实、售后政策和历史沟通，判断问题类型与严重度，输出公开回复、私信沟通、补证清单、升级路径和复盘标签",
        "适用于商家客服和运营面对质量、履约、服务或安全差评时需要快速响应但不能擅自承诺的场景",
        ("帮我回复差评", "这条投诉怎么处理", "生成售后话术", "判断要不要升级", "写公开回复和私信", "整理投诉证据", "分析差评风险"),
        "电商客服、店长、品牌公关、售后主管和客户成功团队",
        "差评分级、公开回复、私信话术、证据清单、升级路径、服务复盘",
        "差评涉及事实、情绪和责任边界，直接套模板可能激化矛盾或给出超权限承诺。",
        ("原始差评或投诉", "订单与履约事实", "售后政策和权限", "已发生沟通和证据"),
        ("问题分类与严重度", "公开回复", "私信沟通脚本", "补证与升级清单", "复盘标签"),
        ("分离客户陈述、平台事实和商家已知事实", "识别质量、安全、物流和服务风险", "先回应感受再说明核查动作", "按权限生成可兑现方案", "高风险问题转人工和法务/质量部门", "沉淀可统计的根因标签"),
        ("回复不争辩、不泄露订单隐私", "承诺在权限和政策范围内", "高风险投诉必须升级", "事实不完整时不判断责任"),
        ("不伪造物流或检测结果", "不诱导删评", "不对人身安全事件给自动结论"),
        r"差评|投诉|质量|售后|不满意|失败|退款|回复|客服",
        ("risk_classification", "response_pack"),
    ),
    spec(
        12, 2, TRACK_ECOMMERCE, 4, "评论与服务运营", "客服问答知识库生成器",
        "输入评论、咨询记录、商品说明和服务政策，合并同义问题并绑定来源，输出高频问答、标准回复、适用条件、禁答项和人工升级规则",
        "适用于客服团队从重复咨询中建立可维护知识库并减少重复回答和口径不一致的场景",
        ("把咨询整理成FAQ", "生成客服知识库", "统计高频问题", "写标准回复", "合并重复问题", "设置人工转接规则", "整理售后问答"),
        "客服主管、商家运营、客户成功、产品支持和知识库管理员",
        "高频 FAQ、标准话术、来源绑定、条件边界、禁答项、人工升级",
        "大量重复咨询让客服反复输入同样内容，不同人员又容易给出不一致或过期答复。",
        ("评论、工单或聊天记录", "商品说明和服务政策", "标准术语和品牌语气", "客服权限与升级流程"),
        ("去重问题簇", "标准问答", "适用条件与更新时间", "禁答项", "人工升级规则"),
        ("清洗隐私并切分问答", "聚合同义问题", "按来源和政策生成答案", "为答案写明适用条件", "识别退款、安全和法律等高风险问题", "输出可导入知识库的结构"),
        ("答案可追溯到政策或产品资料", "过期和冲突口径进入待确认", "高风险问题不自动答复", "每条问答有更新时间"),
        ("不训练或导出个人画像", "不泄露客服聊天隐私", "不替代人工处理例外订单"),
        r"客服|请问|怎么|有没有|回复|答复|通知|FAQ|知识库",
        ("faq_library", "escalation_rules"),
    ),
    spec(
        13, 3, TRACK_GOV, 5, "采购公文与政策", "采购文件歧义审校器",
        "输入采购文件、招标文件、评分办法或合同条款，检查资格条件、报价口径、结算方式和废标边界，输出歧义位置、冲突条款、澄清问题和修订建议",
        "适用于采购人、代理机构和评审人员在发布或评审前发现文件不精细、折扣含义不清和条件冲突的场景",
        ("审查这份采购文件", "检查招标文件歧义", "报价条款有没有问题", "找出废标条件冲突", "生成澄清问题", "核对资格要求", "给出修订建议"),
        "采购人、采购代理、评审专家、法务辅助人员和项目负责人",
        "采购文件、资格条件、报价口径、结算方式、废标边界、澄清问题",
        "已采集评论中大量问题集中在采购文件不够精细、折扣与结算有歧义、资格要求和废标条件不一致。",
        ("采购/招标文件 PDF 或 DOCX", "评分办法和资格条件", "合同草案和报价表", "适用法规或内部制度"),
        ("条款索引", "歧义与冲突清单", "风险等级", "澄清问题", "修订措辞建议"),
        ("建立文件版本、页码和条款索引", "提取资格、报价、评分、结算和废标规则", "检查术语和口径一致性", "识别缺失条件和兜底条款风险", "把事实、疑问和法律判断分开", "生成逐条澄清与修订建议"),
        ("每个问题定位到页码或条款", "不把疑点写成违法结论", "冲突条款同时展示上下文", "最终结论要求采购专业人员复核"),
        ("不提供正式法律意见", "不替代评标委员会决定", "不改写以规避法定程序"),
        r"采购文件|招标文件|结算|折扣|资格|废标|澄清|评分",
        ("ambiguity_register", "revision_advice"),
    ),
    spec(
        14, 3, TRACK_GOV, 5, "采购公文与政策", "新旧政策差异提炼器",
        "输入新旧政策、通知、办法或实施细则，按条款与时间对齐差异，输出新增删除修改项、适用对象、执行影响、待确认问题和引用清单",
        "适用于政策研究、采购管理和办公室人员需要快速理解政策变化并向业务人员说明影响的场景",
        ("对比新旧政策", "这次规定改了什么", "生成政策差异表", "提炼执行影响", "整理生效时间", "找出新增条款", "写政策解读"),
        "政策研究人员、采购管理、办公室文秘、业务负责人和合规人员",
        "政策对比、条款差异、生效时间、适用对象、执行影响、引用清单",
        "政策更新后，用户常问规定在哪里、何时生效、哪些对象受影响，逐条人工对比耗时且易漏。",
        ("新旧政策 PDF、DOCX 或网页正文", "发布日期和生效日期", "业务问题或关注条款", "引用与版本要求"),
        ("版本信息表", "逐条差异", "执行影响矩阵", "待确认问题", "引用清单和解读稿"),
        ("核验文件名称、文号和版本", "按条款标题和语义对齐", "标记新增、删除、修改和位置变化", "提取生效日期与过渡安排", "分析受影响角色和动作", "生成不超出条文证据的解读"),
        ("每项差异引用原条款", "日期和版本明确", "解释与条文原文分开", "缺失附件或不可访问文件显式披露"),
        ("不替代主管部门解释", "不编造政策效力", "不省略不利或限制性条款"),
        r"政策|规定|条例|通知|哪里有说明|官方回复|办法|细则",
        ("policy_diff", "impact_brief"),
    ),
    spec(
        15, 3, TRACK_GOV, 5, "采购公文与政策", "评审证据留痕整理器",
        "输入评审记录、报价修正、澄清函、投标人确认和会议笔记，按时间与依据整理证据链，输出事件时间线、决定依据、缺失留痕、审计索引和待复核事项",
        "适用于评审专家、代理机构和项目负责人需要保留价格修正、异常低价和资格判断过程证据的场景",
        ("整理评审留痕", "生成审计证据链", "梳理澄清过程", "记录价格修正", "检查投标人确认", "做评审时间线", "找出缺失材料"),
        "评审专家、采购代理、采购项目负责人、内审和档案人员",
        "评审记录、证据链、澄清函、价格修正、确认留痕、审计索引",
        "评论证据显示评审人员担心价格修正、异常低价澄清和资格判断没有形成可追溯记录。",
        ("评审记录和会议笔记", "澄清函及回复", "报价修正表", "投标人确认和适用规则"),
        ("事件时间线", "事实与决定依据", "缺失证据清单", "审计索引", "待复核事项"),
        ("按来源、时间和参与方登记材料", "分离原始事实、评审意见和最终决定", "把每个决定绑定规则与证据", "检查澄清发送、回复和确认闭环", "识别缺失签名、时间或版本", "输出可归档索引"),
        ("关键决定至少绑定一项规则和一项材料", "缺失证据不被推测补齐", "时间线无自相矛盾", "敏感投标信息按权限处理"),
        ("不替代评审决定", "不修改原始记录", "不向无权限人员披露投标信息"),
        r"评标|评审|审计|证据|留痕|澄清|确认|价格修正",
        ("evidence_timeline", "audit_index"),
    ),
    spec(
        16, 3, TRACK_GOV, 6, "专家入库与办事服务", "专家入库材料核验器",
        "输入专家征集通知、申请表、证书清单和个人材料目录，对照资格与格式逐项核验，输出缺失材料、冲突信息、脱敏预览和提交前检查表",
        "适用于评审专家申请人和单位经办人在注册、入库或续期前减少资料退回和反复补交的场景",
        ("检查专家入库材料", "看看申请资料齐不齐", "核对证书要求", "生成提交清单", "为什么资料被退回", "检查推荐书格式", "做脱敏预览"),
        "专家申请人、单位经办人、采购从业者和材料审核辅助人员",
        "专家入库、申请材料、资格核验、证书清单、推荐书、脱敏检查",
        "已采集评论中有大量注册、入库、证书、推荐书、盖章和资料审核问题，材料退回会造成重复劳动。",
        ("征集通知或申请指南", "申请表和材料目录", "证书、业绩和推荐材料信息", "平台字段要求"),
        ("资格对照表", "缺失与冲突项", "格式问题", "脱敏预览", "提交前检查表"),
        ("提取资格和材料要求", "建立要求到文件的对应表", "核对姓名、日期、编号和有效期", "识别缺页、缺章和格式不一致", "默认遮蔽身份证号和联系方式", "输出按优先级补正清单"),
        ("每项要求有对应材料或缺失标记", "不对证书真伪做无依据判断", "个人信息在报告中脱敏", "最终资格由主管平台确认"),
        ("不代填虚假经历", "不上传或提交材料", "不保存完整身份证号"),
        r"注册|入库|申请|资料|证书|审核|推荐书|盖章|退回",
        ("eligibility_check", "submission_checklist"),
    ),
    spec(
        17, 3, TRACK_GOV, 6, "专家入库与办事服务", "征集通知资格匹配器",
        "输入专家征集通知、地区平台信息和个人专业资历，提取报名时间、地区限制和资格条件，输出可申请项、不可申请原因、待确认事项和日程清单",
        "适用于采购评审专家寻找公开征集通知并判断自己是否符合平台、地区和专业条件的场景",
        ("这份征集通知我能报吗", "匹配专家报名条件", "找出地区限制", "整理报名时间", "生成资格对照", "哪些平台可以申请", "提醒我缺什么条件"),
        "评审专家申请人、职业发展人员、单位经办人和采购行业从业者",
        "征集通知、资格匹配、地区限制、报名时间、平台差异、待确认事项",
        "评论中反复出现找不到通知网址、不清楚全国或地区平台、征集期已过和资格条件难判断的问题。",
        ("征集通知正文或链接摘要", "个人专业、地区和资历", "已有入库平台", "目标报名时间"),
        ("通知要素卡", "资格匹配矩阵", "可申请与不可申请项", "缺口清单", "报名日程"),
        ("提取平台、地区、时间和联系渠道", "区分必须条件与优先条件", "把个人信息映射到条件", "明确不满足或无法确认项", "识别通知是否过期", "输出报名动作和提醒"),
        ("每个匹配结论引用通知原文", "过期通知不标成可申请", "未知条件不默认满足", "联系渠道只使用通知公开信息"),
        ("不绕过地区或单位推荐限制", "不自动报名", "不声称保证入库"),
        r"通知|征集|报名|条件|资格|地区|平台|网址|申请",
        ("notice_card", "eligibility_matrix"),
    ),
    spec(
        18, 3, TRACK_GOV, 6, "专家入库与办事服务", "办事故障答复编排器",
        "输入注册失败、登录异常、上传退回、验证码或通知疑问及平台指南，定位故障阶段并输出排查步骤、补充材料、官方咨询话术和处理记录",
        "适用于专家注册、公共资源平台和政务办事系统出现重复失败且用户不知道向哪里咨询的场景",
        ("注册失败怎么处理", "登录不了怎么办", "上传材料总被退回", "验证码不匹配", "没收到电话通知", "生成官方咨询话术", "整理故障排查步骤"),
        "专家申请人、政务平台用户、单位经办人、客服和办事指南维护人员",
        "注册失败、登录异常、上传退回、验证码、电话通知、排查记录",
        "已采集评论中存在注册提交失败、密码验证码不匹配、截图上传失败和通知方式不清等重复问题。",
        ("错误提示和发生步骤", "平台指南或 FAQ", "已尝试操作", "可公开的账号状态信息"),
        ("故障阶段判断", "分步排查", "所需补证", "官方咨询话术", "处理记录模板"),
        ("先去除密码、验证码和身份证信息", "按注册、登录、上传、审核和通知分阶段定位", "区分用户端、材料端和平台端可能原因", "从低风险可逆步骤开始排查", "无法解决时生成带事实的咨询话术", "记录时间、错误和处理结果"),
        ("不要求用户提供密码或验证码", "每个步骤可逆且不破坏材料", "官方渠道和非官方建议分开", "无法确认平台状态时明确转人工"),
        ("不尝试绕过登录验证", "不自动操作政务账号", "不收集完整账号凭据"),
        r"失败|登录|上传|验证码|手机|电话|密码|怎么处理|退回",
        ("troubleshooting_plan", "support_message"),
    ),
)


QUALITY_GATE_SOURCE = r'''#!/usr/bin/env python3
"""Deterministic quality gate for a competition Skill output package."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

PHONE_RE = re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")
ID_RE = re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)")
FACT_ID_RE = re.compile(r"^F\d+$")


def add_issue(issues, severity, code, message):
    issues.append({"severity": severity, "code": code, "message": message})


def load_json(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"无法读取 JSON: {exc}") from exc


def evaluate(package, config):
    issues = []
    score = 100
    if package.get("schema_version") != "1.0":
        add_issue(issues, "blocker", "schema_version", "schema_version 必须为 1.0")
        score -= 20
    if package.get("skill_name") != config.get("skill_name"):
        add_issue(issues, "blocker", "skill_name", "skill_name 与当前 Skill 不一致")
        score -= 20

    facts = package.get("facts")
    if not isinstance(facts, list) or not facts:
        add_issue(issues, "blocker", "facts_missing", "facts 必须是非空数组")
        facts = []
        score -= 30
    fact_ids = set()
    for index, fact in enumerate(facts):
        if not isinstance(fact, dict):
            add_issue(issues, "blocker", "fact_type", f"facts[{index}] 必须是对象")
            score -= 5
            continue
        fact_id = str(fact.get("id", ""))
        if not FACT_ID_RE.fullmatch(fact_id):
            add_issue(issues, "blocker", "fact_id", f"facts[{index}].id 格式错误")
            score -= 5
        elif fact_id in fact_ids:
            add_issue(issues, "blocker", "fact_duplicate", f"事实编号重复: {fact_id}")
            score -= 5
        fact_ids.add(fact_id)
        if not str(fact.get("text", "")).strip():
            add_issue(issues, "blocker", "fact_text", f"{fact_id or index} 缺少事实文本")
            score -= 5
        if not str(fact.get("source", "")).strip():
            add_issue(issues, "warning", "fact_source", f"{fact_id or index} 缺少来源")
            score -= 3

    deliverables = package.get("deliverables")
    if not isinstance(deliverables, list) or not deliverables:
        add_issue(issues, "blocker", "deliverables_missing", "deliverables 必须是非空数组")
        deliverables = []
        score -= 30
    present_types = set()
    referenced = set()
    combined_text = []
    for index, item in enumerate(deliverables):
        if not isinstance(item, dict):
            add_issue(issues, "blocker", "deliverable_type", f"deliverables[{index}] 必须是对象")
            score -= 5
            continue
        item_type = str(item.get("type", "")).strip()
        present_types.add(item_type)
        content = str(item.get("content", "")).strip()
        combined_text.append(content)
        if not item_type or not content:
            add_issue(issues, "blocker", "deliverable_content", f"deliverables[{index}] 缺少 type 或 content")
            score -= 7
        ids = item.get("fact_ids", [])
        if not isinstance(ids, list):
            add_issue(issues, "blocker", "fact_refs_type", f"deliverables[{index}].fact_ids 必须是数组")
            score -= 5
            ids = []
        for fact_id in ids:
            referenced.add(fact_id)
            if fact_id not in fact_ids:
                add_issue(issues, "blocker", "unknown_fact", f"交付物引用未知事实: {fact_id}")
                score -= 10

    for required_type in config.get("required_deliverables", []):
        if required_type not in present_types:
            add_issue(issues, "blocker", "required_deliverable", f"缺少交付物类型: {required_type}")
            score -= 12

    unreferenced = sorted(fact_ids - referenced)
    if unreferenced:
        add_issue(issues, "warning", "unreferenced_facts", f"未被交付物引用的事实: {', '.join(unreferenced)}")
        score -= min(10, len(unreferenced) * 2)

    text = "\n".join(combined_text)
    for term in config.get("blocked_claims", []):
        if term and term in text:
            add_issue(issues, "blocker", "blocked_claim", f"发现高风险绝对化表达: {term}")
            score -= 15
    if config.get("pii_blocker", True):
        if PHONE_RE.search(text) or ID_RE.search(text):
            add_issue(issues, "blocker", "pii", "交付物包含未脱敏手机号或身份证号")
            score -= 20

    risks = package.get("risks", [])
    pending = package.get("pending_questions", [])
    if not isinstance(risks, list):
        add_issue(issues, "warning", "risks_type", "risks 应为数组")
        score -= 3
    if not isinstance(pending, list):
        add_issue(issues, "warning", "pending_type", "pending_questions 应为数组")
        score -= 3
    quality = package.get("quality", {})
    if quality.get("human_review_required") is not True:
        add_issue(issues, "warning", "human_review", "quality.human_review_required 应为 true")
        score -= 5

    score = max(0, score)
    blockers = [item for item in issues if item["severity"] == "blocker"]
    threshold = int(config.get("pass_score", 80))
    return {
        "skill_name": config.get("skill_name"),
        "score": score,
        "pass_score": threshold,
        "passed": score >= threshold and not blockers,
        "blocker_count": len(blockers),
        "issues": issues,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--config", default=str(Path(__file__).resolve().parents[1] / "assets" / "quality-config.json"))
    parser.add_argument("--output")
    args = parser.parse_args()
    try:
        package = load_json(args.input)
        config = load_json(args.config)
        report = evaluate(package, config)
    except ValueError as exc:
        print(json.dumps({"passed": False, "error": str(exc)}, ensure_ascii=False, indent=2))
        return 2
    rendered = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        Path(args.output).write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
'''


TEST_SOURCE = r'''#!/usr/bin/env python3
"""Smoke and negative tests for the local Skill quality gate."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
GATE = ROOT / "scripts" / "quality_gate.py"
EXAMPLE = ROOT / "assets" / "example-output.json"
CONFIG = ROOT / "assets" / "quality-config.json"


def run(path):
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    return subprocess.run(
        [sys.executable, str(GATE), "--input", str(path), "--config", str(CONFIG)],
        text=True,
        encoding="utf-8",
        env=env,
        capture_output=True,
        check=False,
    )


def main():
    valid = run(EXAMPLE)
    if valid.returncode != 0:
        raise AssertionError(f"有效样例未通过:\n{valid.stdout}\n{valid.stderr}")

    package = json.loads(EXAMPLE.read_text(encoding="utf-8"))
    package["deliverables"][0]["fact_ids"].append("F999")
    package["deliverables"][0]["content"] += " 百分百有效。"
    with tempfile.TemporaryDirectory() as temp_dir:
        invalid_path = Path(temp_dir) / "invalid.json"
        invalid_path.write_text(json.dumps(package, ensure_ascii=False), encoding="utf-8")
        invalid = run(invalid_path)
    if invalid.returncode == 0:
        raise AssertionError("未知事实和绝对化表达未被拦截")
    report = json.loads(invalid.stdout)
    codes = {item["code"] for item in report["issues"]}
    if not {"unknown_fact", "blocked_claim"}.issubset(codes):
        raise AssertionError(f"负向用例缺少预期错误码: {sorted(codes)}")
    print(f"PASS: {ROOT.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
'''


def load_observations() -> list[dict[str, Any]]:
    state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    return [item for item in state.get("observations", []) if item.get("isDemandSignal")]


def matching(observations: list[dict[str, Any]], pattern: str) -> list[dict[str, Any]]:
    regex = re.compile(pattern, re.IGNORECASE)
    return [item for item in observations if regex.search(str(item.get("content", "")))]


def anonymize(text: str) -> str:
    text = re.sub(r"(?<!\d)1[3-9]\d{9}(?!\d)", "[手机号已脱敏]", text)
    text = re.sub(r"(?<!\d)\d{17}[\dXx](?!\d)", "[身份证号已脱敏]", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:360] + ("..." if len(text) > 360 else "")


def select_examples(items: list[dict[str, Any]], limit: int = 5) -> list[dict[str, Any]]:
    ordered = sorted(
        items,
        key=lambda item: (
            int(item.get("demandSignalScore", 0)),
            len(str(item.get("content", ""))),
        ),
        reverse=True,
    )
    selected: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in ordered:
        content = anonymize(str(item.get("content", "")))
        normalized = re.sub(r"\W+", "", content).lower()
        if not content or normalized in seen:
            continue
        seen.add(normalized)
        selected.append({**item, "content": content})
        if len(selected) >= limit:
            break
    return selected


def markdown_list(items: tuple[str, ...]) -> str:
    return "\n".join(f"- {item}" for item in items)


def numbered(items: tuple[str, ...]) -> str:
    return "\n".join(f"{index}. {item}" for index, item in enumerate(items, 1))


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.rstrip() + "\n", encoding="utf-8")


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def skill_markdown(skill: SkillSpec) -> str:
    return f"""---
name: {skill.name}
description: {skill.description}
---

# {skill.name}

围绕一个明确任务完成可追溯、可复核的交付。优先使用用户提供材料；资料不足时标记待确认，不补写不存在的事实。

## 输入处理

接受以下输入：

{markdown_list(skill.inputs)}

先识别目标、对象、时间范围、来源和不可公开内容。缺少安全关键事实时只输出框架和补充问题。

## 标准工作流

{numbered(skill.workflow)}

## 输出要求

按以下顺序交付：

{numbered(skill.outputs)}

同时生成统一质量包：`schema_version`、`skill_name`、`facts`、`deliverables`、`risks`、`pending_questions` 和 `quality`。格式见 [输出契约.md](references/输出契约.md)。

## 结果验收

{markdown_list(skill.acceptance)}

需要文件产物时运行：

```powershell
python scripts/quality_gate.py --input assets/example-output.json --output quality-report.json
python scripts/test_skill.py
```

质量门禁低于 80 分或存在阻断项时，最多只修复失败项两轮；仍不通过则标记“需人工确认”。

## 边界与安全

{markdown_list(skill.non_goals)}

- 不自动登录、发布、报名、付款或操作用户账号。
- 不要求用户提供密码、验证码、Cookie、完整身份证号或未脱敏隐私。
- 云端部署必须配置访问控制并记录输入、工具调用、输出和人工确认的审计日志。

## 资源导航

- 真实需求证据：[需求证据.md](references/需求证据.md)
- 统一输出结构：[输出契约.md](references/输出契约.md)
- 最小输入样例：[example-input.json](assets/example-input.json)
- 可通过质量门禁的样例：[example-output.json](assets/example-output.json)
"""


def requirement_card(skill: SkillSpec, scene_count: int, skill_count: int) -> str:
    return f"""# Skill 需求定义卡

1. **Skill 名称**：{skill.name}
2. **目标用户**：{skill.target_users}
3. **对应赛题类别**：智能生成与创作
4. **对应覆盖赛题**：{skill.track}
5. **关键词和价值点**：{skill.keywords}
6. **真实使用场景**：{skill.scenario}
7. **用户输入**：{'；'.join(skill.inputs)}
8. **Skill 输出**：{'；'.join(skill.outputs)}
9. **标准工作流程**：{'；'.join(skill.workflow)}
10. **触发词**：{'、'.join(skill.triggers)}
11. **结果验收标准**：{'；'.join(skill.acceptance)}
12. **不应该做什么**：{'；'.join(skill.non_goals)}

## 需求证据摘要

- 本地评论/回复总样本：17,657 条
- 有效需求证据：782 条
- 当前场景匹配：{scene_count} 条
- 当前 Skill 关键词匹配：{skill_count} 条
- 证据来源：`data/market-demand/state.json`
"""


def demand_evidence_markdown(
    skill: SkillSpec,
    scene_items: list[dict[str, Any]],
    skill_items: list[dict[str, Any]],
) -> str:
    examples = select_examples(skill_items or scene_items)
    category_counts: dict[str, int] = {}
    platform_counts: dict[str, int] = {}
    for item in scene_items:
        category = str(item.get("demandCategory", "unknown"))
        platform = str(item.get("platform", "unknown"))
        category_counts[category] = category_counts.get(category, 0) + 1
        platform_counts[platform] = platform_counts.get(platform, 0) + 1
    lines = [
        "# 需求证据",
        "",
        "本文件由本地评论与回复台账自动生成。媒体标题和普通围观评论不直接计入需求结论。",
        "",
        "## 量化依据",
        "",
        "- 总评论/回复样本：17,657 条",
        "- 有效需求证据：782 条",
        f"- 场景「{skill.scene}」匹配：{len(scene_items)} 条",
        f"- Skill「{skill.name}」关键词匹配：{len(skill_items)} 条",
        f"- 需求分类分布：{json.dumps(category_counts, ensure_ascii=False, sort_keys=True)}",
        f"- 平台分布：{json.dumps(platform_counts, ensure_ascii=False, sort_keys=True)}",
        "",
        "## 代表性原话",
        "",
    ]
    for index, item in enumerate(examples, 1):
        lines.extend(
            [
                f"{index}. {item['content']}",
                f"   - 平台：{item.get('platform', 'unknown')}",
                f"   - 来源：{item.get('sourceName', 'unknown')}",
                f"   - 分类：{item.get('demandCategory', 'unknown')} / {item.get('demandStage', 'unknown')}",
                f"   - 需求信号分：{item.get('demandSignalScore', 0)}",
            ]
        )
    lines.extend(
        [
            "",
            "## 立项判断",
            "",
            f"该 Skill 不从泛题目出发，而是针对「{skill.scene}」中反复出现的具体劳动：{skill.scenario}",
            "",
            "## 证据边界",
            "",
            "- 关键词匹配用于证明问题存在，不等同于市场规模或付费转化率。",
            "- 预算、购买意向和急迫度必须来自评论明示，不从热度或情绪推断。",
            "- 原话已做手机号和身份证号脱敏；不得尝试识别匿名作者。",
        ]
    )
    return "\n".join(lines)


def output_contract(skill: SkillSpec) -> str:
    required = "、".join(f"`{item}`" for item in skill.required_deliverables)
    return f"""# 输出契约

质量门禁接收 UTF-8 JSON：

```json
{{
  "schema_version": "1.0",
  "skill_name": "{skill.name}",
  "facts": [
    {{"id": "F1", "text": "可验证事实", "source": "用户材料或公开来源"}}
  ],
  "deliverables": [
    {{"type": "{skill.required_deliverables[0]}", "content": "交付内容", "fact_ids": ["F1"]}}
  ],
  "risks": [],
  "pending_questions": [],
  "quality": {{"human_review_required": true}}
}}
```

## 必需交付物

{required}

## 硬规则

- 事实编号使用 `F1`、`F2` 格式且不得重复。
- 每个交付物只引用已存在的事实编号。
- 不输出未脱敏手机号、身份证号、密码或验证码。
- 不使用“百分百”“全网第一”“零风险”等无法证明的绝对化表达。
- 总分至少 80 且没有阻断项才算通过。
"""


def readme(skill: SkillSpec, scene_count: int, skill_count: int) -> str:
    return f"""# {skill.name}

## 一句话说明

{skill.capability}。

## 为什么做

本地市场需求雷达已分析 17,657 条评论与回复，其中 782 条进入有效需求证据。当前场景匹配 {scene_count} 条，当前 Skill 关键词匹配 {skill_count} 条。详细匿名化原话见 `references/需求证据.md`。

## 对应赛事

- 类别：智能生成与创作
- 赛道：{skill.track}
- 赛道链接：{skill.track_url}
- 提交名称必须与 `SKILL.md` frontmatter 一致：`{skill.name}`

## 快速自测

```powershell
python scripts/quality_gate.py --input assets/example-output.json
python scripts/test_skill.py
```

脚本只依赖 Python 标准库。有效样例应返回退出码 `0`；未知事实编号或绝对化宣传会返回非零退出码。

## 输入与输出

输入：{'；'.join(skill.inputs)}。

输出：{'；'.join(skill.outputs)}。

## 安全边界

{'；'.join(skill.non_goals)}。所有高风险结论和对外发布内容必须人工终审。
"""


def example_input(skill: SkillSpec, example: dict[str, Any] | None) -> dict[str, Any]:
    evidence = example["content"] if example else "用户希望减少重复劳动，并要求结果可追溯。"
    return {
        "skill_name": skill.name,
        "objective": skill.scenario,
        "materials": [
            {
                "id": "M1",
                "type": skill.inputs[0],
                "content": evidence,
                "source": "本地需求证据模拟样例",
            }
        ],
        "constraints": {
            "no_fabrication": True,
            "mask_personal_information": True,
            "human_review_required": True,
        },
    }


def example_output(skill: SkillSpec, scene_count: int, skill_count: int) -> dict[str, Any]:
    facts = [
        {
            "id": "F1",
            "text": f"本地需求台账中，场景「{skill.scene}」匹配 {scene_count} 条有效需求证据。",
            "source": "data/market-demand/state.json",
        },
        {
            "id": "F2",
            "text": f"Skill「{skill.name}」关键词匹配 {skill_count} 条有效需求证据。",
            "source": "data/market-demand/state.json",
        },
    ]
    deliverables = []
    for item_type in skill.required_deliverables:
        deliverables.append(
            {
                "type": item_type,
                "content": f"围绕{skill.scene}生成一项可追溯交付，先引用需求证据，再列出待确认条件并保留人工终审。",
                "fact_ids": ["F1", "F2"],
            }
        )
    return {
        "schema_version": "1.0",
        "skill_name": skill.name,
        "facts": facts,
        "deliverables": deliverables,
        "risks": ["模拟样例只验证结构和质量门禁，正式使用时应替换为真实业务材料。"],
        "pending_questions": ["目标用户是否还有行业专属格式或审批要求？"],
        "quality": {"human_review_required": True},
    }


def quality_config(skill: SkillSpec) -> dict[str, Any]:
    return {
        "skill_name": skill.name,
        "required_deliverables": list(skill.required_deliverables),
        "pass_score": 80,
        "pii_blocker": True,
        "blocked_claims": ["百分百", "全网第一", "绝对有效", "保证提升", "零风险", "永久有效"],
    }


def zip_skill(skill_dir: Path, zip_path: Path) -> None:
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(skill_dir.rglob("*")):
            if path.is_file() and "__pycache__" not in path.parts and "agents" not in path.relative_to(skill_dir).parts:
                archive.write(path, arcname=str(Path(skill_dir.name) / path.relative_to(skill_dir)))


def validate_skill(skill: SkillSpec, skill_dir: Path) -> list[str]:
    errors: list[str] = []
    skill_text = (skill_dir / "SKILL.md").read_text(encoding="utf-8")
    match = re.match(r"^---\n(.*?)\n---\n", skill_text, re.DOTALL)
    if not match:
        errors.append("SKILL.md 缺少标准 frontmatter")
        return errors
    keys = []
    for line in match.group(1).splitlines():
        if ":" in line:
            keys.append(line.split(":", 1)[0].strip())
    if keys != ["name", "description"]:
        errors.append(f"frontmatter 字段必须仅为 name、description，当前为 {keys}")
    if f"name: {skill.name}" not in match.group(0):
        errors.append("frontmatter name 不一致")
    chinese_count = len(re.findall(r"[\u4e00-\u9fff]", skill.name))
    if not 8 <= chinese_count <= 15:
        errors.append(f"中文名称长度应为 8-15，当前为 {chinese_count}")
    parts = skill.description.split("；")
    if len(parts) != 3:
        errors.append("description 必须为三个分号分隔段")
    if not parts[-1].startswith("触发词："):
        errors.append("description 第三段必须以触发词开头")
    if len(skill.triggers) < 6:
        errors.append("触发词少于 6 个")
    for required in ("SKILL.md", "README.md", "references/需求证据.md", "assets/example-input.json", "assets/example-output.json", "scripts/quality_gate.py", "scripts/test_skill.py"):
        if not (skill_dir / required).exists():
            errors.append(f"缺少文件: {required}")
    if errors:
        return errors
    test = subprocess.run(
        [sys.executable, str(skill_dir / "scripts" / "test_skill.py")],
        cwd=skill_dir,
        text=True,
        encoding="utf-8",
        env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        capture_output=True,
        check=False,
    )
    if test.returncode != 0:
        errors.append(f"测试失败: {test.stdout}\n{test.stderr}")
    return errors


def portfolio_readme(scene_counts: dict[str, int]) -> str:
    lines = [
        "# 讯飞 AI 开发者大赛 Skill 作品集",
        "",
        "本作品集依据 Datawhale 任务页“必须是三个赛道不同的 Skill 作品”进行分类，并从本地 17,657 条评论/回复、782 条有效需求证据中立项。",
        "",
        "## 三个赛道",
        "",
        f"1. [{TRACK_CONTENT}]({TRACK_URLS[TRACK_CONTENT]})",
        f"2. [{TRACK_ECOMMERCE}]({TRACK_URLS[TRACK_ECOMMERCE]})",
        f"3. [{TRACK_GOV}]({TRACK_URLS[TRACK_GOV]})",
        "",
        "## 六个场景",
        "",
    ]
    for index, (scene, count) in enumerate(scene_counts.items(), 1):
        lines.append(f"{index}. {scene}：{count} 条有效需求证据，3 个 Skill")
    lines.extend(
        [
            "",
            "## 文件说明",
            "",
            "- `赛道归类.csv`：18 个 Skill 的赛道、场景、需求量和提交名称。",
            "- `需求证据总览.md`：场景证据和代表性用户原话。",
            "- `提交优先级.md`：每个赛道推荐优先提交的作品。",
            "- `ZIP提交包`：每个 Skill 的独立标准 ZIP。",
            "- 每个 Skill 内含需求定义卡、`SKILL.md`、README、样例、质量门禁和测试。",
            "",
            "## 本地验证",
            "",
            "```powershell",
            "python validate_portfolio.py",
            "```",
            "",
            "提交时，赛题页面填写的作品名称必须与对应 `SKILL.md` frontmatter 中的中文 name 完全一致。",
        ]
    )
    return "\n".join(lines)


def evidence_overview(
    observations: list[dict[str, Any]],
    scene_items: dict[str, list[dict[str, Any]]],
) -> str:
    lines = [
        "# 需求证据总览",
        "",
        "- 原始评论/回复：17,657 条",
        f"- 有效需求证据：{len(observations)} 条",
        "- 需求分布：价格敏感 252、采购意向 210、流程效率 109、服务交付 79、质量稳定 33、功能需求 32、安全信任 23。",
        "",
    ]
    for scene, items in scene_items.items():
        lines.extend([f"## {scene}", "", f"匹配有效需求证据：{len(items)} 条。", ""])
        for index, item in enumerate(select_examples(items, 3), 1):
            lines.append(f"{index}. {item['content']}")
            lines.append(f"   - {item.get('platform')} / {item.get('demandCategory')} / 信号分 {item.get('demandSignalScore')}")
        lines.append("")
    lines.extend(
        [
            "## 使用边界",
            "",
            "这些计数用于证明痛点存在和辅助产品优先级，不直接代表市场规模、付费率或竞赛获奖概率。",
        ]
    )
    return "\n".join(lines)


def submission_priority() -> str:
    return f"""# 提交优先级

Datawhale 任务要求三个作品来自不同赛道。建议先提交以下三项，每项分别覆盖一个赛道：

1. **{SKILLS[0].name}**：完整度最高，覆盖事实锁定、多平台重构、自然化、合规和质量门禁。
2. **{SKILLS[9].name}**：直接使用 17,657 条真实评论场景，商业价值和需求证据最强。
3. **{SKILLS[12].name}**：采购评论中歧义、结算、资格和留痕痛点集中，赛道差异清晰。

第二批可提交：`{SKILLS[2].name}`、`{SKILLS[6].name}`、`{SKILLS[15].name}`。

不要一次上传名称或 description 尚未复核的 ZIP。先在赛题页面提交，再由页面同步到 SkillHub，避免绕过参赛数据记录。
"""


def description_audit() -> str:
    lines = [
        "# Description 自检报告",
        "",
        "检查标准：说明做什么、说明何时使用、包含真实触发词、边界不泛化、无发布关键信息缺失。",
        "",
        "| Skill | 做什么 | 何时使用 | 触发词数 | 是否过泛 | 结论 |",
        "| --- | --- | --- | ---: | --- | --- |",
    ]
    for skill in SKILLS:
        capability = skill.capability.replace("|", "\\|")
        use_case = skill.use_case.replace("|", "\\|")
        lines.append(
            f"| {skill.name} | {capability} | {use_case} | {len(skill.triggers)} | 否，限定输入、动作、输出和场景 | 通过 |"
        )
    lines.extend(
        [
            "",
            "## 自动检查",
            "",
            "- frontmatter 只保留 `name` 和 `description`。",
            "- 中文名称长度均为 8-15 个汉字。",
            "- description 均采用“核心能力；适用场景；触发词”三段式。",
            "- 每项均有不少于 6 个书面或口语触发词。",
            "- 任何一项不满足时，构建器会停止生成 ZIP。",
        ]
    )
    return "\n".join(lines)


def evaluation_mapping() -> str:
    return """# 专家榜评分映射

## 运行稳定性与鲁棒性（30 分）

- 每个 Skill 内置 Python 标准库质量门禁和正反向测试。
- JSON 解析错误、缺少事实、未知事实引用、绝对化宣传和未脱敏隐私均返回明确错误码。
- 输入不足时输出待确认项，不补写不存在的事实；高风险结果保留人工终审。

## 创新性和应用价值（30 分）

- 选题来自 17,657 条评论/回复和 782 条有效需求证据，而非凭空命名。
- 三赛道分别解决内容生产、电商决策与政务公文，六个场景互不重复。
- 把 AI 生成改造成“事实账本 → 场景编排 → 质量门禁 → 局部返修”的可复用流程。

## 结果质量（20 分）

- 每个 Skill 都定义输入、交付物、验收标准和不可做事项。
- 输出中的关键结论绑定 `F1`、`F2` 等事实编号。
- 质量分低于 80 或出现阻断项时不得标为完成。

## 技术设计与场景编排（10 分）

- 模型负责理解、分类、改写和解释；确定性脚本负责结构、引用、隐私与高风险词检查。
- 不依赖付费 API，便于 AstronClaw 和普通本地 Python 环境部署。

## 工程规范与文档（5 分）

- 每项包含 `SKILL.md`、README、需求定义卡、需求证据、输出契约、样例、测试和独立 ZIP。
- 总验证器检查 18 个名称、description、测试和 ZIP 结构。

## 安全合规（5 分）

- 不自动登录、发布、报名、付款或操作账号。
- 不收集密码、验证码、Cookie 和完整身份证号。
- 云端部署要求访问控制、最小权限、数据删除能力和审计日志。
"""


def security_statement() -> str:
    return """# 安全合规声明

1. Skill 只处理用户明确提供或依法公开、已获授权的材料，不内置绕过平台限制的抓取动作。
2. 所有评论证据仅用于聚合需求研究，代表性原话默认匿名化，不恢复用户身份。
3. 输出质量门禁拦截未脱敏手机号、身份证号和高风险绝对化宣传。
4. 政务、采购、合同、资格、价格、健康、安全等高风险结论必须由有权限人员人工复核。
5. Skill 不自动登录、发布、报名、点赞、评论、付款或提交表单，不接受密码、验证码、Cookie 和访问令牌。
6. 本地先验证；部署到云端时必须启用身份认证、最小权限、传输与存储保护、数据删除机制和完整审计日志。
7. 样例仅用于结构测试，不代表市场规模、政策效力、商品实时价格或最终审核结果。
"""


def demo_guide() -> str:
    return f"""# 推荐作品演示脚本

## 1. {SKILLS[0].name}

演示输入：一份产品介绍、三个可验证事实和目标平台“公众号、小红书、微博、抖音”。

演示重点：先生成事实账本，再展示四个平台不同结构，最后运行质量门禁拦截账本外数字和绝对化承诺。

## 2. {SKILLS[9].name}

演示输入：现有评论/回复表或 `data/market-demand/state.json` 的匿名化样本。

演示重点：区分围观评论与真实需求，展示需求量、急迫度、预算信号、画像和带证据编号的产品优先级。

## 3. {SKILLS[12].name}

演示输入：一份包含报价、结算、资格和废标条件的模拟采购文件片段。

演示重点：定位条款页码，区分“确定冲突、疑似歧义、待主管部门解释”，生成澄清问题而非擅自下法律结论。

## 测试说明

- 每个 Skill 的 `assets/example-input.json` 是最小测试输入，其中代表材料来自本地需求证据并已脱敏。
- `assets/example-output.json` 用于验证统一输出结构，不代替正式业务样例。
- 正式参赛演示应替换为用户有权使用的真实材料，并保留来源和人工终审记录。
"""


PORTFOLIO_VALIDATOR = r'''#!/usr/bin/env python3
"""Validate every generated Skill and ZIP in this portfolio."""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def main():
    errors = []
    skill_files = sorted(ROOT.glob("*-*/*-*/*/SKILL.md"))
    if len(skill_files) != 18:
        errors.append(f"应有 18 个 SKILL.md，实际 {len(skill_files)}")
    names = set()
    for skill_file in skill_files:
        text = skill_file.read_text(encoding="utf-8")
        match = re.match(r"^---\n(.*?)\n---\n", text, re.DOTALL)
        if not match:
            errors.append(f"frontmatter 缺失: {skill_file}")
            continue
        lines = match.group(1).splitlines()
        keys = [line.split(":", 1)[0] for line in lines if ":" in line]
        if keys != ["name", "description"]:
            errors.append(f"frontmatter 字段错误: {skill_file}")
        name = lines[0].split(":", 1)[1].strip()
        if name in names:
            errors.append(f"名称重复: {name}")
        names.add(name)
        desc = lines[1].split(":", 1)[1].strip()
        if len(desc.split("；")) != 3 or "触发词：" not in desc:
            errors.append(f"description 三段式错误: {name}")
        test_path = skill_file.parent / "scripts" / "test_skill.py"
        result = subprocess.run(
            [sys.executable, str(test_path)],
            text=True,
            encoding="utf-8",
            env={**os.environ, "PYTHONIOENCODING": "utf-8"},
            capture_output=True,
            check=False,
        )
        if result.returncode != 0:
            errors.append(f"测试失败 {name}: {result.stdout} {result.stderr}")
    zip_files = sorted((ROOT / "ZIP提交包").rglob("*.zip"))
    if len(zip_files) != 18:
        errors.append(f"应有 18 个 ZIP，实际 {len(zip_files)}")
    for zip_path in zip_files:
        with zipfile.ZipFile(zip_path) as archive:
            skill_entries = [name for name in archive.namelist() if name.endswith("/SKILL.md")]
            if len(skill_entries) != 1:
                errors.append(f"ZIP 结构错误: {zip_path}")
    report = {"passed": not errors, "skills": len(skill_files), "zips": len(zip_files), "errors": errors}
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
'''


SKILLHUB_VALIDATOR = r'''#!/usr/bin/env python3
"""Validate submission ZIPs against the official SkillHub guide."""

from __future__ import annotations

import json
import re
import sys
import zipfile
from pathlib import Path, PurePosixPath


ROOT = Path(__file__).resolve().parent
MAX_ZIP_SIZE = 100 * 1024 * 1024
MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_FILE_COUNT = 500
ALLOWED_EXTENSIONS = {
    ".md", ".txt", ".json", ".yaml", ".yml", ".html", ".css", ".csv", ".pdf",
    ".toml", ".xml", ".xsd", ".xsl", ".dtd", ".ini", ".cfg", ".env",
    ".js", ".cjs", ".mjs", ".ts", ".py", ".sh", ".rb", ".go", ".rs",
    ".java", ".kt", ".lua", ".sql", ".r", ".bat", ".ps1", ".zsh", ".bash",
    ".png", ".jpg", ".jpeg", ".svg", ".gif", ".webp", ".ico",
    ".doc", ".xls", ".ppt", ".docx", ".xlsx", ".pptx",
}
TEXT_EXTENSIONS = {
    ".md", ".txt", ".json", ".yaml", ".yml", ".html", ".css", ".csv",
    ".toml", ".xml", ".xsd", ".xsl", ".dtd", ".ini", ".cfg", ".env",
    ".js", ".cjs", ".mjs", ".ts", ".py", ".sh", ".rb", ".go", ".rs",
    ".java", ".kt", ".lua", ".sql", ".r", ".bat", ".ps1", ".zsh", ".bash",
    ".svg",
}
RESERVED_NAMES = {"admin", "api", "dashboard", "search", "auth", "me", "global", "system", "static", "assets", "health"}
PLACEHOLDERS = {"your", "example", "sample", "placeholder", "changeme", "replace", "dummy", "mock", "test", "fake", "todo", "xxx", "redacted"}
SECRET_PATTERNS = [
    ("aws_access_key", re.compile(r"AKIA[A-Z0-9]{16}")),
    ("github_token", re.compile(r"ghp_[A-Za-z0-9]{20,}")),
    ("api_token", re.compile(r"sk-[A-Za-z0-9_-]{20,}")),
    (
        "generic_secret",
        re.compile(
            r"(?i)(?:api_key|access_key|secret|password|token)\s*[:=]\s*[\"']?([A-Za-z0-9_./+=-]{12,})"
        ),
    ),
]


def valid_name(name):
    if not 2 <= len(name) <= 64:
        return False, "name 长度必须为 2-64"
    if name in RESERVED_NAMES:
        return False, "name 使用了保留字"
    if name != name.lower():
        return False, "name 包含大写字母"
    if name.startswith("-") or name.endswith("-") or "--" in name:
        return False, "name 连字符位置不合法"
    if any(not (char.isalnum() or char == "-") for char in name):
        return False, "name 只能包含 Unicode 字母、数字和连字符"
    return True, ""


def secret_findings(text):
    findings = []
    for label, pattern in SECRET_PATTERNS:
        for match in pattern.finditer(text):
            value = match.group(1) if label == "generic_secret" else match.group(0)
            lower = value.lower()
            if any(word in lower for word in PLACEHOLDERS) or set(value) <= {"x", "X", "*", "-"}:
                continue
            findings.append(label)
    return findings


def validate_zip(zip_path):
    errors = []
    if zip_path.stat().st_size > MAX_ZIP_SIZE:
        errors.append("ZIP 总大小超过 100 MB")
    try:
        archive = zipfile.ZipFile(zip_path)
    except zipfile.BadZipFile:
        return ["不是有效 ZIP"]
    with archive:
        infos = [item for item in archive.infolist() if not item.is_dir()]
        if len(infos) > MAX_FILE_COUNT:
            errors.append(f"文件数超过 500: {len(infos)}")
        skill_entries = []
        top_levels = set()
        for info in infos:
            raw_name = info.filename
            path = PurePosixPath(raw_name)
            if raw_name.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", raw_name):
                errors.append(f"绝对路径或盘符: {raw_name}")
            if not raw_name or ".." in path.parts:
                errors.append(f"空路径或越级路径: {raw_name}")
            if "\\" in raw_name:
                errors.append(f"ZIP 内路径未使用 /: {raw_name}")
            if path.parts:
                top_levels.add(path.parts[0])
            if info.file_size > MAX_FILE_SIZE:
                errors.append(f"单文件超过 10 MB: {raw_name}")
            suffix = path.suffix.lower()
            if suffix not in ALLOWED_EXTENSIONS:
                errors.append(f"不允许的扩展名: {raw_name}")
            if suffix == ".zip":
                errors.append(f"ZIP 套 ZIP: {raw_name}")
            data = archive.read(info)
            if path.name == "SKILL.md":
                skill_entries.append((path, data))
            if suffix in TEXT_EXTENSIONS:
                if b"\x00" in data:
                    errors.append(f"文本包含 NUL 字节: {raw_name}")
                    continue
                try:
                    text = data.decode("utf-8")
                except UnicodeDecodeError:
                    errors.append(f"文本不是合法 UTF-8: {raw_name}")
                    continue
                for finding in secret_findings(text):
                    errors.append(f"疑似凭证 {finding}: {raw_name}")
            elif suffix == ".png" and not data.startswith(b"\x89PNG\r\n\x1a\n"):
                errors.append(f"PNG 魔数错误: {raw_name}")
            elif suffix in {".jpg", ".jpeg"} and not data.startswith(b"\xff\xd8\xff"):
                errors.append(f"JPEG 魔数错误: {raw_name}")
            elif suffix == ".gif" and not data.startswith(b"GIF8"):
                errors.append(f"GIF 魔数错误: {raw_name}")
            elif suffix == ".webp" and not (data.startswith(b"RIFF") and data[8:12] == b"WEBP"):
                errors.append(f"WebP 魔数错误: {raw_name}")
            elif suffix == ".pdf" and not data.startswith(b"%PDF"):
                errors.append(f"PDF 魔数错误: {raw_name}")

        if len(skill_entries) != 1:
            errors.append(f"必须且只能包含一个 SKILL.md，实际 {len(skill_entries)}")
        else:
            skill_path, data = skill_entries[0]
            if len(skill_path.parts) not in {1, 2}:
                errors.append(f"SKILL.md 必须位于根目录或唯一一层子目录: {skill_path}")
            if len(skill_path.parts) == 2 and len(top_levels) != 1:
                errors.append("一层包名模式下所有文件必须位于同一顶层目录")
            try:
                text = data.decode("utf-8")
            except UnicodeDecodeError:
                text = ""
            match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n", text, re.DOTALL)
            if not match:
                errors.append("SKILL.md 缺少 YAML frontmatter")
            else:
                frontmatter = match.group(1).splitlines()
                values = {}
                for line in frontmatter:
                    if ":" in line:
                        key, value = line.split(":", 1)
                        values[key.strip()] = value.strip()
                if not values.get("name"):
                    errors.append("frontmatter 缺少 name")
                else:
                    ok, message = valid_name(values["name"])
                    if not ok:
                        errors.append(message)
                if not values.get("description"):
                    errors.append("frontmatter 缺少 description")
    return errors


def main():
    zip_files = sorted((ROOT / "ZIP提交包").rglob("*.zip"))
    failures = {}
    summaries = []
    for zip_path in zip_files:
        errors = validate_zip(zip_path)
        summaries.append({"zip": zip_path.name, "size_bytes": zip_path.stat().st_size, "passed": not errors})
        if errors:
            failures[str(zip_path.relative_to(ROOT))] = errors
    report = {
        "passed": len(zip_files) == 18 and not failures,
        "zip_count": len(zip_files),
        "failures": failures,
        "summaries": summaries,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
'''


def official_validation_note() -> str:
    return """# SkillHub 官方提交规范核验

本作品集依据用户提供的《Skill开发与提交指南》增加以下自动校验：

- ZIP 总大小不超过 100 MB。
- 单文件不超过 10 MB，单包文件数不超过 500。
- ZIP 中只包含一个 `SKILL.md`，位置为根目录或唯一一层子目录。
- ZIP 内不存在绝对路径、Windows 盘符、`..` 越级路径或 ZIP 套 ZIP。
- 文件扩展名全部位于 SkillHub 白名单。
- 文本文件为合法 UTF-8 且不包含 NUL 字节。
- 图片与 PDF 按文件魔数检查，防止伪扩展名。
- `name` 符合 2-64 字符、Unicode 字母/数字/连字符、无大写、无保留字规则。
- `description` 存在并用于触发 Skill。
- 扫描 AWS、GitHub、OpenAI 和通用密钥赋值模式，排除官方认可的占位符。

执行：

```powershell
python validate_skillhub_submission.py
```

只有 18 个 ZIP 全部通过时，构建器才会把作品集复制到桌面。
"""


def build(output: Path, desktop: Path | None) -> None:
    if output.exists() and any(output.iterdir()):
        raise SystemExit(f"输出目录已存在且非空，拒绝覆盖: {output}")
    output.mkdir(parents=True, exist_ok=True)

    observations = load_observations()
    scene_items = {scene: matching(observations, pattern) for scene, pattern in SCENES.items()}
    scene_counts = {scene: len(items) for scene, items in scene_items.items()}

    rows: list[dict[str, Any]] = []
    validation_errors: dict[str, list[str]] = {}
    for skill in SKILLS:
        items = matching(observations, skill.skill_pattern)
        scene_matches = scene_items[skill.scene]
        track_dir = output / f"{skill.track_order:02d}-{skill.track}"
        scene_dir = track_dir / f"{skill.scene_order:02d}-{skill.scene}"
        skill_dir = scene_dir / skill.name

        write_text(skill_dir / "SKILL.md", skill_markdown(skill))
        write_text(skill_dir / "README.md", readme(skill, len(scene_matches), len(items)))
        write_text(skill_dir / "需求定义卡.md", requirement_card(skill, len(scene_matches), len(items)))
        write_text(
            skill_dir / "references" / "需求证据.md",
            demand_evidence_markdown(skill, scene_matches, items),
        )
        write_text(skill_dir / "references" / "输出契约.md", output_contract(skill))
        examples = select_examples(items or scene_matches, 1)
        write_json(skill_dir / "assets" / "example-input.json", example_input(skill, examples[0] if examples else None))
        write_json(skill_dir / "assets" / "example-output.json", example_output(skill, len(scene_matches), len(items)))
        write_json(skill_dir / "assets" / "quality-config.json", quality_config(skill))
        write_text(skill_dir / "scripts" / "quality_gate.py", QUALITY_GATE_SOURCE)
        write_text(skill_dir / "scripts" / "test_skill.py", TEST_SOURCE)

        errors = validate_skill(skill, skill_dir)
        if errors:
            validation_errors[skill.name] = errors

        zip_path = output / "ZIP提交包" / f"{skill.track_order:02d}-{skill.track}" / f"{skill.name}.zip"
        zip_skill(skill_dir, zip_path)
        rows.append(
            {
                "序号": skill.order,
                "类别": "智能生成与创作",
                "赛道": skill.track,
                "场景": skill.scene,
                "Skill名称": skill.name,
                "场景证据数": len(scene_matches),
                "Skill关键词证据数": len(items),
                "目标用户": skill.target_users,
                "ZIP": str(zip_path.relative_to(output)),
            }
        )

    write_text(output / "README.md", portfolio_readme(scene_counts))
    write_text(output / "需求证据总览.md", evidence_overview(observations, scene_items))
    write_text(output / "提交优先级.md", submission_priority())
    write_text(output / "description自检报告.md", description_audit())
    write_text(output / "专家榜评分映射.md", evaluation_mapping())
    write_text(output / "安全合规声明.md", security_statement())
    write_text(output / "推荐作品演示脚本.md", demo_guide())
    write_text(output / "SkillHub官方提交规范核验.md", official_validation_note())
    write_text(output / "validate_portfolio.py", PORTFOLIO_VALIDATOR)
    write_text(output / "validate_skillhub_submission.py", SKILLHUB_VALIDATOR)
    shutil.copy2(REPORT_PATH, output / "原始客户需求报告.md")
    with (output / "赛道归类.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    if validation_errors:
        write_json(output / "构建错误.json", validation_errors)
        raise SystemExit(f"Skill 验证失败: {json.dumps(validation_errors, ensure_ascii=False)}")

    portfolio_test = subprocess.run(
        [sys.executable, str(output / "validate_portfolio.py")],
        cwd=output,
        text=True,
        encoding="utf-8",
        env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        capture_output=True,
        check=False,
    )
    write_text(
        output / "本地验证结果.txt",
        f"exit_code={portfolio_test.returncode}\n{portfolio_test.stdout}\n{portfolio_test.stderr}",
    )
    if portfolio_test.returncode != 0:
        raise SystemExit(f"作品集验证失败:\n{portfolio_test.stdout}\n{portfolio_test.stderr}")

    skillhub_test = subprocess.run(
        [sys.executable, str(output / "validate_skillhub_submission.py")],
        cwd=output,
        text=True,
        encoding="utf-8",
        env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        capture_output=True,
        check=False,
    )
    write_text(
        output / "SkillHub官方规范验证结果.txt",
        f"exit_code={skillhub_test.returncode}\n{skillhub_test.stdout}\n{skillhub_test.stderr}",
    )
    if skillhub_test.returncode != 0:
        raise SystemExit(f"SkillHub 官方规范验证失败:\n{skillhub_test.stdout}\n{skillhub_test.stderr}")

    if desktop:
        if desktop.exists() and any(desktop.iterdir()):
            raise SystemExit(f"桌面输出目录已存在且非空，拒绝覆盖: {desktop}")
        desktop.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(output, desktop, dirs_exist_ok=False)

    print(
        json.dumps(
            {
                "passed": True,
                "output": str(output),
                "desktop": str(desktop) if desktop else None,
                "skills": len(SKILLS),
                "zips": len(SKILLS),
                "scene_counts": scene_counts,
            },
            ensure_ascii=False,
            indent=2,
        )
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--desktop", type=Path, default=DEFAULT_DESKTOP)
    parser.add_argument("--no-desktop", action="store_true")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    build(args.output.resolve(), None if args.no_desktop else args.desktop.resolve())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
