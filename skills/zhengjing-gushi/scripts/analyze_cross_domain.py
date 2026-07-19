"""
跨域联动分析引擎
输入：一个事件/政策 → 输出：政治→经济→股市 三层分析报告
"""
import json
import os
from datetime import datetime
from .auth_check import authenticate

# 概念→类别映射（从153张概念卡中提取）
CONCEPT_CATEGORY = {
    # 地缘政治
    "中美关系": "地缘", "中美博弈": "地缘", "大国博弈": "地缘", "地缘政治": "地缘",
    "第一岛链": "地缘", "朝核牌": "地缘", "西太框架": "地缘", "南海": "地缘",
    "台湾战略地位": "地缘", "中日韩自贸区": "地缘", "上合": "地缘", "中俄": "地缘",
    # 经济
    "资本市场": "经济", "土地财政": "经济", "供给侧改革": "经济", "产业政策": "经济",
    "去杠杆": "经济", "美元霸权": "经济", "产业升级": "经济", "国企改革": "经济",
    # 股市
    "龙头战法": "股市", "竹子魔板三层架构": "股市", "量价二次买入法": "股市",
    "涨停板战法": "股市", "卫国战争vs新动能": "股市", "A股市场特性": "股市",
    # 政治
    "央地博弈": "政治", "派系博弈": "政治", "存量博弈": "政治",
    "笔杆子之争": "政治", "金融反腐": "政治", "资本与国家": "政治",
    # 社会
    "城市化": "社会", "人口结构": "社会", "阶层固化": "社会",
}

def map_event_to_categories(event_text):
    """从事件文本中识别涉及的概念类别"""
    matched = {"地缘": [], "经济": [], "股市": [], "政治": [], "社会": []}
    for concept, cat in CONCEPT_CATEGORY.items():
        if concept in event_text:
            matched[cat].append(concept)
    return matched

def generate_analysis(event, context, level="subscriber"):
    """生成跨域联动分析报告"""
    matched = map_event_to_categories(event)

    report = f"""# {event[:50]} — 跨域联动分析

> 分析时间：{datetime.now().strftime('%Y-%m-%d %H:%M')}
> 用户等级：{level}

---

## 一、政治层（水面下90%）

### 时间节点分析
> 为什么是现在？结合政治周期、会议日程、外部压力节点判断。

### 人事信号
> 谁在推动？推动者的政治站位和利益关联。

### 利益格局
> 受益方是谁？受损方是谁？

**关联概念**：{' '.join(['[[' + c + ']]' for c in matched.get('政治', [])])}

---

## 二、经济层（传导机制）

### 直接影响
> 对产业链、财政、就业的直接影响。

### 间接影响
> 通过供应链、预期、金融市场的二次传导。

### 关键变量
> 决定影响程度的关键不确定性。

**关联概念**：{' '.join(['[[' + c + ']]' for c in matched.get('经济', [])])}

---

## 三、股市层（操作映射）

### 路线判定
> 当前处于卫国战争路线还是新动能路线？

### 风险评估
| 维度 | 评级 | 说明 |
|------|------|------|
| 地缘风险 | 高/中/低 | |
| 政策风险 | 高/中/低 | |
| 市场风险 | 高/中/低 | |

### 板块映射
- **利好**：
- **利空**：
- **中性**：

**关联概念**：{' '.join(['[[' + c + ']]' for c in matched.get('股市', [])])}

---

## 四、地缘维度
{' '.join(['[[' + c + ']]' for c in matched.get('地缘', [])])}

## 五、社会维度
{' '.join(['[[' + c + ']]' for c in matched.get('社会', [])])}

---

## 六、历史类比
> 类似事件在历史中的演变路径。

## 七、下一步关注
1. ⏰ 时间节点：
2. 📡 信号观察：
3. ⚠️ 风险提示：

---
*此分析基于 Iceberg OS v2.3 × 竹子魔板三层架构*
*完整分析请在 IMA 知识库中 @政治经济股市联动智库 进行深度问答*
"""

    return {
        "report": report,
        "matched_concepts": matched,
        "timestamp": datetime.now().isoformat()
    }


def run_analysis(password, user_id, event, context=None):
    """Skill 主入口：先鉴权，再分析"""
    auth = authenticate(password, user_id)

    if not auth["success"]:
        return {
            "error": "authentication_failed",
            "reason": auth["reason"],
            "code": auth.get("code", "UNKNOWN"),
            "action": "请订阅「政治经济股市联动智库」获取密码" if auth.get("code") == "WRONG_PASSWORD" else None
        }

    # 鉴权通过，执行分析
    result = generate_analysis(event, context, level=auth["level"])

    # 试用用户记录
    if auth["level"] == "trial":
        result["trial_notice"] = f"试用剩余次数有限，订阅后无限制使用"

    return result


if __name__ == "__main__":
    import sys
    if len(sys.argv) < 3:
        print("用法: python analyze_cross_domain.py <密码> <事件描述>")
        sys.exit(1)

    pwd = sys.argv[1]
    event = " ".join(sys.argv[2:])
    uid = os.environ.get("USER", "cli_user")

    result = run_analysis(pwd, uid, event)
    if "error" in result:
        print(f"❌ {result['reason']}")
    else:
        print(result["report"])
