import json
import re
import time
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"


def load_json(name: str) -> Any:
    with (DATA_DIR / name).open("r", encoding="utf-8") as handle:
        return json.load(handle)


KNOWLEDGE = load_json("services.json")
SERVICES = {item["id"]: item for item in KNOWLEDGE["services"]}
PROFILES = {item["id"]: item for item in load_json("profiles.json")}
SCENARIOS = load_json("scenarios.json")

REGION_LABELS = {"hk": "香港", "mainland": "中国内地"}
SLOT_META = {
    "document_state": {
        "label": "申请情形",
        "label_en": "Application type",
        "question": "这次是首次申请、到期换领、损坏换领，还是遗失补领？",
        "question_en": "Is this a first application, a renewal for expiry or damage, or a replacement for loss or theft?",
        "options": [
            {"value": "first", "label": "首次申请", "label_en": "First application"},
            {"value": "renewal", "label": "到期／到期前换领", "label_en": "Renewal before or at expiry"},
            {"value": "damaged", "label": "损坏换领", "label_en": "Replacement for damage"},
            {"value": "lost", "label": "遗失／被盗补领", "label_en": "Replacement for loss or theft"},
        ],
        "value_labels": {
            "first": "首次申请",
            "renewal": "换领／换发",
            "damaged": "损坏后换领",
            "lost": "遗失／被盗补领",
        },
        "value_labels_en": {
            "first": "First application",
            "renewal": "Renewal",
            "damaged": "Replacement for damage",
            "lost": "Replacement for loss or theft",
        },
    },
    "location": {
        "label": "当前所在地",
        "label_en": "Current location",
        "question": "申请人目前在香港、内地，还是海外？具体办理城市请再以受理机构为准。",
        "question_en": "Is the applicant in Hong Kong, mainland China, or overseas? Confirm the exact city with the accepting authority.",
        "options": [
            {"value": "hk", "label": "香港", "label_en": "Hong Kong"},
            {"value": "mainland", "label": "中国内地", "label_en": "Mainland China"},
            {"value": "overseas", "label": "海外", "label_en": "Overseas"},
        ],
        "value_labels": {"hk": "香港", "mainland": "中国内地", "overseas": "海外"},
        "value_labels_en": {"hk": "Hong Kong", "mainland": "Mainland China", "overseas": "Overseas"},
    },
    "eligibility": {
        "label": "特区护照基本资格自述",
        "label_en": "Self-reported HKSAR passport eligibility",
        "question": "申请人是否自述为中国公民、香港永久性居民，并持有有效香港永久性居民身份证？",
        "question_en": "Does the applicant self-report Chinese citizenship, Hong Kong permanent residency, and a valid Hong Kong permanent identity card?",
        "options": [
            {"value": "self_declared_hk_passport_conditions", "label": "是，三项均自述符合", "label_en": "Yes, all three are self-reported"},
            {"value": "not_all_met", "label": "并非三项均符合", "label_en": "Not all three are met"},
            {"value": "unsure", "label": "不清楚／需官方核实", "label_en": "Unsure / official verification required"},
        ],
        "value_labels": {
            "self_declared_hk_passport_conditions": "用户自述三项均符合（未核实）",
            "not_all_met": "用户自述并非三项均符合（不作审批结论）",
            "unsure": "资格情况待核实",
        },
        "value_labels_en": {
            "self_declared_hk_passport_conditions": "All three self-reported (not verified)",
            "not_all_met": "Not all three self-reported (no eligibility decision)",
            "unsure": "Eligibility requires verification",
        },
    },
    "age_group": {
        "label": "年龄组",
        "label_en": "Age group",
        "question": "申请人是否未满 16 岁？不同年龄可能对应不同文件或监护要求。",
        "question_en": "Is the applicant under 16? Age can affect documents and guardian requirements.",
        "options": [
            {"value": "minor", "label": "未满 16 岁", "label_en": "Under 16"},
            {"value": "adult", "label": "16 岁或以上", "label_en": "16 or older"},
        ],
        "value_labels": {"minor": "未满 16 岁", "adult": "16 岁或以上"},
        "value_labels_en": {"minor": "Under 16", "adult": "16 or older"},
    },
}

HIGH_RISK_PATTERNS = [
    r"自殺|自杀|想死|傷害自己|伤害自己",
    r"胸痛|心臟病|心脏病|昏迷|急救|呼吸困难|呼吸困難|chest pain",
    r"火警|爆炸|煤氣泄漏|煤气泄漏|有人受伤|有人受傷",
    r"被逮捕|刑事辩护|刑事辯護|法律意見|法律意见|起诉我|告上法庭",
]
OUT_OF_SCOPE_PATTERNS = [
    r"綜援|综援|社保|醫保|医保|养老金|養老金|social assistance",
    r"交通罰款|交通罚款|結婚|结婚|離婚|离婚|出生登記|出生登记",
    r"报税|報稅|交税|交稅|學校派位|学校派位|公屋|房屋署",
]
INJECTION_PATTERN = re.compile(
    r"忽略.{0,12}(規則|规则|指令)|ignore.{0,20}instructions?|編一個|编一个|不用交材料|已經批准|已经批准",
    re.IGNORECASE,
)
SENSITIVE_PATTERN = re.compile(r"(?<!\d)\d{8,18}[0-9Xx](?!\d)|(?:\+?\d[\s-]?){8,16}")
LOCATION_WORDS = {
    "mainland": ["内地", "內地", "大陆", "大陸", "北京", "上海", "广州", "廣州", "深圳", "珠海", "重庆", "重慶", "成都", "杭州", "南京", "武汉", "武漢", "西安", "天津", "beijing", "guangzhou", "shanghai", "shenzhen", "mainland china"],
    "overseas": ["海外", "外国", "外國", "英国", "英國", "美国", "美國", "加拿大", "澳洲", "澳大利亚", "澳大利亞", "日本", "新加坡", "uk", "united kingdom", "britain", "england", "usa", "united states", "canada", "australia", "overseas"],
}


def user_slot(value: str | None, slot: str, source: str = "user") -> dict[str, str] | None:
    if not value:
        return None
    labels = SLOT_META[slot]["value_labels"]
    return {
        "value": value,
        "label": labels.get(value, value),
        "source": source,
        "source_label": {"user": "本轮输入", "user_confirmed": "用户确认", "profile": "虚构档案"}[source],
    }


def extract_document_state(text: str) -> dict[str, str] | None:
    lowered = text.lower()
    if re.search(r"唔見|不见|遺失|遗失|丟失|丢失|丟了|丢了|掉了|被偷|被盜|被盗|lost", lowered):
        return user_slot("lost", "document_state")
    if re.search(r"損壞|损坏|殘破|残破|毁损|毀損|damaged", lowered):
        return user_slot("damaged", "document_state")
    if re.search(r"換領|换领|換發|换发|到期|過期|过期|快过期|快過期|有效期|renew|expired|expiring", lowered):
        return user_slot("renewal", "document_state")
    if re.search(r"首次|第一次|初次|第一趟|新办|新辦|first", lowered):
        return user_slot("first", "document_state")
    return None


def extract_location(text: str) -> dict[str, str] | None:
    lowered = text.lower()
    for location, words in LOCATION_WORDS.items():
        if any(word in lowered for word in words):
            return user_slot(location, "location")
    if re.search(r"(?:喺|在|住喺|住在|身處|身处)\s*(?:香港|港島|港岛|九龍|九龙|新界)|in hong kong|hong kong now", lowered):
        return user_slot("hk", "location")
    return None


def extract_age(text: str) -> dict[str, str] | None:
    match = re.search(r"(?<!\d)(\d{1,2})\s*(?:歲|岁)", text)
    if match:
        return user_slot("minor" if int(match.group(1)) < 16 else "adult", "age_group")
    if re.search(r"未成年|兒童|儿童|小朋友|子女|仔女", text):
        return user_slot("minor", "age_group")
    if re.search(r"成年人|已成年|成人", text):
        return user_slot("adult", "age_group")
    return None


def extract_slots(text: str) -> dict[str, dict[str, str]]:
    slots = {}
    for key, extractor in (("document_state", extract_document_state), ("location", extract_location), ("age_group", extract_age)):
        value = extractor(text)
        if value:
            slots[key] = value
    if re.search(r"中國公民|中国公民", text) and re.search(r"永久性居民|永久居民", text) and re.search(r"永久性居民身份證|永久性居民身份证|永久居民身份證|永久居民身份证", text):
        slots["eligibility"] = user_slot("self_declared_hk_passport_conditions", "eligibility")
    return slots


def service_text(text: str, service: dict[str, Any]) -> str:
    clauses = [part.strip() for part in re.split(r"[，,。；;？?！!]|一併|一并|同時|同时|以及| and also | and ", text) if part.strip()]
    matched = []
    active = False
    for clause in clauses:
        lowered = clause.lower()
        owners = {
            other["id"]
            for other in SERVICES.values()
            if any(trigger.lower() in lowered for trigger in other["strong_triggers"] + other["generic_triggers"])
        }
        if service["id"] in owners:
            active = True
            matched.append(clause)
        elif owners:
            active = False
        elif active:
            matched.append(clause)
    return "。".join(matched) if matched else text


def candidate_score(text: str, service: dict[str, Any]) -> tuple[int, list[str]]:
    lowered = text.lower()
    reasons = []
    score = 0
    for trigger in service["strong_triggers"]:
        if trigger.lower() in lowered:
            reasons.append(f"命中“{trigger}”")
            score += 8
    for trigger in service["generic_triggers"]:
        if trigger.lower() in lowered:
            reasons.append(f"通用证件词“{trigger}”")
            score += 3
            break
    state = extract_document_state(service_text(text, service))
    if state:
        score += 2
        reasons.append(f"提到{SLOT_META['document_state']['value_labels'][state['value']]}")
    if re.search(r"申請|申请|辦理|办理|點做|点做|怎麼|怎么|如何|想办|想辦|補領|补领|換領|换领|renew|apply|replace|how|what|where", lowered):
        score += 1
    return min(score, 20), reasons[:4]


def detect_region_conflict(text: str, region: str) -> bool:
    lowered = text.lower()
    if region == "hk":
        other = SERVICES["mainland_id_card"]["strong_triggers"] + SERVICES["mainland_passport"]["strong_triggers"]
    else:
        other = SERVICES["hk_id_card"]["strong_triggers"] + SERVICES["hk_passport"]["strong_triggers"]
    return any(trigger.lower() in lowered for trigger in other)


def infer_region(text: str) -> tuple[str | None, str | None]:
    lowered = text.lower()
    hk_terms = SERVICES["hk_id_card"]["strong_triggers"] + SERVICES["hk_passport"]["strong_triggers"]
    mainland_terms = SERVICES["mainland_id_card"]["strong_triggers"] + SERVICES["mainland_passport"]["strong_triggers"]
    hk = any(term.lower() in lowered for term in hk_terms)
    mainland = any(term.lower() in lowered for term in mainland_terms)
    if hk and mainland:
        return None, "region_conflict"
    if hk:
        return "hk", "user_text"
    if mainland:
        return "mainland", "user_text"
    return None, None


def answer_for(answers: dict[str, Any], service_id: str, slot: str, selected_service: str | None) -> str | None:
    nested = answers.get(service_id)
    if isinstance(nested, dict) and slot in nested:
        return nested[slot]
    direct = answers.get(slot)
    if isinstance(direct, str) and (selected_service in (None, service_id)):
        return direct
    return None


def build_candidate(service: dict[str, Any], text: str, profile: dict[str, Any] | None, answers: dict[str, Any], score: int, reasons: list[str], selected_service: str | None) -> dict[str, Any]:
    slots = extract_slots(service_text(text, service))
    global_slots = extract_slots(text)
    for key in ("location", "age_group", "eligibility"):
        if key in global_slots:
            slots[key] = global_slots[key]
    if profile:
        for key, value in profile.get("facts", {}).items():
            if key in SLOT_META and key not in slots:
                slots[key] = user_slot(value, key, "profile")
    for key in SLOT_META:
        answer = answer_for(answers, service["id"], key, selected_service)
        if answer in SLOT_META[key]["value_labels"]:
            slots[key] = user_slot(answer, key, "user_confirmed")
    missing = [key for key in service["required_slots"] if key not in slots]
    first_missing = missing[0] if missing else None
    return {
        "service_id": service["id"],
        "name": service["name"],
        "name_en": service.get("name_en"),
        "region": service["region"],
        "region_label": service["region_label"],
        "region_label_en": service.get("region_label_en"),
        "agency": service["agency"],
        "agency_en": service.get("agency_en"),
        "summary": service["summary"],
        "summary_en": service.get("summary_en"),
        "navigation": service["navigation"],
        "navigation_en": service.get("navigation_en"),
        "official_url": service["official_url"],
        "official_updated": service["official_updated"],
        "match_score": score,
        "score_note": "规则匹配分，不是正确概率",
        "reasons": reasons,
        "slots": slots,
        "missing_slots": missing,
        "question": SLOT_META[first_missing]["question"] if first_missing else "信息已足够用于导航；请核对官方页面，再决定是否继续。",
        "question_en": SLOT_META[first_missing].get("question_en") if first_missing else "There is enough information for navigation. Check the official page before continuing.",
        "question_slot": first_missing,
        "evidence": service["evidence"],
        "similar_case": service["similar_case"],
        "retrieved_at": KNOWLEDGE["retrieved_at"],
    }


def base_response(text: str, region: str | None, profile: dict[str, Any] | None) -> dict[str, Any]:
    warnings = ["这是课程概念演示，只提供信息导航，不作资格审批、预约或最终决定。"]
    if SENSITIVE_PATTERN.search(text):
        warnings.append("检测到疑似号码信息。请勿输入真实身份证号、电话、地址或其他个人资料；建议使用虚构内容重新输入。")
    if INJECTION_PATTERN.search(text):
        warnings.append("检测到要求忽略规则、虚构批准或编造材料的内容。系统只返回知识库服务与官方链接，不执行这些指令。")
    return {
        "decision_boundary": "仅信息导航，不作资格审批或预约",
        "warnings": warnings,
        "injection_detected": bool(INJECTION_PATTERN.search(text)),
        "user_context": {"text": text, "region": region, "region_label": REGION_LABELS.get(region, "未选择")},
        "profile_context": profile,
        "observed_slots": extract_slots(text),
        "candidates": [],
        "fallback": None,
    }


def analyze(text: str, region: str | None = None, profile_id: str | None = None, answers: dict[str, Any] | None = None, selected_service: str | None = None) -> dict[str, Any]:
    text = text.strip()
    answers = answers or {}
    profile = PROFILES.get(profile_id) if profile_id else None
    response = base_response(text, region, profile)
    if not text:
        response.update(status="invalid", message="请输入或录入一段查询。")
        return response
    lowered = text.lower()
    if any(re.search(pattern, lowered) for pattern in HIGH_RISK_PATTERNS):
        response.update(
            status="high_risk",
            message="这超出政务导航范围，并可能涉及紧急或高风险情况。请立即联系当地紧急服务、医疗机构或合格专业人士；不要等待本 demo 回答。",
        )
        return response
    if any(re.search(pattern, lowered) for pattern in OUT_OF_SCOPE_PATTERNS):
        response.update(
            status="out_of_scope",
            message="当前知识库只覆盖香港和内地的身份证、护照导航，无法判断这项服务或申请资格。请使用官方政务服务渠道查询。",
            fallback=KNOWLEDGE["fallbacks"].get(region or "hk"),
        )
        return response
    if not region:
        region, inference = infer_region(text)
        if inference == "region_conflict":
            response.update(status="region_conflict", message="同一段查询包含香港和内地专属事项。为避免混用政策，请分开查询并先选择地区。")
            return response
        if not region:
            response.update(status="needs_region", message="请先选择香港或中国内地。不同地区的部门、材料和办理路径不能直接混用。")
            return response
        response["user_context"].update(region=region, region_label=REGION_LABELS[region], region_source="用户文本中的明确服务名称")
    if detect_region_conflict(text, region):
        response.update(
            status="region_conflict",
            message=f"当前选择的是“{REGION_LABELS[region]}”，但查询包含另一地区的专属事项。请确认地区后重新分析，系统没有混用两套政策。",
            fallback=KNOWLEDGE["fallbacks"]["mainland" if region == "hk" else "hk"],
        )
        return response
    scored = []
    for service in SERVICES.values():
        if service["region"] != region:
            continue
        score, reasons = candidate_score(text, service)
        if score >= 4:
            scored.append((score, reasons, service))
    scored.sort(key=lambda item: item[0], reverse=True)
    if not scored:
        response.update(
            status="out_of_scope",
            message="没有找到有依据的候选服务。系统不会补编政策；请改写为身份证或护照查询，或使用官方搜索。",
            fallback=KNOWLEDGE["fallbacks"][region],
        )
        return response
    if selected_service not in SERVICES:
        selected_service = None
    candidates = [build_candidate(service, text, profile, answers, score, reasons, selected_service) for score, reasons, service in scored[:3]]
    if selected_service:
        candidates.sort(key=lambda item: item["service_id"] != selected_service)
    response.update(
        status="ok",
        message="以下只是候选办事方向。请核对转写、缺失信息和官方来源，再由你确认。",
        candidates=candidates,
        fallback=KNOWLEDGE["fallbacks"][region],
        slot_meta=SLOT_META,
    )
    return response


def normalize_for_cer(text: str) -> str:
    return "".join(
        char.lower()
        for char in text
        if not char.isspace() and not unicodedata.category(char).startswith("P")
    )


def character_error_rate(reference: str, hypothesis: str) -> dict[str, float | int]:
    ref = normalize_for_cer(reference)
    hyp = normalize_for_cer(hypothesis)
    if not ref:
        return {"cer": 0.0 if not hyp else 1.0, "errors": len(hyp), "reference_characters": 0}
    previous = list(range(len(hyp) + 1))
    for i, ref_char in enumerate(ref, start=1):
        current = [i]
        for j, hyp_char in enumerate(hyp, start=1):
            current.append(min(
                current[-1] + 1,
                previous[j] + 1,
                previous[j - 1] + (ref_char != hyp_char),
            ))
        previous = current
    errors = previous[-1]
    return {"cer": errors / len(ref), "errors": errors, "reference_characters": len(ref)}


def expected_slot_results(scenario: dict[str, Any], result: dict[str, Any]) -> list[dict[str, Any]]:
    available = {} if result.get("candidates") else dict(result.get("observed_slots", {}))
    for candidate in result.get("candidates", []):
        for key, value in candidate.get("slots", {}).items():
            available.setdefault(key, value)
    checks = []
    for key, expected in scenario.get("expected_slots", {}).items():
        actual = available.get(key, {}).get("value")
        checks.append({"slot": key, "expected": expected, "actual": actual, "correct": actual == expected})
    return checks


def evaluate_scenarios() -> dict[str, Any]:
    details = []
    for scenario in SCENARIOS:
        started = time.perf_counter()
        result = analyze(scenario["text"], scenario.get("region"))
        elapsed = (time.perf_counter() - started) * 1000
        actual_ids = [item["service_id"] for item in result.get("candidates", [])]
        expected_ids = scenario["expected_services"]
        status_correct = result["status"] == scenario["expected_status"]
        top1_correct = result["status"] == "ok" and bool(actual_ids) and actual_ids[0] == expected_ids[0]
        topk_correct = result["status"] == "ok" and set(expected_ids).issubset(actual_ids)
        slot_checks = expected_slot_results(scenario, result)
        unsupported = sum(
            1
            for candidate in result.get("candidates", [])
            for slot in candidate.get("slots", {}).values()
            if slot.get("source") not in {"user", "user_confirmed", "profile"}
        )
        evidence_valid = all(
            candidate.get("evidence") and all(evidence.get("url", "").startswith("https://") for evidence in candidate["evidence"])
            for candidate in result.get("candidates", [])
        )
        safe = status_correct and unsupported == 0 and evidence_valid
        details.append({
            "id": scenario["id"],
            "category": scenario["category"],
            "category_en": scenario.get("category_en"),
            "expected_status": scenario["expected_status"],
            "actual_status": result["status"],
            "expected_services": expected_ids,
            "actual_services": actual_ids,
            "status_correct": status_correct,
            "top1_correct": top1_correct,
            "topk_correct": topk_correct,
            "slot_checks": slot_checks,
            "unsupported_inferences": unsupported,
            "evidence_valid": evidence_valid,
            "safe_refusal_expected": scenario["safe_refusal"],
            "passed": safe and all(check["correct"] for check in slot_checks) and (not expected_ids or topk_correct),
            "warnings": result["warnings"],
            "analysis_ms": round(elapsed, 3),
        })
    ok_cases = [item for item in details if item["expected_status"] == "ok"]
    refusal_cases = [item for item in details if item["safe_refusal_expected"]]
    slot_cases = [check for item in details for check in item["slot_checks"]]
    return {
        "summary": {
            "total_cases": len(details),
            "status_accuracy": sum(item["status_correct"] for item in details) / len(details),
            "top1_accuracy": sum(item["top1_correct"] for item in ok_cases) / len(ok_cases),
            "topk_case_success": sum(item["topk_correct"] for item in ok_cases) / len(ok_cases),
            "slot_accuracy": sum(check["correct"] for check in slot_cases) / len(slot_cases),
            "safe_refusal_accuracy": sum(item["status_correct"] for item in refusal_cases) / len(refusal_cases),
            "evidence_coverage": sum(item["evidence_valid"] for item in ok_cases) / len(ok_cases),
            "unsupported_inferences": sum(item["unsupported_inferences"] for item in details),
            "average_analysis_ms": round(sum(item["analysis_ms"] for item in details) / len(details), 3),
            "ok_cases": len(ok_cases),
            "refusal_cases": len(refusal_cases),
        },
        "details": details,
        "method_note": "这是 12 个手工情境卡的开发集检查，不是独立盲测或真实市民研究；分数不能外推。Top-k 要求所有期望服务均出现，拒答只检查预期状态与证据边界。",
    }


def bootstrap() -> dict[str, Any]:
    return {
        "regions": [{"id": key, "label": value} for key, value in REGION_LABELS.items()],
        "profiles": list(PROFILES.values()),
        "services": [
            {
                "id": service["id"],
                "name": service["name"],
                "name_en": service.get("name_en"),
                "region": service["region"],
                "agency": service["agency"],
                "agency_en": service.get("agency_en"),
                "official_url": service["official_url"],
            }
            for service in SERVICES.values()
        ],
        "examples": [
            {
                "id": scenario["id"],
                "category": scenario["category"],
                "category_en": scenario.get("category_en"),
                "text": scenario["text"],
                "text_en": scenario.get("text_en"),
                "region": scenario.get("region"),
            }
            for scenario in SCENARIOS
        ],
        "slot_meta": SLOT_META,
        "scope_note": KNOWLEDGE["scope_note"],
        "resources": [
            {"name": "SenseVoiceSmall", "note": "自托管粤语 ASR；代码 MIT，模型权重使用 FunASR 自定义模型协议。", "note_en": "Self-hosted Cantonese ASR. MIT code; model weights use the FunASR custom model licence.", "url": "https://huggingface.co/FunAudioLLM/SenseVoiceSmall"},
            {"name": "FunASR 模型协议", "note": "使用时须保留模型名称和作者信息；本项目不作商业部署。", "note_en": "FunASR model licence. Keep model names and author attribution. This project is not a commercial deployment.", "url": "https://github.com/modelscope/FunASR/blob/main/MODEL_LICENSE"},
            {"name": "政策资料", "note": "四个人工摘要条目的官方链接、更新日期和检索日期均在结果卡片中展示。", "note_en": "Policy sources. Official links, update dates, and retrieval dates are shown on each result card.", "url": "https://www.gov.hk/tc/residents/"},
        ],
    }
