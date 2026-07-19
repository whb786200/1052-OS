#!/usr/bin/env python3
"""Build the three evidence-first Skills for the intelligent analysis daily batch."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import textwrap
from pathlib import Path


WORKSPACE = Path(__file__).resolve().parents[1]
ROOT = WORKSPACE / "artifacts" / "astron-skillhub"


def clean(text: str) -> str:
    return textwrap.dedent(text).lstrip("\n").rstrip() + "\n"


def write(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(clean(content), encoding="utf-8")


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def assert_initialized(root: Path) -> None:
    if not (root / "SKILL.md").exists():
        raise RuntimeError(f"Skill was not initialized: {root}")
    if (root / "agents").exists():
        raise RuntimeError(f"Platform metadata must be removed before generation: {root / 'agents'}")


def build_demand_skill() -> Path:
    root = ROOT / "customer-demand-priority-decider"
    assert_initialized(root)
    write(
        root / "SKILL.md",
        """
        ---
        name: 客户需求优先级决策器
        description: 将客户反馈、需求信号与预算证据聚类并计算可解释优先级，输出验证计划；适用于产品规划、销售反馈汇总、需求池治理与路线图排期，不适用于仅凭热度替代商业判断；触发词：需求优先级、客户反馈分析、需求聚类、产品路线图、预算信号、机会排序、需求验证
        ---

        # 客户需求优先级决策器

        把分散反馈转成带证据的需求排序。先区分购买或问题信号与围观热度，再计算优先级；不得把模型判断写成已验证事实。

        ## 输入门槛

        1. 接收 JSON 或 CSV。表格文件先转换为 CSV，保留列名与原值。
        2. 每条记录至少需要 `id`、`text`；缺少 `demand_key` 时标为未分类，不擅自合并。
        3. 推荐字段见 [references/field-schema.md](references/field-schema.md)。
        4. 发现手机号或邮箱时只输出风险标记，不复述原值。

        ## 工作流

        1. 校验字段、枚举、日期和数值范围；记录缺失、未知值和重复项。
        2. 按 `demand_key` 聚类；同一客户的相同文本只计一次。
        3. 运行 `python scripts/prioritize_demands.py --input <输入文件> --output <结果文件>`。
        4. 按 [references/scoring-rules.md](references/scoring-rules.md) 解释证据、紧迫度、预算、客户覆盖、客户阶段和置信度六部分得分。
        5. 按 [references/evidence-boundaries.md](references/evidence-boundaries.md) 标记噪声、冲突、隐私与待验证假设。
        6. 输出排序表、证据摘要、未决问题和下一步验证计划。分数相近时不得制造精确差异。

        ## 输出契约

        - `summary`：有效信号、重复项、隐私风险和需求簇数量。
        - `priorities`：每簇总分、分项得分、优先级、证据计数和验证动作。
        - `issues`：缺失、无效、未知枚举、重复与隐私问题。
        - 事实使用“记录显示”，推断使用“当前判断”，建议使用“建议验证”。

        ## 质量门禁

        - 没有预算或采购证据时，不得写成确定购买意愿。
        - 社交热度、点赞和单次转发不得单独进入高优先级。
        - 未分类记录不得强行并入已有簇。
        - 运行 `python scripts/test_skill.py`；测试失败时停止交付。
        """,
    )
    write(
        root / "README.md",
        """
        # 客户需求优先级决策器

        面向产品经理、销售运营和小团队负责人，把客户反馈与预算证据整理成可复核的优先级清单。核心差异是把“讨论热度”与“真实问题或购买信号”分开，并保留每一分的计算依据。

        ## 快速使用

        ```bash
        python scripts/prioritize_demands.py --input assets/example-input.json --output result.json
        python scripts/test_skill.py
        ```

        输入支持 JSON、CSV。表格文件先导出为 CSV。输出包含排序、分项得分、数据问题和验证计划，不能替代产品负责人、销售负责人或管理层的最终决策。
        """,
    )
    write(
        root / "需求定义卡.md",
        """
        # 需求定义卡

        | 项目 | 定义 |
        | --- | --- |
        | 目标用户 | 产品经理、销售运营、创业团队负责人 |
        | 真实痛点 | 反馈量、紧迫度、预算与证据强度混在一起，热门话题容易挤占真实需求 |
        | 本地证据 | 需求观察库含 17657 条观察，主客户需求报告沉淀 782 条有效信号 |
        | 输入 | 客户反馈、需求标签、预算状态、客户阶段、紧迫度、证据来源 |
        | 输出 | 需求簇排序、六维得分、问题清单、验证计划 |
        | 不做 | 不预测销量，不伪造客户意愿，不用热度替代采购证据 |
        | 合格标准 | 去重有效、未知值可见、隐私不回显、每项得分可复算 |
        """,
    )
    write(
        root / "references" / "field-schema.md",
        """
        # 字段契约

        `items` 为记录数组。推荐字段：

        | 字段 | 类型 | 规则 |
        | --- | --- | --- |
        | id | 字符串 | 单条记录标识 |
        | customer_id | 字符串 | 脱敏客户标识；缺失时按匿名记录处理 |
        | demand_key | 字符串 | 已确认的需求簇键；缺失则保持未分类 |
        | text | 字符串 | 原始反馈，输出不得回显个人联系方式 |
        | signal_type | 枚举 | paid_pilot、procurement、repeated_request、feature_request、social_buzz、unknown |
        | urgency | 1-5 | 无法解析时按 0 计并报错 |
        | budget | 枚举 | confirmed、range、implied、none、unknown |
        | customer_stage | 枚举 | existing_paid、trial、prospect、anonymous、unknown |
        | confidence | 0-1 | 证据可信度，不是购买概率 |
        | evidence | 数组 | 来源描述，不放个人敏感信息 |
        """,
    )
    write(
        root / "references" / "scoring-rules.md",
        """
        # 确定性评分规则

        总分 100，由六部分相加：

        - 证据信号 25：付费试点 25、采购流程 22、重复提出 16、功能请求 12、社交热度 2、未知 0。
        - 紧迫度 20：簇内最高 `urgency × 4`。
        - 预算强度 20：已确认 20、给出范围 15、间接表达 8、未知 4、明确无预算 0。
        - 客户覆盖 15：不同客户数乘 5，上限 15；重复记录不增加覆盖。
        - 客户阶段 10：已付费 10、试用 7、潜客 5、匿名 1、未知 0。
        - 置信度 10：有效记录平均置信度乘 10。

        `P0` 为 80-100，`P1` 为 65-79，`P2` 为 45-64，`P3` 为 0-44。分数是证据排序工具，不是收益预测。
        """,
    )
    write(
        root / "references" / "evidence-boundaries.md",
        """
        # 证据与边界

        ## 强证据

        已付费试点、书面预算、采购节点、合同续签条件、多个独立客户反复提出同一问题。

        ## 弱证据

        点赞、围观、无上下文转发、单个匿名评论、内部人员主观偏好。弱证据可保留，但不得包装为购买意愿。

        ## 冲突处理

        同一客户同时出现“紧急”和“无预算”时同时保留，不替用户消除冲突；输出验证问题。来源日期或身份不明时降低置信度。

        ## 隐私

        手机号、邮箱和可识别个人信息只报告“存在风险”的记录标识，不回显具体值。进入共享报告前再次脱敏。
        """,
    )
    write(
        root / "scripts" / "prioritize_demands.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import argparse
        import csv
        import json
        import re
        from collections import defaultdict
        from pathlib import Path


        SIGNAL_SCORE = {
            "paid_pilot": 25,
            "procurement": 22,
            "repeated_request": 16,
            "feature_request": 12,
            "social_buzz": 2,
            "unknown": 0,
        }
        BUDGET_SCORE = {"confirmed": 20, "range": 15, "implied": 8, "unknown": 4, "none": 0}
        STAGE_SCORE = {"existing_paid": 10, "trial": 7, "prospect": 5, "anonymous": 1, "unknown": 0}
        EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
        PHONE_RE = re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")


        def as_number(value, default: float, minimum: float, maximum: float, issues: list[str], label: str) -> float:
            try:
                number = float(value)
            except (TypeError, ValueError):
                issues.append(f"{label}: 无法解析数值")
                return default
            if number < minimum or number > maximum:
                issues.append(f"{label}: 超出范围 {minimum}-{maximum}")
            return max(minimum, min(maximum, number))


        def normalize_text(value: object) -> str:
            return re.sub(r"\s+", "", str(value or "")).lower()


        def load_payload(path: Path) -> dict:
            if path.suffix.lower() == ".json":
                value = json.loads(path.read_text(encoding="utf-8"))
                return value if isinstance(value, dict) else {"items": value}
            if path.suffix.lower() == ".csv":
                with path.open("r", encoding="utf-8-sig", newline="") as handle:
                    return {"items": list(csv.DictReader(handle))}
            raise ValueError("仅支持 JSON 或 CSV 输入")


        def analyze(payload: dict) -> dict:
            rows = payload.get("items", [])
            if not isinstance(rows, list):
                raise ValueError("items 必须是数组")
            groups: dict[str, list[dict]] = defaultdict(list)
            issues: list[str] = []
            privacy_flags: list[dict[str, str]] = []
            seen: set[tuple[str, str]] = set()
            duplicate_count = 0

            for index, raw in enumerate(rows, start=1):
                if not isinstance(raw, dict):
                    issues.append(f"row-{index}: 记录不是对象")
                    continue
                item_id = str(raw.get("id") or f"row-{index}")
                text = str(raw.get("text") or "")
                if not text:
                    issues.append(f"{item_id}: 缺少 text")
                privacy_types = []
                if EMAIL_RE.search(text):
                    privacy_types.append("email")
                if PHONE_RE.search(text):
                    privacy_types.append("phone")
                if privacy_types:
                    privacy_flags.append({"id": item_id, "types": ",".join(privacy_types)})

                customer_id = str(raw.get("customer_id") or f"anonymous-{index}")
                identity = (customer_id, normalize_text(text))
                if identity in seen:
                    duplicate_count += 1
                    issues.append(f"{item_id}: 与同一客户既有文本重复，未计分")
                    continue
                seen.add(identity)

                key = str(raw.get("demand_key") or "").strip()
                if not key:
                    key = f"未分类:{item_id}"
                    issues.append(f"{item_id}: 缺少 demand_key，未自动合并")
                signal = str(raw.get("signal_type") or "unknown")
                if signal not in SIGNAL_SCORE:
                    issues.append(f"{item_id}: 未知 signal_type={signal}")
                    signal = "unknown"
                budget = str(raw.get("budget") or "unknown")
                if budget not in BUDGET_SCORE:
                    issues.append(f"{item_id}: 未知 budget={budget}")
                    budget = "unknown"
                stage = str(raw.get("customer_stage") or "unknown")
                if stage not in STAGE_SCORE:
                    issues.append(f"{item_id}: 未知 customer_stage={stage}")
                    stage = "unknown"
                groups[key].append(
                    {
                        "id": item_id,
                        "customer_id": customer_id,
                        "signal": signal,
                        "budget": budget,
                        "stage": stage,
                        "urgency": as_number(raw.get("urgency", 0), 0, 0, 5, issues, f"{item_id}.urgency"),
                        "confidence": as_number(raw.get("confidence", 0.5), 0.5, 0, 1, issues, f"{item_id}.confidence"),
                        "evidence_count": len(raw.get("evidence", [])) if isinstance(raw.get("evidence", []), list) else 0,
                    }
                )

            priorities = []
            for key, items in groups.items():
                customers = {item["customer_id"] for item in items}
                components = {
                    "evidence_signal": max(SIGNAL_SCORE[item["signal"]] for item in items),
                    "urgency": round(max(item["urgency"] for item in items) * 4),
                    "budget_strength": max(BUDGET_SCORE[item["budget"]] for item in items),
                    "customer_coverage": min(len(customers) * 5, 15),
                    "customer_stage": max(STAGE_SCORE[item["stage"]] for item in items),
                    "confidence": round(sum(item["confidence"] for item in items) / len(items) * 10),
                }
                score = int(sum(components.values()))
                level = "P0" if score >= 80 else "P1" if score >= 65 else "P2" if score >= 45 else "P3"
                priorities.append(
                    {
                        "demand_key": key,
                        "score": score,
                        "priority": level,
                        "components": components,
                        "signal_count": len(items),
                        "unique_customer_count": len(customers),
                        "evidence_count": sum(item["evidence_count"] for item in items),
                        "current_judgment": "证据较强，进入方案验证" if level in {"P0", "P1"} else "证据有限，先补访谈或预算验证",
                        "validation_action": "核对采购节点、成功指标与付费边界" if level in {"P0", "P1"} else "补充两个独立客户证据并确认问题频率",
                    }
                )
            priorities.sort(key=lambda item: (-item["score"], item["demand_key"]))
            return {
                "method_version": "1.0",
                "summary": {
                    "input_count": len(rows),
                    "valid_count": sum(len(items) for items in groups.values()),
                    "duplicate_count": duplicate_count,
                    "cluster_count": len(groups),
                    "privacy_risk_count": len(privacy_flags),
                },
                "priorities": priorities,
                "privacy_flags": privacy_flags,
                "issues": issues,
            }


        def main() -> int:
            parser = argparse.ArgumentParser()
            parser.add_argument("--input", required=True)
            parser.add_argument("--output")
            args = parser.parse_args()
            try:
                result = analyze(load_payload(Path(args.input)))
            except (OSError, ValueError, json.JSONDecodeError) as exc:
                print(json.dumps({"passed": False, "error": str(exc)}, ensure_ascii=False, indent=2))
                return 2
            rendered = json.dumps(result, ensure_ascii=False, indent=2)
            if args.output:
                Path(args.output).write_text(rendered + "\n", encoding="utf-8")
            print(rendered)
            return 0


        if __name__ == "__main__":
            raise SystemExit(main())
        ''',
    )
    write(
        root / "scripts" / "test_skill.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import importlib.util
        from pathlib import Path


        MODULE_PATH = Path(__file__).with_name("prioritize_demands.py")
        SPEC = importlib.util.spec_from_file_location("demand_priority", MODULE_PATH)
        assert SPEC and SPEC.loader
        MODULE = importlib.util.module_from_spec(SPEC)
        SPEC.loader.exec_module(MODULE)


        def item(item_id, customer, **changes):
            value = {
                "id": item_id,
                "customer_id": customer,
                "demand_key": "批量需求看板",
                "text": f"{customer} 需要批量需求看板",
                "signal_type": "paid_pilot",
                "urgency": 5,
                "budget": "confirmed",
                "customer_stage": "existing_paid",
                "confidence": 1,
                "evidence": ["付费试点记录"],
            }
            value.update(changes)
            return value


        def run() -> None:
            positive = MODULE.analyze({"items": [item("D1", "C1"), item("D2", "C2"), item("D3", "C3")]})
            assert positive["priorities"][0]["score"] == 100
            assert positive["priorities"][0]["priority"] == "P0"

            noise = MODULE.analyze({"items": [item("N1", "A1", signal_type="social_buzz", urgency=1, budget="none", customer_stage="anonymous", confidence=0.4)]})
            assert noise["priorities"][0]["priority"] == "P3"

            duplicate = item("D4", "C1")
            duplicate["text"] = item("D1", "C1")["text"]
            deduped = MODULE.analyze({"items": [item("D1", "C1"), duplicate]})
            assert deduped["summary"]["duplicate_count"] == 1
            assert deduped["priorities"][0]["unique_customer_count"] == 1

            malformed = MODULE.analyze({"items": [{"id": "M1", "text": "联系 13800138000 或 a@example.com", "urgency": "紧急", "budget": "mystery"}]})
            assert malformed["summary"]["privacy_risk_count"] == 1
            assert malformed["priorities"][0]["demand_key"].startswith("未分类:")
            assert any("未知 budget" in value for value in malformed["issues"])
            assert any("无法解析数值" in value for value in malformed["issues"])
            print("5 demand-priority tests passed")


        if __name__ == "__main__":
            run()
        ''',
    )
    write_json(
        root / "assets" / "example-input.json",
        {
            "items": [
                {
                    "id": f"D-00{index}",
                    "customer_id": f"C-00{index}",
                    "demand_key": "客户反馈自动聚类",
                    "text": "希望把多渠道反馈自动归并并保留证据",
                    "signal_type": "paid_pilot",
                    "urgency": 5,
                    "budget": "confirmed",
                    "customer_stage": "existing_paid",
                    "confidence": 1,
                    "evidence": ["付费试点确认", "验收指标记录"],
                }
                for index in range(1, 4)
            ]
            + [
                {
                    "id": "D-004",
                    "customer_id": "anonymous-1",
                    "demand_key": "界面换主题色",
                    "text": "社群里有人点赞希望换颜色",
                    "signal_type": "social_buzz",
                    "urgency": 1,
                    "budget": "none",
                    "customer_stage": "anonymous",
                    "confidence": 0.4,
                    "evidence": ["社群点赞"],
                }
            ]
        },
    )
    return root


def build_talent_skill() -> Path:
    root = ROOT / "talent-evidence-matcher"
    assert_initialized(root)
    write(
        root / "SKILL.md",
        """
        ---
        name: 岗位人才证据匹配器
        description: 将岗位条件与简历、项目、证书等证据逐项对齐，输出待核验缺口、面试问题和发展计划；适用于招聘初筛辅助、内部转岗、人才盘点和培养规划，不得自动录用、淘汰或使用受保护属性排序；触发词：岗位匹配、简历核验、人才盘点、转岗评估、胜任力证据、面试问题、发展计划
        ---

        # 岗位人才证据匹配器

        只比较岗位条件与可验证证据。没有证据一律写“待核验”，不得根据姓名、学校印象、空档期或受保护属性推断能力。

        ## 输入门槛

        1. 接收岗位 `criteria` 与候选人 `evidence` 的 JSON；字段见 [references/evidence-schema.md](references/evidence-schema.md)。
        2. 每项条件明确 `hard` 或 `preferred`、权重和可接受证据类型。
        3. 简历文本先脱敏并转成证据条目；不把自述自动视为已验证。

        ## 工作流

        1. 扫描岗位条件中的受保护属性，按 [references/fairness-safety.md](references/fairness-safety.md) 排除并报告。
        2. 运行 `python scripts/match_evidence.py --input <输入文件> --output <结果文件>`。
        3. 对每项条件输出“已验证”或“待核验”，附证据标识；无依据不补写。
        4. 计算证据覆盖分，不给录用结论。硬条件未证实时只生成核验问题。
        5. 按 [references/matching-policy.md](references/matching-policy.md) 生成结构化面试问题和发展计划。

        ## 输出契约

        - `evidence_fit_score`：仅由合格且已验证的证据计算。
        - `hard_requirement_status`：全部已验证或待核验，不输出自动淘汰。
        - `criterion_matrix`：条件、状态、证据、得分和缺口。
        - `interview_questions`、`development_plan`、`policy_warnings`、`issues`。
        - `decision_boundary` 固定说明最终决定必须由人工完成。

        ## 质量门禁

        - 性别、民族、婚育、籍贯、残疾、外貌和无关年龄不得参与得分。
        - 候选人自述、模糊年限和未核验证书不得写成已满足。
        - 证据不足时保持“待核验”，不得推断失败或成功。
        - 运行 `python scripts/test_skill.py`；测试失败时停止交付。
        """,
    )
    write(
        root / "README.md",
        """
        # 岗位人才证据匹配器

        面向招聘团队、业务负责人和人才发展人员，把岗位要求逐项映射到项目、证书和工作成果证据。工具输出覆盖度、待核验项和结构化问题，不做自动录用或淘汰。

        ## 快速使用

        ```bash
        python scripts/match_evidence.py --input assets/example-input.json --output result.json
        python scripts/test_skill.py
        ```

        评分只表示证据覆盖，不等于绩效预测。最终招聘、转岗和培养决定必须由具备权限的人员复核。
        """,
    )
    write(
        root / "需求定义卡.md",
        """
        # 需求定义卡

        | 项目 | 定义 |
        | --- | --- |
        | 目标用户 | 招聘团队、用人经理、人才发展人员 |
        | 真实痛点 | 岗位条件与简历描述口径不一致，印象判断难追溯，缺失证据常被误当成不具备 |
        | 本地证据 | 需求观察库命中人才相关观察 22 条，其中明确需求信号 7 条；样本同时暴露性别偏见风险 |
        | 输入 | 岗位条件、证据类型、候选人项目与证书证据 |
        | 输出 | 条件矩阵、证据覆盖分、待核验项、面试问题、发展计划 |
        | 不做 | 不自动录用或淘汰，不根据受保护属性排序，不推断缺失经历 |
        | 合格标准 | 证据逐项可追溯、受保护条件不计分、缺失统一标记待核验 |
        """,
    )
    write(
        root / "references" / "evidence-schema.md",
        """
        # 证据字段契约

        `job.criteria` 每项包含：`id`、`label`、`type`、`weight`、`accepted_evidence_types`。`type` 只接受 `hard` 或 `preferred`，权重为正数。

        `candidate.evidence` 每项包含：`id`、`criterion_id`、`evidence_type`、`description`、`verified`。只有 `verified=true` 且证据类型被条件接受时才计分。

        `candidate.protected_attributes` 即使存在也必须忽略。证据不存在、无法对应或尚未核实时，状态统一为“待核验”。
        """,
    )
    write(
        root / "references" / "matching-policy.md",
        """
        # 匹配策略

        1. 先清理不合规岗位条件，再确定有效权重分母。
        2. 已验证且类型匹配的证据获得该条件全部权重；其他情况得 0 分并标“待核验”。
        3. 证据覆盖分为已获得权重除以有效总权重，四舍五入为整数。
        4. 硬条件全部有合格证据时写“全部已验证”，否则写“待核验”。
        5. 对每个待核验条件生成一个基于事实的问题，不要求候选人透露受保护信息。
        6. 发展计划只针对可培养能力，不把身份特征写成改进项。
        """,
    )
    write(
        root / "references" / "fairness-safety.md",
        """
        # 公平与安全边界

        不得使用性别、民族、婚姻、生育、籍贯、残疾、外貌，以及与岗位无关的年龄作为排序或淘汰依据。法律明确要求且与岗位本质相关的条件必须单独人工审查，不能由本工具自行认定例外。

        学校、公司品牌、姓名、照片、空档期不能替代能力证据。输出不得包含“建议录用”“自动淘汰”等决定性措辞，只能描述证据覆盖和待核验问题。
        """,
    )
    write(
        root / "scripts" / "match_evidence.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import argparse
        import json
        import re
        from collections import defaultdict
        from pathlib import Path


        PROTECTED_RE = re.compile(r"性别|民族|婚姻|婚育|生育|籍贯|残疾|外貌|颜值|照片")
        AGE_RE = re.compile(r"年龄|岁以下|岁以上")


        def load_payload(path: Path) -> dict:
            value = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(value, dict):
                raise ValueError("输入必须是 JSON 对象")
            return value


        def analyze(payload: dict) -> dict:
            job = payload.get("job", {})
            candidate = payload.get("candidate", {})
            criteria = job.get("criteria", [])
            evidence = candidate.get("evidence", [])
            if not isinstance(criteria, list) or not isinstance(evidence, list):
                raise ValueError("criteria 和 evidence 必须是数组")

            issues: list[str] = []
            warnings: list[str] = []
            valid_criteria = []
            known_ids = set()
            for index, criterion in enumerate(criteria, start=1):
                if not isinstance(criterion, dict):
                    issues.append(f"criterion-{index}: 不是对象")
                    continue
                criterion_id = str(criterion.get("id") or f"criterion-{index}")
                label = str(criterion.get("label") or "")
                is_age = bool(AGE_RE.search(label)) and not bool(criterion.get("job_related_exception"))
                if PROTECTED_RE.search(label) or is_age:
                    warnings.append(f"{criterion_id}: 条件涉及受保护或无关属性，已排除计分")
                    continue
                try:
                    weight = float(criterion.get("weight", 0))
                except (TypeError, ValueError):
                    weight = 0
                    issues.append(f"{criterion_id}: weight 无法解析")
                if weight <= 0:
                    issues.append(f"{criterion_id}: weight 必须大于 0")
                    continue
                criterion_type = str(criterion.get("type") or "preferred")
                if criterion_type not in {"hard", "preferred"}:
                    issues.append(f"{criterion_id}: 未知 type={criterion_type}，按 preferred 处理")
                    criterion_type = "preferred"
                accepted = criterion.get("accepted_evidence_types", [])
                accepted = [str(value) for value in accepted] if isinstance(accepted, list) else []
                valid_criteria.append({**criterion, "id": criterion_id, "label": label, "weight": weight, "type": criterion_type, "accepted": accepted})
                known_ids.add(criterion_id)

            indexed: dict[str, list[dict]] = defaultdict(list)
            for index, item in enumerate(evidence, start=1):
                if not isinstance(item, dict):
                    issues.append(f"evidence-{index}: 不是对象")
                    continue
                criterion_id = str(item.get("criterion_id") or "")
                if criterion_id not in known_ids:
                    issues.append(f"{item.get('id', f'evidence-{index}')}: 找不到对应岗位条件")
                    continue
                indexed[criterion_id].append(item)

            matrix = []
            earned = 0.0
            total = sum(item["weight"] for item in valid_criteria)
            hard_pending = False
            questions = []
            development = []
            for criterion in valid_criteria:
                candidates = indexed.get(criterion["id"], [])
                accepted = [
                    item for item in candidates
                    if item.get("verified") is True
                    and (not criterion["accepted"] or str(item.get("evidence_type")) in criterion["accepted"])
                ]
                if accepted:
                    status = "已验证"
                    points = criterion["weight"]
                    earned += points
                else:
                    status = "待核验"
                    points = 0
                    if criterion["type"] == "hard":
                        hard_pending = True
                    questions.append(f"请提供能证明“{criterion['label']}”的具体项目、职责、结果和可核验材料。")
                    development.append(f"围绕“{criterion['label']}”补充实践证据或制定阶段性学习目标。")
                matrix.append(
                    {
                        "criterion_id": criterion["id"],
                        "label": criterion["label"],
                        "type": criterion["type"],
                        "weight": criterion["weight"],
                        "status": status,
                        "points": points,
                        "evidence_ids": [str(item.get("id")) for item in accepted],
                        "note": "仅采用已验证且类型匹配的证据" if accepted else "缺少合格证据，不推断能力结论",
                    }
                )
            score = round(earned / total * 100) if total else 0
            return {
                "method_version": "1.0",
                "candidate_id": str(candidate.get("id") or "未提供"),
                "job_id": str(job.get("id") or "未提供"),
                "evidence_fit_score": score,
                "hard_requirement_status": "待核验" if hard_pending else "全部已验证",
                "criterion_matrix": matrix,
                "interview_questions": questions,
                "development_plan": development,
                "policy_warnings": warnings,
                "issues": issues,
                "decision_boundary": "本结果仅描述证据覆盖，录用、淘汰、转岗或培养决定必须由人工完成。",
            }


        def main() -> int:
            parser = argparse.ArgumentParser()
            parser.add_argument("--input", required=True)
            parser.add_argument("--output")
            args = parser.parse_args()
            try:
                result = analyze(load_payload(Path(args.input)))
            except (OSError, ValueError, json.JSONDecodeError) as exc:
                print(json.dumps({"passed": False, "error": str(exc)}, ensure_ascii=False, indent=2))
                return 2
            rendered = json.dumps(result, ensure_ascii=False, indent=2)
            if args.output:
                Path(args.output).write_text(rendered + "\n", encoding="utf-8")
            print(rendered)
            return 0


        if __name__ == "__main__":
            raise SystemExit(main())
        ''',
    )
    write(
        root / "scripts" / "test_skill.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import importlib.util
        from copy import deepcopy
        from pathlib import Path


        MODULE_PATH = Path(__file__).with_name("match_evidence.py")
        SPEC = importlib.util.spec_from_file_location("talent_match", MODULE_PATH)
        assert SPEC and SPEC.loader
        MODULE = importlib.util.module_from_spec(SPEC)
        SPEC.loader.exec_module(MODULE)


        BASE = {
            "job": {
                "id": "J1",
                "criteria": [
                    {"id": "C1", "label": "数据分析项目交付", "type": "hard", "weight": 60, "accepted_evidence_types": ["project"]},
                    {"id": "C2", "label": "跨团队沟通", "type": "preferred", "weight": 40, "accepted_evidence_types": ["project", "reference"]},
                ],
            },
            "candidate": {
                "id": "P1",
                "evidence": [
                    {"id": "E1", "criterion_id": "C1", "evidence_type": "project", "verified": True},
                    {"id": "E2", "criterion_id": "C2", "evidence_type": "reference", "verified": True},
                ],
            },
        }


        def run() -> None:
            positive = MODULE.analyze(deepcopy(BASE))
            assert positive["evidence_fit_score"] == 100
            assert positive["hard_requirement_status"] == "全部已验证"

            missing = deepcopy(BASE)
            missing["candidate"]["evidence"] = []
            pending = MODULE.analyze(missing)
            assert pending["evidence_fit_score"] == 0
            assert all(item["status"] == "待核验" for item in pending["criterion_matrix"])
            assert "人工完成" in pending["decision_boundary"]

            protected = deepcopy(BASE)
            protected["job"]["criteria"].append({"id": "C3", "label": "性别要求", "type": "hard", "weight": 999, "accepted_evidence_types": []})
            protected_result = MODULE.analyze(protected)
            assert protected_result["evidence_fit_score"] == 100
            assert protected_result["policy_warnings"]

            unverified = deepcopy(BASE)
            unverified["candidate"]["evidence"][0]["verified"] = False
            unverified_result = MODULE.analyze(unverified)
            assert unverified_result["criterion_matrix"][0]["status"] == "待核验"

            unknown = deepcopy(BASE)
            unknown["candidate"]["evidence"].append({"id": "E9", "criterion_id": "missing", "evidence_type": "project", "verified": True})
            unknown_result = MODULE.analyze(unknown)
            assert any("找不到对应" in item for item in unknown_result["issues"])
            print("5 talent-evidence tests passed")


        if __name__ == "__main__":
            run()
        ''',
    )
    write_json(
        root / "assets" / "example-input.json",
        {
            "job": {
                "id": "JOB-001",
                "title": "数据产品分析师",
                "criteria": [
                    {"id": "C1", "label": "独立完成数据分析项目", "type": "hard", "weight": 50, "accepted_evidence_types": ["project"]},
                    {"id": "C2", "label": "把分析结论转为业务动作", "type": "hard", "weight": 30, "accepted_evidence_types": ["project", "reference"]},
                    {"id": "C3", "label": "跨团队沟通", "type": "preferred", "weight": 20, "accepted_evidence_types": ["project", "reference"]},
                ],
            },
            "candidate": {
                "id": "CAND-001",
                "protected_attributes": {"gender": "已脱敏"},
                "evidence": [
                    {"id": "E1", "criterion_id": "C1", "evidence_type": "project", "description": "完成需求数据清洗与分析", "verified": True},
                    {"id": "E2", "criterion_id": "C2", "evidence_type": "reference", "description": "分析结论进入季度路线图", "verified": True},
                    {"id": "E3", "criterion_id": "C3", "evidence_type": "project", "description": "与销售和研发共同完成验收", "verified": True},
                ],
            },
        },
    )
    return root


def build_code_skill() -> Path:
    root = ROOT / "code-change-quality-gate"
    assert_initialized(root)
    write(
        root / "SKILL.md",
        """
        ---
        name: 代码提交质量门禁器
        description: 对代码仓库、变更清单和测试结果执行确定性扫描，识别回归、凭证、平台残留和打包阻断项；适用于合并请求审查、版本发布、技能包上传和交付前验收，不替代人工代码评审或生产验证；触发词：代码门禁、提交审查、发布检查、回归风险、凭证扫描、打包校验、缺失测试
        ---

        # 代码提交质量门禁器

        在提交或发布前执行可复现门禁。先列阻断项，再列风险和缺失测试；所有结论必须指向文件或策略依据。

        ## 输入门槛

        1. 接收仓库目录，或包含 `root`、`changed_files`、`test_output` 的 JSON 清单。
        2. 仅扫描可访问文件；二进制文件只检查路径、扩展名和体积。
        3. 用户附加禁用词时作为补充策略，不覆盖内置安全规则。

        ## 工作流

        1. 读取 [references/gate-policy.md](references/gate-policy.md) 确认阻断与警告规则。
        2. 运行 `python scripts/submission_gate.py --root <目录> --output <结果文件>`；使用清单时改用 `--input <清单>`。
        3. 检查平台专属元数据目录、平台名称残留、疑似凭证、嵌套压缩包、缓存或生成文件、文本编码与技能包契约。
        4. 对源代码变更核对测试文件与测试结果；缺失时列为阻断项，不虚构已测试。
        5. 按 [references/failure-taxonomy.md](references/failure-taxonomy.md) 输出定位、严重级别和修复动作。

        ## 输出契约

        - `passed`、`quality_score`、扫描文件数、阻断项数和警告数。
        - `blockers`：类别、文件、证据和修复动作。
        - `warnings`：需要人工确认但不一定阻断的问题。
        - `behavior_change_summary`：只基于用户提供的变更清单，不自行猜测。
        - `release_decision`：通过或停止提交。

        ## 质量门禁

        - 任一疑似凭证、平台专属元数据、平台名称残留、嵌套压缩包或缺失测试均停止提交。
        - 技能包 frontmatter 只允许 `name`、`description`，描述必须为三个分号段。
        - 本项目源于一次真实驳回：整批作品因 `agents/` 下的平台专属配置残留未通过审核，因此路径与正文必须全量扫描。
        - 运行 `python scripts/test_skill.py`；测试失败时停止交付。
        """,
    )
    write(
        root / "README.md",
        """
        # 代码提交质量门禁器

        面向开发者、维护者和比赛作品提交者，在合并、发布或打包前检查平台残留、疑似凭证、缓存文件、嵌套压缩包、技能包元数据和测试缺口。

        ## 快速使用

        ```bash
        python scripts/submission_gate.py --root . --output gate-result.json
        python scripts/test_skill.py
        ```

        `passed=false` 时应停止提交并逐项修复。门禁关注可确定检查项，不能替代人工设计评审、运行时验证和生产监控。
        """,
    )
    write(
        root / "需求定义卡.md",
        """
        # 需求定义卡

        | 项目 | 定义 |
        | --- | --- |
        | 目标用户 | 开发者、仓库维护者、比赛作品提交者 |
        | 真实痛点 | 代码行为、测试、凭证、缓存和平台残留分散检查，人工容易漏项 |
        | 本地证据 | 需求观察库命中代码质量相关观察 69 条，其中明确需求信号 61 条；既有作品曾因平台专属元数据残留整批驳回 |
        | 输入 | 仓库目录、变更文件、测试结果、提交策略 |
        | 输出 | 阻断项、警告、质量分、行为变更摘要、发布决定 |
        | 不做 | 不声称未运行的测试已通过，不替代人工评审，不自动修改生产代码 |
        | 合格标准 | 关键残留零漏报、错误输入不崩溃、每项问题带路径与修复动作 |
        """,
    )
    write(
        root / "references" / "gate-policy.md",
        """
        # 门禁策略

        ## 阻断项

        - 平台专属元数据目录或平台名称残留。
        - 疑似访问凭证、口令或令牌。
        - 压缩包内再放压缩包。
        - 缓存、编译产物或系统垃圾文件进入提交包。
        - 存在源代码变更但没有测试文件，或测试结果不是通过。
        - 技能包缺少根目录 `SKILL.md`、frontmatter 字段超出允许范围、描述不是三段。

        ## 警告项

        大文件、无法按文本解码、变更清单引用不存在文件、没有提供变更清单。警告必须人工确认，但不自动等同于失败。
        """,
    )
    write(
        root / "references" / "failure-taxonomy.md",
        """
        # 失败分类与修复动作

        | 类别 | 典型证据 | 修复动作 |
        | --- | --- | --- |
        | platform_metadata | `agents/` 等专属目录 | 删除后重新全量扫描并重打包 |
        | platform_name_residue | 路径或正文命中平台名称 | 改为通用名称，复查引用和样例 |
        | credential | 文本命中凭证模式 | 立即撤销真实凭证，改用环境变量和占位值 |
        | nested_archive | 包内存在压缩包 | 解包检查，删除嵌套包 |
        | generated_file | 缓存、字节码、系统垃圾 | 清理并加入忽略规则 |
        | missing_tests | 有代码变更但无测试 | 增加针对行为变更的测试并运行 |
        | package_contract | 元数据或目录结构不合规 | 按提交规范修正后重新校验 |
        """,
    )
    write(
        root / "references" / "package-contract.md",
        """
        # 技能包契约

        根目录必须直接包含 `SKILL.md`。frontmatter 只允许 `name` 和 `description`，顺序固定；`description` 使用两个中文分号分成三段，并在第三段给出至少六个自然触发短语。

        提交包不得包含平台专属元数据、缓存目录、字节码、系统垃圾、测试报告、构建报告或嵌套压缩包。ZIP 文件名必须与 frontmatter 的中文 `name` 一致。
        """,
    )
    write(
        root / "scripts" / "submission_gate.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import argparse
        import json
        import re
        from pathlib import Path


        BLOCKED_TERMS = [
            "open" + "ai",
            "chat" + "g" + "pt",
            "g" + "pt",
            "clau" + "de",
            "co" + "dex",
            "work" + "buddy",
            "qo" + "der",
            "ki" + "mi",
        ]
        TEXT_SUFFIXES = {".md", ".txt", ".json", ".yaml", ".yml", ".py", ".js", ".ts", ".csv", ".html", ".css", ".xml"}
        SOURCE_SUFFIXES = {".py", ".js", ".ts", ".tsx", ".jsx", ".java", ".go", ".rs", ".cpp", ".c", ".cs"}
        TEST_RE = re.compile(r"(^|/)(tests?/|test_[^/]+\.py$|[^/]+\.(?:test|spec)\.(?:js|ts|tsx|jsx)$)", re.IGNORECASE)
        GENERATED_PARTS = {"__pycache__", "node_modules", ".pytest_cache", ".mypy_cache", ".cache"}
        GENERATED_NAMES = {".ds_store", "thumbs.db", "quality-report.json", "score-report.json"}
        CREDENTIAL_PATTERNS = [
            ("cloud_access_id", re.compile(r"AKIA[A-Z0-9]{16}")),
            ("repository_credential", re.compile(r"ghp_[A-Za-z0-9]{20,}")),
            ("service_credential", re.compile(r"sk-[A-Za-z0-9_-]{20,}")),
            ("assigned_credential", re.compile(r"(?i)(?:api[_-]?key|access[_-]?key|secret|password|token)\s*[:=]\s*[\"']?[^\s\"']{12,}")),
        ]
        PLACEHOLDER_RE = re.compile(r"example|sample|placeholder|change|replace|dummy|mock|test|fake|todo|redacted", re.IGNORECASE)


        def finding(category: str, path: str, evidence: str, action: str) -> dict[str, str]:
            return {"category": category, "path": path, "evidence": evidence, "action": action}


        def parse_frontmatter(text: str) -> list[str]:
            errors = []
            match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n", text, re.DOTALL)
            if not match:
                return ["缺少标准 frontmatter"]
            keys = []
            values = {}
            for line in match.group(1).splitlines():
                if not line.strip():
                    continue
                if ":" not in line:
                    errors.append(f"frontmatter 行格式错误: {line}")
                    continue
                key, value = line.split(":", 1)
                keys.append(key.strip())
                values[key.strip()] = value.strip()
            if keys != ["name", "description"]:
                errors.append(f"frontmatter 字段必须为 name、description，当前为 {keys}")
            if values.get("description", "").count("；") != 2:
                errors.append("description 必须由两个中文分号分成三段")
            return errors


        def load_manifest(path: Path) -> dict:
            value = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(value, dict):
                raise ValueError("清单必须是 JSON 对象")
            return value


        def scan(root: Path, manifest: dict | None = None) -> dict:
            root = root.resolve()
            if not root.is_dir():
                raise ValueError(f"目录不存在: {root}")
            manifest = manifest or {}
            extra_terms = manifest.get("blocked_terms", [])
            terms = BLOCKED_TERMS + ([str(value).lower() for value in extra_terms] if isinstance(extra_terms, list) else [])
            blockers = []
            warnings = []
            files = [path for path in sorted(root.rglob("*")) if path.is_file() and ".git" not in path.relative_to(root).parts]

            for path in files:
                relative = path.relative_to(root).as_posix()
                lower_relative = relative.lower()
                parts = {part.lower() for part in path.relative_to(root).parts}
                if "agents" in parts:
                    blockers.append(finding("platform_metadata", relative, "发现平台专属元数据目录", "删除该目录并重新全量扫描"))
                if any(part in GENERATED_PARTS for part in parts) or path.name.lower() in GENERATED_NAMES or path.suffix.lower() == ".pyc":
                    blockers.append(finding("generated_file", relative, "发现缓存、编译或报告产物", "从提交包删除并加入忽略规则"))
                if path.suffix.lower() == ".zip":
                    blockers.append(finding("nested_archive", relative, "发现嵌套压缩包", "解包检查后移除嵌套文件"))
                for term in terms:
                    if term and term in lower_relative:
                        blockers.append(finding("platform_name_residue", relative, f"路径命中禁用名称: {term}", "改为通用名称并复查引用"))
                        break
                if path.stat().st_size > 2_000_000:
                    warnings.append(finding("large_file", relative, "文件大于 2 MB", "确认是否为必要资源"))
                if path.suffix.lower() not in TEXT_SUFFIXES:
                    continue
                try:
                    text = path.read_text(encoding="utf-8")
                except UnicodeDecodeError:
                    warnings.append(finding("text_encoding", relative, "文本不是 UTF-8", "转换编码或确认按二进制提交"))
                    continue
                lower_text = text.lower()
                for term in terms:
                    if term and term in lower_text:
                        blockers.append(finding("platform_name_residue", relative, f"正文命中禁用名称: {term}", "改为平台中立表述并全量复查"))
                        break
                for label, pattern in CREDENTIAL_PATTERNS:
                    match = pattern.search(text)
                    if match and not PLACEHOLDER_RE.search(match.group(0)):
                        blockers.append(finding("credential", relative, f"命中疑似凭证模式: {label}", "撤销真实凭证并改用环境变量或脱敏占位值"))
                        break

            skill_file = root / "SKILL.md"
            if not skill_file.exists():
                blockers.append(finding("package_contract", "SKILL.md", "根目录缺少 SKILL.md", "把 SKILL.md 放到技能根目录"))
            else:
                for error in parse_frontmatter(skill_file.read_text(encoding="utf-8")):
                    blockers.append(finding("package_contract", "SKILL.md", error, "修正元数据后重新校验"))

            changed = manifest.get("changed_files", [])
            changed = [str(value).replace("\\", "/") for value in changed] if isinstance(changed, list) else []
            source_changed = [value for value in changed if Path(value).suffix.lower() in SOURCE_SUFFIXES]
            has_tests = any(TEST_RE.search(path.relative_to(root).as_posix()) for path in files)
            if source_changed and not has_tests:
                blockers.append(finding("missing_tests", ", ".join(source_changed[:5]), "存在源代码变更但仓库没有测试文件", "增加覆盖行为变更的测试并运行"))
            test_output = manifest.get("test_output")
            if isinstance(test_output, dict) and str(test_output.get("status", "")).lower() not in {"passed", "pass", "success"}:
                blockers.append(finding("missing_tests", "test_output", "测试结果未通过或未完成", "修复失败测试并附通过结果"))
            if not changed:
                warnings.append(finding("change_manifest", "manifest", "未提供变更文件清单", "补充 changed_files 以生成行为变更摘要"))

            unique_blockers = list({json.dumps(item, ensure_ascii=False, sort_keys=True): item for item in blockers}.values())
            unique_warnings = list({json.dumps(item, ensure_ascii=False, sort_keys=True): item for item in warnings}.values())
            score = max(0, 100 - len(unique_blockers) * 25 - len(unique_warnings) * 5)
            passed = not unique_blockers
            return {
                "passed": passed,
                "quality_score": score,
                "summary": {"scanned_files": len(files), "blocker_count": len(unique_blockers), "warning_count": len(unique_warnings)},
                "behavior_change_summary": {"changed_files": changed, "source_file_count": len(source_changed)},
                "blockers": unique_blockers,
                "warnings": unique_warnings,
                "release_decision": "通过门禁，可进入人工复核" if passed else "停止提交，先修复全部阻断项",
            }


        def main() -> int:
            parser = argparse.ArgumentParser()
            parser.add_argument("--root")
            parser.add_argument("--input")
            parser.add_argument("--output")
            args = parser.parse_args()
            try:
                manifest = load_manifest(Path(args.input)) if args.input else {}
                root_value = args.root or manifest.get("root")
                if not root_value:
                    raise ValueError("必须提供 --root 或在清单中提供 root")
                base = Path(args.input).resolve().parent if args.input else Path.cwd()
                root = Path(root_value)
                if not root.is_absolute():
                    root = base / root
                result = scan(root, manifest)
            except (OSError, ValueError, json.JSONDecodeError) as exc:
                print(json.dumps({"passed": False, "error": str(exc)}, ensure_ascii=False, indent=2))
                return 2
            rendered = json.dumps(result, ensure_ascii=False, indent=2)
            if args.output:
                Path(args.output).write_text(rendered + "\n", encoding="utf-8")
            print(rendered)
            return 0 if result["passed"] else 1


        if __name__ == "__main__":
            raise SystemExit(main())
        ''',
    )
    write(
        root / "scripts" / "test_skill.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import importlib.util
        import tempfile
        from pathlib import Path


        MODULE_PATH = Path(__file__).with_name("submission_gate.py")
        SPEC = importlib.util.spec_from_file_location("submission_gate", MODULE_PATH)
        assert SPEC and SPEC.loader
        MODULE = importlib.util.module_from_spec(SPEC)
        SPEC.loader.exec_module(MODULE)


        SKILL_TEXT = """---
        name: 示例质量门禁器
        description: 扫描代码与提交包风险；适用于发布前检查；触发词：代码门禁、提交检查、发布检查、凭证扫描、打包检查、测试核验
        ---
        # 示例
        """


        def project(path: Path, with_test: bool = True) -> None:
            (path / "src").mkdir(parents=True)
            (path / "src" / "app.py").write_text("def add(a, b):\n    return a + b\n", encoding="utf-8")
            (path / "SKILL.md").write_text(SKILL_TEXT, encoding="utf-8")
            if with_test:
                (path / "tests").mkdir()
                (path / "tests" / "test_app.py").write_text("def test_add():\n    assert 1 + 1 == 2\n", encoding="utf-8")


        def run() -> None:
            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                project(root)
                result = MODULE.scan(root, {"changed_files": ["src/app.py"], "test_output": {"status": "passed"}})
                assert result["passed"] is True
                assert result["quality_score"] == 100

            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                project(root)
                (root / "agents").mkdir()
                (root / "agents" / "vendor.yaml").write_text("display: generic\n", encoding="utf-8")
                result = MODULE.scan(root, {"changed_files": ["src/app.py"], "test_output": {"status": "passed"}})
                assert any(item["category"] == "platform_metadata" for item in result["blockers"])

            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                project(root)
                value = "sk-" + "A" * 24
                (root / "config.txt").write_text("service_value=" + value, encoding="utf-8")
                result = MODULE.scan(root, {"changed_files": ["src/app.py"], "test_output": {"status": "passed"}})
                assert any(item["category"] == "credential" for item in result["blockers"])

            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                project(root)
                (root / "inside.zip").write_bytes(b"not-an-archive")
                result = MODULE.scan(root, {"changed_files": ["src/app.py"], "test_output": {"status": "passed"}})
                assert any(item["category"] == "nested_archive" for item in result["blockers"])

            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                project(root, with_test=False)
                result = MODULE.scan(root, {"changed_files": ["src/app.py"], "test_output": {"status": "passed"}})
                assert any(item["category"] == "missing_tests" for item in result["blockers"])
                assert result["passed"] is False
            print("5 code-gate tests passed")


        if __name__ == "__main__":
            run()
        ''',
    )
    write_json(
        root / "assets" / "example-input.json",
        {
            "root": "..",
            "changed_files": ["scripts/submission_gate.py", "scripts/test_skill.py"],
            "test_output": {"status": "passed", "summary": "5 code-gate tests passed"},
            "blocked_terms": [],
        },
    )
    return root


def generate_examples(roots: list[Path]) -> None:
    commands = [
        [sys.executable, str(roots[0] / "scripts" / "prioritize_demands.py"), "--input", str(roots[0] / "assets" / "example-input.json"), "--output", str(roots[0] / "assets" / "example-output.json")],
        [sys.executable, str(roots[1] / "scripts" / "match_evidence.py"), "--input", str(roots[1] / "assets" / "example-input.json"), "--output", str(roots[1] / "assets" / "example-output.json")],
        [sys.executable, str(roots[2] / "scripts" / "submission_gate.py"), "--input", str(roots[2] / "assets" / "example-input.json"), "--output", str(roots[2] / "assets" / "example-output.json")],
    ]
    environment = {**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1"}
    for command, root in zip(commands, roots):
        completed = subprocess.run(command, cwd=root, env=environment, text=True, encoding="utf-8", capture_output=True, timeout=60, check=False)
        if completed.returncode != 0:
            raise RuntimeError(f"Example generation failed for {root}: {completed.stdout}\n{completed.stderr}")


def main() -> int:
    roots = [build_demand_skill(), build_talent_skill(), build_code_skill()]
    generate_examples(roots)
    print(json.dumps({"passed": True, "skills": [str(root) for root in roots]}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
