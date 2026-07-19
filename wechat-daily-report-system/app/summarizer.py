"""AI 摘要生成器 - DeepSeek API · 13 板块日报"""
import json, os, sys, requests, time
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")

SYSTEM_PROMPT = """你是一位专业的微信群聊日报编辑。根据微信群一天的聊天记录，生成日报。严格按照以下 13 个板块输出：

## 今日核心结论
用一句话概括今天群聊最重要的价值。

## 今日总览
核心数据：总消息数、活跃人数、核心话题数、高价值信息比例、值得追踪事项数。

## 高价值内容
筛选精华，分类整理：
- 工具信息：推荐了什么工具？怎么用？多少钱？
- 方法论：分享了什么方法？步骤是什么？
- 机会线索：出现了什么赚钱/落地机会？
- 避坑提醒：有什么需要注意的风险？
- 优秀表达：谁说了一句特别精彩的话？
每条格式：**原始观点** → 简要解释 → 对我有什么用

## 工具与资源
用表格列出今天群内提到的所有工具。每条必须包含：
- **工具名** | **用途** | **推荐人** | **费用** | **备注**
如果群内没有提到工具，写"今日无工具推荐"。

## 机会线索
今天出现了哪些值得深挖的方向？可转化为什么行动？

## 风险与避坑
群内提到的坑、风险、需要避免的事。

## 今日关键词
列出 5-10 个高频关键词，每个给一句解释它在群内的讨论含义。

## 今日贡献者
列出今天高价值发言的成员：提供资源者、解答问题者、提出关键问题者。

## 待办与跟进
群内提到的待跟进事项、承诺要完成的任务。

## 个人成长建议
- 今天最值得学习的内容 / 最值得避开的噪音 / 可以产出的作品/行动 / 可以提炼的方法论

## 树林观点
单独摘录"树林"今天的重要发言和核心观点。

## 今日金句
摘录今天最精彩的一句话。

## 总总结
一段话（不超过 150 字）总结今天群聊对用户个人成长的最终价值。

写作要求：Markdown 格式，语言精炼，不编造。无内容的板块写"今日无"。保留发言者名字，加粗显示。忽略纯粹打招呼、表情包、无意义附和。"""

def build_summary_prompt(group_name, messages, important_member="树林"):
    today = datetime.now().strftime("%Y年%m月%d日")
    if not messages: return None, "该群今日无消息"
    lines = []
    for msg in messages:
        sender = msg.get("sender", "未知")
        content = msg.get("content", msg.get("text", ""))
        if content and len(content.strip()) > 1: lines.append(f"[{sender}] {content.strip()}")
    if not lines: return None, "该群今日无有效消息"
    MAX_CHARS = 50000
    forest_msgs, mention_forest, other_msgs = [], [], []
    for line in lines:
        if important_member in line.split("]")[0] if "]" in line else False: forest_msgs.append(line)
        elif important_member in line: mention_forest.append(line)
        else: other_msgs.append(line)
    selected = forest_msgs + mention_forest
    remaining = MAX_CHARS - sum(len(s) for s in selected)
    for line in other_msgs:
        if remaining <= 0: break
        if len(line) <= remaining:
            selected.append(line); remaining -= len(line)
        else:
            selected.append(line[:remaining] + "..."); break
    conversation = "\n".join(selected)
    total_senders = len(set(m.get("sender", "未知") for m in messages))
    forest_count = sum(1 for m in messages if important_member in m.get("sender", ""))
    prompt = f"""以下是微信群「{group_name}」在 {today} 的聊天记录。共 {len(messages)} 条消息，{total_senders} 人参与，其中"{important_member}"发言 {forest_count} 条。

聊天记录格式：[发送者] 消息内容

---
{conversation}
---

请根据上述聊天记录，按照系统提示的 13 个板块格式生成今日群聊日报。注意：无内容的板块写"今日无"。仅使用提供的聊天记录，不要编造。"""
    return prompt, None

def summarize_with_deepseek(prompt, config):
    api_key = config.get("deepseek_api_key", "") or os.environ.get("DEEPSEEK_API_KEY", "")
    if not api_key:
        return "[AI失败: 未配置 DeepSeek API Key]"
    base_url = config.get("deepseek_base_url", "https://api.deepseek.com").rstrip("/")
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    payload = {"model": config.get("model", "deepseek-chat"), "messages": [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": prompt}], "temperature": 0.7, "max_tokens": 8192}
    try:
        resp = requests.post(f"{base_url}/v1/chat/completions", headers=headers, json=payload, timeout=120)
        data = resp.json()
        if "choices" in data: return data["choices"][0]["message"]["content"]
        return f"[AI失败: {data.get('error', {}).get('message', str(data))}]"
    except Exception as e: return f"[AI失败: {e}]"

def summarize_with_retry(prompt, config, max_retries=3):
    for attempt in range(max_retries):
        print(f"  -> AI ({attempt+1}/{max_retries})...")
        result = summarize_with_deepseek(prompt, config)
        if not result.startswith("[AI失败"): return result
        if attempt < max_retries - 1: time.sleep((attempt + 1) * 5)
    return result
