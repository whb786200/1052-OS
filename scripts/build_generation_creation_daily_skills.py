#!/usr/bin/env python3
"""Build three evidence-first Skills for the generation and creation daily batch."""

from __future__ import annotations

import json
import os
import shutil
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


def prepare_root(slug: str) -> Path:
    root = ROOT / slug
    root.mkdir(parents=True, exist_ok=True)
    platform_metadata = root / "agents"
    if platform_metadata.exists():
        shutil.rmtree(platform_metadata)
    for name in ("scripts", "references", "assets"):
        (root / name).mkdir(exist_ok=True)
    return root


def build_content_skill() -> Path:
    root = prepare_root("evidence-backed-case-packager")
    write(
        root / "SKILL.md",
        """
        ---
        name: 案例素材证据成稿器
        description: 将会议记录、业务观察、数据与截图说明组织成带证据映射的案例内容包；适用于案例复盘、项目展示、品牌故事、口播脚本和多平台发布，不适用于无事实材料的凭空创作；触发词：案例成稿、素材整理、项目复盘、证据写作、内容包、发布质检、案例脚本
        ---

        # 案例素材证据成稿器

        把分散业务素材推进为可讲、可发、可复核的案例内容包。先建立主张与证据映射，再生成表达；事实不足时停止成稿并列出补料清单。

        ## 输入门槛

        1. 接收 JSON，字段契约见 [references/input-schema.md](references/input-schema.md)。
        2. 至少提供目标受众、发布目标、一个内容角度和一条真实素材。
        3. 事实主张必须引用 `material_id`；推断必须明确标记，观点可以无证据但不能伪装成事实。
        4. 图片只接收人工转写或图片说明，不猜测图片中不可辨认的数字与主体。

        ## 工作流

        1. 校验素材、主张、证据引用、日期和隐私信息。
        2. 运行 `python scripts/package_case.py --input <输入文件> --output <结构结果>`。
        3. 依据 [references/editorial-rules.md](references/editorial-rules.md) 完成选题门禁，区分事实、推断和观点。
        4. 只使用结构结果中 `supported_claims` 生成标题、开头、正文、口播和发布摘要；不得补写不存在的结果数据。
        5. 每个关键段落附 `evidence_ids`，无法支撑的句子删除或改成待验证问题。
        6. 按 [references/qa-checklist.md](references/qa-checklist.md) 输出发布前 QA、补料清单和复盘字段。

        ## 输出契约

        - `topic_gate`：选题分、是否可成稿、阻断原因和补料动作。
        - `evidence_ledger`：素材标识、类型、日期、脱敏摘要和可支撑范围。
        - `claim_map`：事实、推断、观点及其证据状态。
        - `content_package`：标题候选、开头、结构提纲、正文或口播稿、证据卡、发布摘要。
        - `qa`：事实、隐私、表达、平台适配和人工复核结果。

        ## 质量门禁

        - 事实主张无有效证据、引用不存在、出现未脱敏联系方式时不得标记可发布。
        - 数据必须保留原单位、时间范围和来源，不把相关性写成因果。
        - 不承诺传播、成交或获奖结果，不虚构客户评价和业务成绩。
        - 运行 `python scripts/test_skill.py`；测试失败时停止交付。
        """,
    )
    write(
        root / "README.md",
        """
        # 案例素材证据成稿器

        面向创始人、内容运营、品牌团队和项目负责人，把会议记录、业务观察、数据与截图说明整理为带证据映射的案例内容包。它先判断素材能否支撑主张，再组织标题、叙事、口播与发布摘要。

        ## 快速验证

        ```bash
        python scripts/package_case.py --input assets/example-input.json --output result.json
        python scripts/test_skill.py
        ```

        输出必须经过人工复核。涉及客户、员工、业务数据或第三方言论时，应先确认授权并完成脱敏。
        """,
    )
    write(
        root / "需求定义卡.md",
        """
        # 需求定义卡

        | 项目 | 定义 |
        | --- | --- |
        | 目标用户 | 创始人、内容运营、品牌团队、项目负责人 |
        | 真实痛点 | 真实素材分散在会议、截图、日志和数据中，直接写稿容易漏证据、编结果或失去真人表达 |
        | 需求证据 | 需求系统已沉淀 17657 条观察和 782 条有效需求信号；既有内容类方案集中于单一稿件，缺少主张级证据门禁 |
        | 输入 | 受众、目标、角度、素材、主张及证据引用 |
        | 输出 | 选题门禁、证据账本、内容包、发布 QA、复盘字段 |
        | 不做 | 不凭空创作事实，不承诺传播结果，不替用户取得素材授权 |
        | 合格标准 | 事实可溯源、隐私不回显、缺失可见、异常输入不崩溃 |
        """,
    )
    write(
        root / "references" / "input-schema.md",
        """
        # 输入字段契约

        - `audience`：目标受众，必填。
        - `objective`：发布目的，必填。
        - `angle`：本次内容只讲的一个核心角度，必填。
        - `channel`：文章、口播、短帖、案例页等。
        - `materials`：素材数组，每项含 `id`、`type`、`text`，可含 `date`、`source`、`authorized`。
        - `claims`：主张数组，每项含 `id`、`text`、`kind`、`evidence_ids`。`kind` 仅允许 `fact`、`inference`、`opinion`。

        `authorized=false` 的素材只进入问题清单，不得用于公开稿。原始素材中的手机号和邮箱仅报告风险，不在输出中复述。
        """,
    )
    write(
        root / "references" / "editorial-rules.md",
        """
        # 证据写作规则

        1. 事实使用“记录显示”“材料记载”；推断使用“据此判断”“可能”；观点使用“我的看法”。
        2. 开头优先呈现真实冲突、反常识观察或明确问题，不制造夸张结果。
        3. 每个数字保留单位、统计范围、时间和来源；素材口径冲突时并列展示。
        4. 正文按“现场—问题—判断—行动—结果—边界”组织，缺少某段时明确标记待补。
        5. 结尾提出与正文直接相关的行动或问题，不编造稀缺性和虚假倒计时。
        """,
    )
    write(
        root / "references" / "qa-checklist.md",
        """
        # 发布前检查

        - 所有事实主张是否有有效素材标识。
        - 数字、日期、主体、单位是否逐项一致。
        - 推断和观点是否与事实清楚分开。
        - 客户、员工和第三方信息是否脱敏并获得授权。
        - 标题和开头是否超出正文证据范围。
        - 不同渠道改写是否保留同一事实口径。
        - 是否留下发布版本、发布日期、反馈与复盘字段。
        """,
    )
    write(
        root / "scripts" / "package_case.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import argparse
        import json
        import re
        from pathlib import Path


        EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
        PHONE_RE = re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")
        KINDS = {"fact", "inference", "opinion"}


        def normalize(value: object) -> str:
            return re.sub(r"\s+", "", str(value or "")).lower()


        def redact(value: object) -> tuple[str, list[str]]:
            text = str(value or "")
            risks = []
            if EMAIL_RE.search(text):
                text = EMAIL_RE.sub("[邮箱已脱敏]", text)
                risks.append("email")
            if PHONE_RE.search(text):
                text = PHONE_RE.sub("[手机号已脱敏]", text)
                risks.append("phone")
            return text, risks


        def analyze(payload: dict) -> dict:
            if not isinstance(payload, dict):
                raise ValueError("输入必须是 JSON 对象")
            issues = []
            blockers = []
            materials = payload.get("materials", [])
            claims = payload.get("claims", [])
            if not isinstance(materials, list) or not isinstance(claims, list):
                raise ValueError("materials 和 claims 必须是数组")

            for field in ("audience", "objective", "angle"):
                if not str(payload.get(field) or "").strip():
                    blockers.append(f"缺少 {field}")

            ledger = []
            material_map = {}
            seen = set()
            privacy_risk_count = 0
            duplicate_count = 0
            for index, raw in enumerate(materials, start=1):
                if not isinstance(raw, dict):
                    issues.append(f"material-{index}: 不是对象")
                    continue
                item_id = str(raw.get("id") or f"material-{index}")
                text, risks = redact(raw.get("text"))
                identity = normalize(text)
                if not text:
                    issues.append(f"{item_id}: 缺少 text")
                if identity and identity in seen:
                    duplicate_count += 1
                    issues.append(f"{item_id}: 素材重复，未重复计入")
                    continue
                seen.add(identity)
                privacy_risk_count += int(bool(risks))
                authorized = raw.get("authorized", True) is not False
                if not authorized:
                    issues.append(f"{item_id}: 未获得公开使用授权")
                item = {
                    "id": item_id,
                    "type": str(raw.get("type") or "note"),
                    "date": str(raw.get("date") or "未提供"),
                    "source": str(raw.get("source") or "未提供"),
                    "summary": text[:180],
                    "authorized": authorized,
                    "privacy_risks": risks,
                }
                ledger.append(item)
                material_map[item_id] = item

            claim_map = []
            supported_claims = []
            fact_count = 0
            supported_fact_count = 0
            for index, raw in enumerate(claims, start=1):
                if not isinstance(raw, dict):
                    issues.append(f"claim-{index}: 不是对象")
                    continue
                claim_id = str(raw.get("id") or f"claim-{index}")
                text, risks = redact(raw.get("text"))
                privacy_risk_count += int(bool(risks))
                kind = str(raw.get("kind") or "fact")
                if kind not in KINDS:
                    issues.append(f"{claim_id}: 未知 kind={kind}，按 fact 处理")
                    kind = "fact"
                refs = raw.get("evidence_ids", [])
                refs = [str(value) for value in refs] if isinstance(refs, list) else []
                valid_refs = [value for value in refs if value in material_map and material_map[value]["authorized"]]
                missing_refs = [value for value in refs if value not in material_map]
                if missing_refs:
                    blockers.append(f"{claim_id}: 引用不存在 {','.join(missing_refs)}")
                status = "supported"
                if kind == "fact":
                    fact_count += 1
                    if not valid_refs:
                        status = "blocked"
                        blockers.append(f"{claim_id}: 事实主张没有有效证据")
                    else:
                        supported_fact_count += 1
                elif kind == "inference" and not valid_refs:
                    status = "weak"
                    issues.append(f"{claim_id}: 推断缺少依据，应改为待验证问题")
                item = {
                    "id": claim_id,
                    "text": text,
                    "kind": kind,
                    "evidence_ids": valid_refs,
                    "status": status,
                }
                claim_map.append(item)
                if status == "supported":
                    supported_claims.append(item)

            evidence_ratio = 1 if fact_count == 0 else supported_fact_count / fact_count
            score = 0
            score += 20 if str(payload.get("audience") or "").strip() else 0
            score += 20 if str(payload.get("objective") or "").strip() else 0
            score += 15 if str(payload.get("angle") or "").strip() else 0
            score += round(evidence_ratio * 30)
            score += 15 if len(supported_claims) >= 2 else 8 if supported_claims else 0
            ready = score >= 65 and not blockers and bool(ledger)
            top_claims = [item["text"] for item in supported_claims[:3]]
            angle = str(payload.get("angle") or "待确认角度")
            return {
                "method_version": "1.0",
                "topic_gate": {
                    "score": score,
                    "ready": ready,
                    "decision": "可进入人工成稿" if ready else "停止成稿，先补证据",
                    "blockers": blockers,
                    "next_actions": ["补齐阻断主张的原始材料", "确认素材公开授权"] if blockers else ["按渠道生成初稿并人工复核"],
                },
                "summary": {
                    "material_count": len(ledger),
                    "claim_count": len(claim_map),
                    "supported_claim_count": len(supported_claims),
                    "duplicate_count": duplicate_count,
                    "privacy_risk_count": privacy_risk_count,
                },
                "evidence_ledger": ledger,
                "claim_map": claim_map,
                "supported_claims": supported_claims,
                "content_blueprint": {
                    "angle": angle,
                    "title_options": [f"{angle}：从真实现场到可复核结果", f"我们如何处理{angle}中的关键判断"],
                    "hook_source": top_claims[0] if top_claims else "待补充可支撑的开头事实",
                    "sections": ["真实现场", "关键问题", "判断依据", "执行动作", "结果与边界"],
                    "evidence_cards": [{"claim": item["text"], "evidence_ids": item["evidence_ids"]} for item in supported_claims],
                },
                "qa": {
                    "facts_traceable": not any("事实主张没有有效证据" in value for value in blockers),
                    "privacy_redacted": True,
                    "manual_review_required": True,
                    "publishable": ready,
                },
                "issues": issues,
            }


        def main() -> int:
            parser = argparse.ArgumentParser()
            parser.add_argument("--input", required=True)
            parser.add_argument("--output")
            args = parser.parse_args()
            try:
                payload = json.loads(Path(args.input).read_text(encoding="utf-8"))
                result = analyze(payload)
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


        module_path = Path(__file__).with_name("package_case.py")
        spec = importlib.util.spec_from_file_location("case_pack", module_path)
        assert spec and spec.loader
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)


        def base() -> dict:
            return {
                "audience": "小团队负责人",
                "objective": "复盘项目方法",
                "angle": "把散乱观察变成可执行流程",
                "materials": [
                    {"id": "M1", "type": "meeting", "text": "团队先判断选题，再补证据和验收。", "authorized": True},
                    {"id": "M2", "type": "metric", "text": "测试覆盖正常、缺失和冲突三类输入。", "authorized": True},
                ],
                "claims": [
                    {"id": "C1", "kind": "fact", "text": "流程先判断再成稿。", "evidence_ids": ["M1"]},
                    {"id": "C2", "kind": "fact", "text": "测试覆盖三类输入。", "evidence_ids": ["M2"]},
                ],
            }


        def run() -> None:
            normal = module.analyze(base())
            assert normal["topic_gate"]["ready"] is True
            assert normal["summary"]["supported_claim_count"] == 2

            unsupported = base()
            unsupported["claims"].append({"id": "C3", "kind": "fact", "text": "传播量增长十倍", "evidence_ids": []})
            result = module.analyze(unsupported)
            assert result["topic_gate"]["ready"] is False
            assert any("没有有效证据" in value for value in result["topic_gate"]["blockers"])

            missing = base()
            missing["claims"][0]["evidence_ids"] = ["UNKNOWN"]
            result = module.analyze(missing)
            assert any("引用不存在" in value for value in result["topic_gate"]["blockers"])

            privacy = base()
            privacy["materials"][0]["text"] = "联系人 13800138000，邮箱 user@example.com"
            result = module.analyze(privacy)
            assert result["summary"]["privacy_risk_count"] == 1
            assert "13800138000" not in result["evidence_ledger"][0]["summary"]

            duplicate = base()
            duplicate["materials"].append({"id": "M3", "type": "meeting", "text": duplicate["materials"][0]["text"]})
            result = module.analyze(duplicate)
            assert result["summary"]["duplicate_count"] == 1
            print("5 case-packaging tests passed")


        if __name__ == "__main__":
            run()
        ''',
    )
    write_json(
        root / "assets" / "example-input.json",
        {
            "audience": "希望把经验沉淀为流程的小团队负责人",
            "objective": "发布项目案例并保留复盘资产",
            "angle": "内容生产真正耗时的是判断与验收",
            "channel": "口播与案例文章",
            "materials": [
                {"id": "M-01", "type": "observation", "date": "2026-07-15", "source": "项目复盘", "text": "团队每天有业务观察，但经常卡在选题判断和观点组织。", "authorized": True},
                {"id": "M-02", "type": "workflow", "date": "2026-07-16", "source": "测试记录", "text": "流程固定为选题判断、证据映射、成稿、发布前检查和复盘。", "authorized": True},
                {"id": "M-03", "type": "test", "date": "2026-07-17", "source": "测试记录", "text": "正常、缺失、冲突和隐私输入均进入测试。", "authorized": True},
            ],
            "claims": [
                {"id": "C-01", "kind": "fact", "text": "原有流程经常卡在选题判断和观点组织。", "evidence_ids": ["M-01"]},
                {"id": "C-02", "kind": "fact", "text": "新流程包含判断、证据、成稿、检查和复盘。", "evidence_ids": ["M-02"]},
                {"id": "C-03", "kind": "fact", "text": "测试覆盖正常、缺失、冲突和隐私输入。", "evidence_ids": ["M-03"]},
                {"id": "C-04", "kind": "opinion", "text": "好的内容工具应当先拦住证据不足的稿件。", "evidence_ids": []},
            ],
        },
    )
    return root


def build_ecommerce_skill() -> Path:
    root = prepare_root("review-persona-content-planner")
    write(
        root / "SKILL.md",
        """
        ---
        name: 评论人群卖点编排器
        description: 从商品评论与产品事实中提炼人群、场景、痛点、异议和证据卖点并生成内容矩阵；适用于详情页、短视频、直播话术、客服问答和选品复盘，不适用于用单条评论制造功效承诺；触发词：评论分析、人群洞察、卖点提炼、详情页文案、直播话术、差评归因、用户画像
        ---

        # 评论人群卖点编排器

        把评论中的体验线索与产品事实分开处理：评论用于发现人群、场景、痛点和异议，产品事实用于支撑卖点。不得把用户主观体验升级为客观功效。

        ## 输入门槛

        1. 接收 JSON，字段见 [references/input-schema.md](references/input-schema.md)。
        2. 至少提供一项产品事实和两条独立评论；只有评论没有事实时只输出洞察，不生成确定性卖点。
        3. 评论中的人群、场景和标签可由用户提供；缺失时允许保守归为“未分类”，不猜测年龄、性别、收入或疾病。

        ## 工作流

        1. 校验商品事实、评论、重复文本、个人信息和拟用文案。
        2. 运行 `python scripts/plan_review_content.py --input <输入文件> --output <结果文件>`。
        3. 按 [references/insight-rules.md](references/insight-rules.md) 聚合人群场景、痛点、期望和异议，保留评论标识。
        4. 仅从 `product_facts` 生成客观卖点；评论只可生成“用户反馈线索”。
        5. 按 [references/compliance-rules.md](references/compliance-rules.md) 拦截绝对化、医疗化、虚假稀缺和无证据比较。
        6. 输出人群内容矩阵：关注问题、证据卖点、异议回应、详情页结构、短视频角度和客服问题。

        ## 输出契约

        - `segments`：人群场景、样本量、加权证据、痛点、期望、异议和置信度。
        - `fact_ledger`：可使用的产品事实、来源和适用边界。
        - `content_matrix`：每个人群的内容重点、证据卖点和待验证项。
        - `compliance`：阻断文案、风险类别和安全改写方向。
        - `data_quality`：重复、隐私、缺失和样本偏差提示。

        ## 质量门禁

        - 单条评论、未核验评论和主观体验不得形成确定性产品功效。
        - 两条文本相同的评论按重复处理，不抬高需求频次。
        - 不基于受保护属性做价格歧视、排斥性营销或用户价值排序。
        - 运行 `python scripts/test_skill.py`；测试失败时停止交付。
        """,
    )
    write(
        root / "README.md",
        """
        # 评论人群卖点编排器

        面向商家运营、品牌内容、直播团队和客服主管，从评论中提炼真实使用场景与异议，再与产品参数、检测或说明材料对账，形成分人群内容矩阵。

        ## 快速验证

        ```bash
        python scripts/plan_review_content.py --input assets/example-input.json --output result.json
        python scripts/test_skill.py
        ```

        评论只能代表样本中的体验线索。发布前应人工核对商品事实、平台规则、广告合规要求和当前库存价格。
        """,
    )
    write(
        root / "需求定义卡.md",
        """
        # 需求定义卡

        | 项目 | 定义 |
        | --- | --- |
        | 目标用户 | 商家运营、品牌内容、直播团队、客服主管 |
        | 真实痛点 | 评论很多但难以区分真实需求、重复噪声和主观体验，卖点生成又容易脱离产品事实 |
        | 需求证据 | 需求系统的 782 条有效信号中最高频问题为价格敏感，主要画像为预算明确且正在评估购买的用户 |
        | 输入 | 产品事实、评论、场景标签、拟用文案 |
        | 输出 | 人群洞察、证据卖点、异议回应、内容矩阵、合规问题 |
        | 不做 | 不推断敏感属性，不制造疗效或第一名，不用单条评论证明功效 |
        | 合格标准 | 评论可回溯、事实与体验分离、重复去除、风险文案可见 |
        """,
    )
    write(
        root / "references" / "input-schema.md",
        """
        # 输入字段契约

        - `product_facts`：数组，每项含 `id`、`name`、`value`、`source`，可含 `verified`。
        - `reviews`：数组，每项含 `id`、`sku`、`text`，可含 `rating`、`verified_purchase`、`persona`、`scenario`、`pain_points`、`desired_outcomes`、`objections`。
        - `draft_claims`：准备发布的文案数组，用于合规扫描。

        人群和场景缺失时使用“未分类”。不得从昵称、头像或措辞猜测年龄、性别、健康状态、民族、宗教或收入。
        """,
    )
    write(
        root / "references" / "insight-rules.md",
        """
        # 用户洞察规则

        1. 相同商品、相同文本只计一次；已核验购买评论权重为 1，其他评论权重为 0.5。
        2. 至少两条独立评论支持同一人群场景，才标记中等或更高置信度。
        3. 评论用于描述“反馈中出现”“部分样本关注”，不得写成全体用户结论。
        4. 痛点、期望和异议分别统计，不能把“希望更轻”误写为“商品很轻”。
        5. 产品事实与评论矛盾时保留冲突，要求核验批次、型号和时间。
        """,
    )
    write(
        root / "references" / "compliance-rules.md",
        """
        # 内容合规规则

        阻断没有证据的绝对化、排名、保证结果、医疗诊断或治疗、虚假稀缺、贬低竞品和伪造用户证言。常见风险表达包括“百分之百”“全网第一”“彻底治愈”“永久有效”“最后一天”。

        安全改写应回到可核验事实，例如把“绝对静音”改为“产品材料标注的测试条件下噪声为某数值”，并保留来源、型号和测试条件。
        """,
    )
    write(
        root / "scripts" / "plan_review_content.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import argparse
        import json
        import re
        from collections import defaultdict
        from pathlib import Path


        EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
        PHONE_RE = re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")
        RISK_PATTERNS = {
            "absolute": re.compile(r"百分之百|100%|绝对|永久有效|零风险"),
            "ranking": re.compile(r"全网第一|行业第一|国家级|唯一"),
            "medical": re.compile(r"治愈|治疗|药到病除|根治|诊断"),
            "scarcity": re.compile(r"最后一天|仅剩最后|马上售罄"),
        }


        def values(raw: object) -> list[str]:
            if not isinstance(raw, list):
                return []
            return [str(value).strip() for value in raw if str(value).strip()]


        def normalize(value: object) -> str:
            return re.sub(r"\s+", "", str(value or "")).lower()


        def redact(value: object) -> tuple[str, bool]:
            text = str(value or "")
            risky = bool(EMAIL_RE.search(text) or PHONE_RE.search(text))
            text = EMAIL_RE.sub("[邮箱已脱敏]", text)
            text = PHONE_RE.sub("[手机号已脱敏]", text)
            return text, risky


        def analyze(payload: dict) -> dict:
            if not isinstance(payload, dict):
                raise ValueError("输入必须是 JSON 对象")
            facts = payload.get("product_facts", [])
            reviews = payload.get("reviews", [])
            draft_claims = payload.get("draft_claims", [])
            if not isinstance(facts, list) or not isinstance(reviews, list) or not isinstance(draft_claims, list):
                raise ValueError("product_facts、reviews、draft_claims 必须是数组")

            issues = []
            fact_ledger = []
            for index, raw in enumerate(facts, start=1):
                if not isinstance(raw, dict):
                    issues.append(f"fact-{index}: 不是对象")
                    continue
                item_id = str(raw.get("id") or f"fact-{index}")
                verified = raw.get("verified", True) is not False
                if not raw.get("source"):
                    verified = False
                    issues.append(f"{item_id}: 缺少事实来源")
                fact_ledger.append({
                    "id": item_id,
                    "name": str(raw.get("name") or "未命名事实"),
                    "value": str(raw.get("value") or "未提供"),
                    "source": str(raw.get("source") or "未提供"),
                    "verified": verified,
                })

            groups = defaultdict(lambda: {"review_ids": [], "weight": 0.0, "pain_points": defaultdict(float), "desired_outcomes": defaultdict(float), "objections": defaultdict(float)})
            seen = set()
            duplicate_count = 0
            privacy_risk_count = 0
            valid_review_count = 0
            for index, raw in enumerate(reviews, start=1):
                if not isinstance(raw, dict):
                    issues.append(f"review-{index}: 不是对象")
                    continue
                review_id = str(raw.get("id") or f"review-{index}")
                sku = str(raw.get("sku") or "unknown")
                text, risky = redact(raw.get("text"))
                privacy_risk_count += int(risky)
                identity = (sku, normalize(text))
                if identity in seen:
                    duplicate_count += 1
                    issues.append(f"{review_id}: 重复评论，未重复计数")
                    continue
                seen.add(identity)
                valid_review_count += 1
                persona = str(raw.get("persona") or "未分类人群")
                scenario = str(raw.get("scenario") or "未分类场景")
                key = f"{persona}｜{scenario}"
                weight = 1.0 if raw.get("verified_purchase") is True else 0.5
                group = groups[key]
                group["review_ids"].append(review_id)
                group["weight"] += weight
                for field in ("pain_points", "desired_outcomes", "objections"):
                    for value in values(raw.get(field)):
                        group[field][value] += weight

            segments = []
            verified_facts = [item for item in fact_ledger if item["verified"]]
            for key, group in groups.items():
                persona, scenario = key.split("｜", 1)
                count = len(group["review_ids"])
                confidence = "high" if count >= 5 and group["weight"] >= 4 else "medium" if count >= 2 else "low"
                top = lambda field: [item[0] for item in sorted(group[field].items(), key=lambda value: (-value[1], value[0]))[:3]]
                segments.append({
                    "persona": persona,
                    "scenario": scenario,
                    "sample_count": count,
                    "weighted_evidence": round(group["weight"], 2),
                    "confidence": confidence,
                    "review_ids": group["review_ids"],
                    "pain_points": top("pain_points"),
                    "desired_outcomes": top("desired_outcomes"),
                    "objections": top("objections"),
                })
            segments.sort(key=lambda item: (-item["weighted_evidence"], item["persona"], item["scenario"]))

            compliance_blockers = []
            for index, value in enumerate(draft_claims, start=1):
                text = str(value)
                for category, pattern in RISK_PATTERNS.items():
                    if pattern.search(text):
                        compliance_blockers.append({"index": index, "category": category, "text": text, "action": "删除承诺，改用带来源和条件的产品事实"})

            content_matrix = []
            fact_cards = [{"fact": f"{item['name']}：{item['value']}", "source": item["source"]} for item in verified_facts]
            for segment in segments:
                content_matrix.append({
                    "persona": segment["persona"],
                    "scenario": segment["scenario"],
                    "content_ready": segment["confidence"] in {"high", "medium"} and bool(fact_cards),
                    "opening_focus": segment["pain_points"][0] if segment["pain_points"] else "先补充明确痛点",
                    "evidence_selling_points": fact_cards[:3],
                    "objection_response_topics": segment["objections"],
                    "review_evidence_ids": segment["review_ids"],
                })

            return {
                "method_version": "1.0",
                "summary": {
                    "fact_count": len(fact_ledger),
                    "verified_fact_count": len(verified_facts),
                    "input_review_count": len(reviews),
                    "valid_review_count": valid_review_count,
                    "duplicate_count": duplicate_count,
                    "privacy_risk_count": privacy_risk_count,
                    "segment_count": len(segments),
                },
                "fact_ledger": fact_ledger,
                "segments": segments,
                "content_matrix": content_matrix,
                "compliance": {
                    "passed": not compliance_blockers,
                    "blockers": compliance_blockers,
                    "rule": "评论仅形成体验线索，客观卖点仅来自已核验产品事实",
                },
                "data_quality": {"issues": issues, "manual_review_required": True},
            }


        def main() -> int:
            parser = argparse.ArgumentParser()
            parser.add_argument("--input", required=True)
            parser.add_argument("--output")
            args = parser.parse_args()
            try:
                result = analyze(json.loads(Path(args.input).read_text(encoding="utf-8")))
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


        module_path = Path(__file__).with_name("plan_review_content.py")
        spec = importlib.util.spec_from_file_location("review_plan", module_path)
        assert spec and spec.loader
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)


        def base() -> dict:
            return {
                "product_facts": [{"id": "F1", "name": "净重", "value": "500 克", "source": "商品规格页", "verified": True}],
                "reviews": [
                    {"id": "R1", "sku": "S1", "text": "通勤携带方便", "verified_purchase": True, "persona": "通勤用户", "scenario": "日常携带", "pain_points": ["携带负担"], "desired_outcomes": ["更方便"], "objections": ["担心重量"]},
                    {"id": "R2", "sku": "S1", "text": "每天带着不占地方", "verified_purchase": True, "persona": "通勤用户", "scenario": "日常携带", "pain_points": ["携带负担"], "desired_outcomes": ["更方便"], "objections": ["担心体积"]},
                ],
                "draft_claims": ["规格页标注净重 500 克"],
            }


        def run() -> None:
            normal = module.analyze(base())
            assert normal["segments"][0]["confidence"] == "medium"
            assert normal["content_matrix"][0]["content_ready"] is True

            duplicate = base()
            duplicate["reviews"].append({**duplicate["reviews"][0], "id": "R3"})
            result = module.analyze(duplicate)
            assert result["summary"]["duplicate_count"] == 1

            single = base()
            single["reviews"] = single["reviews"][:1]
            result = module.analyze(single)
            assert result["segments"][0]["confidence"] == "low"

            risky = base()
            risky["draft_claims"] = ["全网第一，百分之百永久有效"]
            result = module.analyze(risky)
            assert result["compliance"]["passed"] is False
            assert len(result["compliance"]["blockers"]) >= 2

            privacy = base()
            privacy["reviews"][0]["text"] = "联系 13800138000 咨询"
            result = module.analyze(privacy)
            assert result["summary"]["privacy_risk_count"] == 1
            print("5 review-content tests passed")


        if __name__ == "__main__":
            run()
        ''',
    )
    write_json(
        root / "assets" / "example-input.json",
        {
            "product_facts": [
                {"id": "F-01", "name": "净重", "value": "500 克", "source": "商品规格页 2026-07-18", "verified": True},
                {"id": "F-02", "name": "容量", "value": "20 升", "source": "商品规格页 2026-07-18", "verified": True},
                {"id": "F-03", "name": "面料", "value": "聚酯纤维", "source": "商品标签", "verified": True},
            ],
            "reviews": [
                {"id": "R-01", "sku": "BAG-20", "text": "上下班装电脑和水杯刚好，重量可以接受。", "rating": 5, "verified_purchase": True, "persona": "通勤用户", "scenario": "工作日通勤", "pain_points": ["收纳杂乱"], "desired_outcomes": ["分区收纳"], "objections": ["担心自重"]},
                {"id": "R-02", "sku": "BAG-20", "text": "地铁通勤不想背太大的包，20 升够日常使用。", "rating": 4, "verified_purchase": True, "persona": "通勤用户", "scenario": "工作日通勤", "pain_points": ["包体过大"], "desired_outcomes": ["容量够用"], "objections": ["担心容量"]},
                {"id": "R-03", "sku": "BAG-20", "text": "短途出门能放替换衣物，但希望肩带更舒服。", "rating": 3, "verified_purchase": True, "persona": "短途出行用户", "scenario": "周末出行", "pain_points": ["肩带压力"], "desired_outcomes": ["短途收纳"], "objections": ["肩带舒适度"]},
                {"id": "R-04", "sku": "BAG-20", "text": "周末带一套衣物和洗漱用品空间够。", "rating": 4, "verified_purchase": False, "persona": "短途出行用户", "scenario": "周末出行", "pain_points": ["空间不足"], "desired_outcomes": ["短途收纳"], "objections": ["担心容量"]},
            ],
            "draft_claims": ["规格页标注净重 500 克，容量 20 升"],
        },
    )
    return root


def build_government_skill() -> Path:
    root = prepare_root("official-document-evidence-checker")
    write(
        root / "SKILL.md",
        """
        ---
        name: 公文事实依据核验器
        description: 核对公文草稿中的主体、数字、日期、政策依据和附件引用并生成修订清单；适用于通知、请示、报告、函、纪要和政策解读的定稿前检查，不适用于替代有权机关作法律解释；触发词：公文核验、依据审查、数字核对、政策引用、附件检查、发文校对、事实一致性
        ---

        # 公文事实依据核验器

        对公文中的可核验事实建立“主张—依据—位置”链路。缺少来源、来源失效或多处口径冲突时停止定稿，不擅自补造政策名称、文号、日期和数字。

        ## 输入门槛

        1. 接收 JSON，字段见 [references/input-schema.md](references/input-schema.md)。
        2. 至少提供公文元数据、事实主张和依据材料；没有依据材料时只做缺失检查。
        3. 每条事实主张必须标记位置、字段类型、键、值和 `evidence_ids`。
        4. 涉及个人信息、内部敏感事项或未公开材料时，先脱敏并确认处理权限。

        ## 工作流

        1. 校验标题、文种、发文机关、日期、主送对象等基础字段。
        2. 运行 `python scripts/check_document.py --input <输入文件> --output <核验结果>`。
        3. 按 [references/evidence-rules.md](references/evidence-rules.md) 检查依据是否存在、有效、与主张值一致。
        4. 对同一字段的不同值、正文与附件的冲突、过期依据和缺失附件生成阻断项。
        5. 按 [references/document-checklist.md](references/document-checklist.md) 给出逐项修订建议；没有证据时使用“待核实”，不得自动填值。
        6. 输出人工复核版公文、事实依据表、冲突表、附件清单和定稿决定。

        ## 输出契约

        - `metadata_check`：基础字段完整性。
        - `evidence_ledger`：依据标题、状态、生效时间和可支持内容。
        - `claim_checks`：公文位置、原值、证据、状态和修订动作。
        - `conflicts`：同一键的多值冲突和涉及位置。
        - `attachment_check`：正文引用与实际附件是否一致。
        - `release_decision`：可进入人工定稿或停止定稿。

        ## 安全边界

        - 不虚构文号、政策名称、主管机关意见、审批结果和领导批示。
        - 不把历史版本或已失效依据作为现行有效依据。
        - 不替代保密审查、合法性审查、行政决策和有权机关解释。
        - 运行 `python scripts/test_skill.py`；测试失败时停止交付。
        """,
    )
    write(
        root / "README.md",
        """
        # 公文事实依据核验器

        面向办公室文秘、政务服务、项目经办和合规辅助人员，在通知、请示、报告、函、纪要等材料定稿前，核对数字、日期、主体、政策依据和附件引用。

        ## 快速验证

        ```bash
        python scripts/check_document.py --input assets/example-input.json --output result.json
        python scripts/test_skill.py
        ```

        输出是定稿前辅助材料，仍需经办人、业务部门和有权审核人员复核。涉密、敏感和个人信息材料不得上传到未经批准的环境。
        """,
    )
    write(
        root / "需求定义卡.md",
        """
        # 需求定义卡

        | 项目 | 定义 |
        | --- | --- |
        | 目标用户 | 办公室文秘、政务服务人员、项目经办人、合规辅助人员 |
        | 真实痛点 | 公文数字、日期、主体、政策依据和附件分散核对，版本变化后容易出现引用失效或前后冲突 |
        | 场景证据 | 既有政务候选集中在采购歧义和办事材料，本方案补足通用公文定稿前的事实依据核验 |
        | 输入 | 公文元数据、事实主张、依据材料、附件清单 |
        | 输出 | 依据账本、主张核验、冲突表、附件检查、定稿决定 |
        | 不做 | 不伪造依据，不代替合法性和保密审查，不作有权解释 |
        | 合格标准 | 每项事实有位置和证据，失效依据可见，冲突不被静默消解 |
        """,
    )
    write(
        root / "references" / "input-schema.md",
        """
        # 输入字段契约

        - `document`：含 `title`、`document_type`、`issuing_body`、`date`、`recipients`。
        - `sources`：依据数组，每项含 `id`、`title`、`status`、`text`，可含 `effective_date`、`expiry_date`。
        - `claims`：事实数组，每项含 `id`、`location`、`field_type`、`key`、`value`、`evidence_ids`。
        - `attachment_references`：正文引用的附件标识数组。
        - `attachments`：实际附件数组，每项含 `id`、`name`。

        `status` 使用 `active`、`expired`、`draft`、`unknown`。无法确定时必须使用 `unknown`，不得默认有效。
        """,
    )
    write(
        root / "references" / "evidence-rules.md",
        """
        # 事实依据规则

        1. 数字、日期、文号、主体和期限必须能在有效依据中找到对应值。
        2. 叙述性主张可以由多条依据共同支撑，但要标明推断范围。
        3. `expired`、`draft`、`unknown` 依据不得单独支撑现行确定性要求。
        4. 同一 `key` 出现多个不同值时列为冲突，不自动选择较新或更大的值。
        5. 正文引用的附件必须实际存在；未引用但存在的附件列为提醒，不自动删除。
        6. 缺少证据时建议写“待核实”或删除，不自动补造。
        """,
    )
    write(
        root / "references" / "document-checklist.md",
        """
        # 定稿前检查

        - 标题是否准确反映事项，文种是否适配行文关系。
        - 发文机关、主送对象、日期和落款是否完整一致。
        - 政策名称、文号、效力状态和引用条款是否核对原文。
        - 金额、比例、人数、期限、地址和联系方式是否逐项复核。
        - 正文、表格和附件是否使用同一口径。
        - 是否存在个人信息、内部敏感事项、未公开决策或涉密内容。
        - 修订后是否再次执行全量核验并留存版本。
        """,
    )
    write(
        root / "scripts" / "check_document.py",
        r'''
        #!/usr/bin/env python3
        from __future__ import annotations

        import argparse
        import json
        import re
        from collections import defaultdict
        from pathlib import Path


        REQUIRED_METADATA = ["title", "document_type", "issuing_body", "date", "recipients"]
        STRICT_TYPES = {"number", "date", "document_number", "organization", "deadline", "amount", "percentage"}
        PHONE_RE = re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")
        ID_RE = re.compile(r"(?<!\d)\d{17}[0-9Xx](?!\d)")


        def analyze(payload: dict) -> dict:
            if not isinstance(payload, dict):
                raise ValueError("输入必须是 JSON 对象")
            document = payload.get("document", {})
            sources = payload.get("sources", [])
            claims = payload.get("claims", [])
            attachments = payload.get("attachments", [])
            references = payload.get("attachment_references", [])
            if not isinstance(document, dict) or not isinstance(sources, list) or not isinstance(claims, list):
                raise ValueError("document 必须是对象，sources 和 claims 必须是数组")
            if not isinstance(attachments, list) or not isinstance(references, list):
                raise ValueError("attachments 和 attachment_references 必须是数组")

            missing_metadata = [field for field in REQUIRED_METADATA if not str(document.get(field) or "").strip()]
            blockers = [f"缺少公文元数据: {field}" for field in missing_metadata]
            warnings = []
            source_map = {}
            evidence_ledger = []
            for index, raw in enumerate(sources, start=1):
                if not isinstance(raw, dict):
                    warnings.append(f"source-{index}: 不是对象")
                    continue
                source_id = str(raw.get("id") or f"source-{index}")
                status = str(raw.get("status") or "unknown")
                if status not in {"active", "expired", "draft", "unknown"}:
                    status = "unknown"
                    warnings.append(f"{source_id}: 未知依据状态")
                item = {
                    "id": source_id,
                    "title": str(raw.get("title") or "未命名依据"),
                    "status": status,
                    "effective_date": str(raw.get("effective_date") or "未提供"),
                    "expiry_date": str(raw.get("expiry_date") or "未提供"),
                    "text": str(raw.get("text") or ""),
                }
                source_map[source_id] = item
                evidence_ledger.append({key: value for key, value in item.items() if key != "text"})

            claim_checks = []
            values_by_key = defaultdict(list)
            sensitive_count = 0
            for index, raw in enumerate(claims, start=1):
                if not isinstance(raw, dict):
                    warnings.append(f"claim-{index}: 不是对象")
                    continue
                claim_id = str(raw.get("id") or f"claim-{index}")
                location = str(raw.get("location") or "未提供位置")
                field_type = str(raw.get("field_type") or "narrative")
                key = str(raw.get("key") or claim_id)
                value = str(raw.get("value") or "")
                refs = raw.get("evidence_ids", [])
                refs = [str(item) for item in refs] if isinstance(refs, list) else []
                valid_sources = [source_map[item] for item in refs if item in source_map]
                missing_refs = [item for item in refs if item not in source_map]
                active_sources = [item for item in valid_sources if item["status"] == "active"]
                inactive_sources = [item for item in valid_sources if item["status"] != "active"]
                status = "supported"
                reasons = []
                if missing_refs:
                    status = "blocked"
                    reasons.append(f"引用不存在: {','.join(missing_refs)}")
                if not active_sources:
                    status = "blocked"
                    reasons.append("没有现行有效依据")
                if inactive_sources:
                    reasons.append("包含非现行有效依据: " + ",".join(item["id"] for item in inactive_sources))
                if field_type in STRICT_TYPES and active_sources and not any(value and value in item["text"] for item in active_sources):
                    status = "blocked"
                    reasons.append("主张值未在有效依据原文中找到")
                if PHONE_RE.search(value) or ID_RE.search(value):
                    sensitive_count += 1
                    status = "blocked"
                    reasons.append("包含需脱敏的个人信息")
                if status == "blocked":
                    blockers.append(f"{claim_id}: {'；'.join(reasons)}")
                values_by_key[key].append({"claim_id": claim_id, "value": value, "location": location})
                claim_checks.append({
                    "id": claim_id,
                    "location": location,
                    "field_type": field_type,
                    "key": key,
                    "value": "[个人信息待脱敏]" if PHONE_RE.search(value) or ID_RE.search(value) else value,
                    "evidence_ids": [item["id"] for item in valid_sources],
                    "status": status,
                    "reasons": reasons,
                    "action": "保留并人工复核" if status == "supported" else "标记待核实，补齐有效依据后再定稿",
                })

            conflicts = []
            for key, items in values_by_key.items():
                unique = {item["value"] for item in items}
                if len(unique) > 1:
                    conflicts.append({"key": key, "values": sorted(unique), "claims": items})
                    blockers.append(f"字段 {key} 存在多个不同值")

            attachment_ids = {str(item.get("id")) for item in attachments if isinstance(item, dict) and item.get("id")}
            referenced_ids = {str(item) for item in references}
            missing_attachments = sorted(referenced_ids - attachment_ids)
            unreferenced_attachments = sorted(attachment_ids - referenced_ids)
            if missing_attachments:
                blockers.append("正文引用但未提供附件: " + ",".join(missing_attachments))
            if unreferenced_attachments:
                warnings.append("存在未在正文引用的附件: " + ",".join(unreferenced_attachments))

            unique_blockers = list(dict.fromkeys(blockers))
            return {
                "method_version": "1.0",
                "metadata_check": {"passed": not missing_metadata, "missing": missing_metadata},
                "summary": {
                    "source_count": len(evidence_ledger),
                    "claim_count": len(claim_checks),
                    "blocker_count": len(unique_blockers),
                    "conflict_count": len(conflicts),
                    "sensitive_claim_count": sensitive_count,
                },
                "evidence_ledger": evidence_ledger,
                "claim_checks": claim_checks,
                "conflicts": conflicts,
                "attachment_check": {
                    "missing": missing_attachments,
                    "unreferenced": unreferenced_attachments,
                    "passed": not missing_attachments,
                },
                "warnings": warnings,
                "blockers": unique_blockers,
                "release_decision": "可进入人工定稿" if not unique_blockers else "停止定稿，先修复阻断项",
            }


        def main() -> int:
            parser = argparse.ArgumentParser()
            parser.add_argument("--input", required=True)
            parser.add_argument("--output")
            args = parser.parse_args()
            try:
                result = analyze(json.loads(Path(args.input).read_text(encoding="utf-8")))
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


        module_path = Path(__file__).with_name("check_document.py")
        spec = importlib.util.spec_from_file_location("document_check", module_path)
        assert spec and spec.loader
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)


        def base() -> dict:
            return {
                "document": {"title": "关于开展材料报送的通知", "document_type": "通知", "issuing_body": "示例单位", "date": "2026-07-19", "recipients": "各部门"},
                "sources": [{"id": "S1", "title": "工作安排", "status": "active", "text": "材料报送截止日期为2026年7月25日，责任部门为办公室。"}],
                "claims": [
                    {"id": "C1", "location": "正文第二段", "field_type": "deadline", "key": "报送截止日期", "value": "2026年7月25日", "evidence_ids": ["S1"]},
                    {"id": "C2", "location": "正文第三段", "field_type": "organization", "key": "责任部门", "value": "办公室", "evidence_ids": ["S1"]},
                ],
                "attachment_references": ["A1"],
                "attachments": [{"id": "A1", "name": "材料清单"}],
            }


        def run() -> None:
            normal = module.analyze(base())
            assert normal["release_decision"] == "可进入人工定稿"

            unsupported = base()
            unsupported["claims"][0]["value"] = "2026年7月30日"
            result = module.analyze(unsupported)
            assert any("未在有效依据" in value for value in result["blockers"])

            expired = base()
            expired["sources"][0]["status"] = "expired"
            result = module.analyze(expired)
            assert any("没有现行有效依据" in value for value in result["blockers"])

            conflict = base()
            conflict["claims"].append({"id": "C3", "location": "附件", "field_type": "deadline", "key": "报送截止日期", "value": "2026年7月26日", "evidence_ids": ["S1"]})
            result = module.analyze(conflict)
            assert result["summary"]["conflict_count"] == 1

            attachment = base()
            attachment["attachment_references"] = ["A2"]
            result = module.analyze(attachment)
            assert result["attachment_check"]["passed"] is False

            sensitive = base()
            sensitive["claims"][0]["value"] = "联系人手机号13800138000"
            result = module.analyze(sensitive)
            assert result["summary"]["sensitive_claim_count"] == 1
            assert "13800138000" not in result["claim_checks"][0]["value"]
            print("6 document-evidence tests passed")


        if __name__ == "__main__":
            run()
        ''',
    )
    write_json(
        root / "assets" / "example-input.json",
        {
            "document": {
                "title": "关于开展年度项目材料报送工作的通知",
                "document_type": "通知",
                "issuing_body": "示例单位办公室",
                "date": "2026-07-19",
                "recipients": "各业务部门",
            },
            "sources": [
                {"id": "S-01", "title": "年度项目工作安排", "status": "active", "effective_date": "2026-07-01", "text": "各部门应于2026年7月25日前报送项目材料，责任部门为办公室。"},
                {"id": "S-02", "title": "材料清单说明", "status": "active", "effective_date": "2026-07-05", "text": "报送材料包括项目总结、数据表和证明附件。"},
            ],
            "claims": [
                {"id": "C-01", "location": "正文第二段", "field_type": "deadline", "key": "报送截止日期", "value": "2026年7月25日", "evidence_ids": ["S-01"]},
                {"id": "C-02", "location": "正文第二段", "field_type": "organization", "key": "责任部门", "value": "办公室", "evidence_ids": ["S-01"]},
                {"id": "C-03", "location": "附件说明", "field_type": "narrative", "key": "报送材料", "value": "项目总结、数据表和证明附件", "evidence_ids": ["S-02"]},
            ],
            "attachment_references": ["A-01"],
            "attachments": [{"id": "A-01", "name": "年度项目材料清单"}],
        },
    )
    return root


def generate_examples(roots: list[Path]) -> None:
    commands = [
        [sys.executable, str(roots[0] / "scripts" / "package_case.py"), "--input", str(roots[0] / "assets" / "example-input.json"), "--output", str(roots[0] / "assets" / "example-output.json")],
        [sys.executable, str(roots[1] / "scripts" / "plan_review_content.py"), "--input", str(roots[1] / "assets" / "example-input.json"), "--output", str(roots[1] / "assets" / "example-output.json")],
        [sys.executable, str(roots[2] / "scripts" / "check_document.py"), "--input", str(roots[2] / "assets" / "example-input.json"), "--output", str(roots[2] / "assets" / "example-output.json")],
    ]
    environment = {**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1"}
    for command, root in zip(commands, roots):
        completed = subprocess.run(command, cwd=root, env=environment, text=True, encoding="utf-8", capture_output=True, timeout=60, check=False)
        if completed.returncode != 0:
            raise RuntimeError(f"Example generation failed for {root}: {completed.stdout}\n{completed.stderr}")


def main() -> int:
    roots = [build_content_skill(), build_ecommerce_skill(), build_government_skill()]
    generate_examples(roots)
    print(json.dumps({"passed": True, "skills": [str(root) for root in roots]}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
