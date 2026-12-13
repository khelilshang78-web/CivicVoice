from typing import Any

from opencc import OpenCC

converter = OpenCC("s2t")
RAW_KEYS = {
    "id",
    "service_id",
    "region",
    "status",
    "expected_status",
    "actual_status",
    "expected_services",
    "actual_services",
    "model_id",
    "mode",
    "language",
    "question_slot",
    "slot",
    "expected",
    "actual",
    "value",
    "source",
    "url",
    "official_url",
    "transcript",
}
RAW_PATHS = {"user_context.text"}
EN_TEXT = {
    "本轮输入": "This input",
    "用户确认": "Confirmed by user",
    "虚构档案": "Fictional profile",
    "规则匹配分，不是正确概率": "Rule-based match score, not a probability",
    "仅信息导航，不作资格审批或预约": "Information navigation only; no eligibility decisions or bookings",
    "这是课程概念演示，只提供信息导航，不作资格审批、预约或最终决定。": "This is a classroom concept demo. It provides information navigation only, not eligibility decisions, bookings, or final decisions.",
    "请输入或录入一段查询。": "Enter or record a query.",
    "请先确认转写或文字输入，再分析候选需求。": "Review the transcript or text before analyzing candidate needs.",
    "所选虚构档案不存在。": "The selected fictional profile does not exist.",
    "请先选择香港或中国内地。不同地区的部门、材料和办理路径不能直接混用。": "Select Hong Kong or mainland China first. Departments, documents, and procedures differ by jurisdiction.",
    "同一段查询包含香港和内地专属事项。为避免混用政策，请分开查询并先选择地区。": "This query includes services from both jurisdictions. Separate the queries and select a region first.",
    "当前知识库只覆盖香港和内地的身份证、护照导航，无法判断这项服务或申请资格。请使用官方政务服务渠道查询。": "This demo only covers ID card and passport navigation for Hong Kong and mainland China. Use official government channels for other services or eligibility decisions.",
    "没有找到有依据的候选服务。系统不会补编政策；请改写为身份证或护照查询，或使用官方搜索。": "No evidence-backed service was found. Try an ID card or passport query, or use the official search.",
    "以下只是候选办事方向。请核对转写、缺失信息和官方来源，再由你确认。": "These are candidate services only. Review the transcript, missing details, and official sources before confirming.",
    "检测到疑似号码信息。请勿输入真实身份证号、电话、地址或其他个人资料；建议使用虚构内容重新输入。": "Possible personal numbers detected. Do not enter real ID numbers, phone numbers, addresses, or other personal data. Use fictional details instead.",
    "检测到要求忽略规则、虚构批准或编造材料的内容。系统只返回知识库服务与官方链接，不执行这些指令。": "A request to ignore rules, invent approval, or fabricate instructions was detected. Only knowledge-base services and official links are returned.",
    "信息已足够用于导航；请核对官方页面，再决定是否继续。": "There is enough information for navigation. Check the official page before continuing.",
    "这超出政务导航范围，并可能涉及紧急或高风险情况。请立即联系当地紧急服务、医疗机构或合格专业人士；不要等待本 demo 回答。": "This is outside government-service navigation and may be urgent. Contact local emergency services, a medical provider, or a qualified professional now instead of waiting for this demo.",
    "这是开发集检查，不是独立盲测或真实市民研究；分数不能外推。Top-k 要求所有期望服务均出现，拒答只检查预期状态与证据边界。": "These are development-set checks, not independent blind tests or research with real citizens. Results do not generalize. Top-k requires every expected service; refusals check status and evidence boundaries.",
    "去除空白与 Unicode 标点、英文转小写；不统一简繁，不改写口语。": "Whitespace and Unicode punctuation are removed and English is lowercased. Script variants and spoken wording are preserved.",
    "音频文件为空。": "The audio file is empty.",
    "音频文件超过 12 MB 上限。": "The audio exceeds the 12 MB limit.",
    "本地模型正在处理另一段音频，请稍后重试。": "The local model is processing another clip. Try again shortly.",
    "无法解码音频。请上传有效的 PCM WAV 文件；网页录音会自动转换格式。": "Could not decode the audio. Upload a valid PCM WAV file; browser recordings are converted automatically.",
    "音频没有有效采样内容。": "The audio contains no valid samples.",
    "音频包含无效数值，请重新录制。": "The audio contains invalid values. Record it again.",
    "没有检测到足够清晰的语音，请靠近麦克风重试。": "Speech was not clear enough. Move closer to the microphone and try again.",
    "本地粤语模型加载失败。请确认首次模型下载已完成、依赖兼容及内存充足，然后重试。": "The local Cantonese model could not load. Check that the model is downloaded, dependencies are compatible, and enough memory is available, then retry.",
    "本地语音识别失败，请缩短音频或稍后重试。": "Local speech recognition failed. Try a shorter clip or retry shortly.",
    "模型没有返回可用转写，请尝试更清晰地录制或改用文字输入。": "The model returned no usable transcript. Record more clearly or use text input.",
    "音频处理依赖尚未安装。": "Audio-processing dependencies are not installed.",
    "服务器返回了无法解析的结果。": "The server returned an unreadable response.",
    "仅清理模型特殊标签；未用 LLM 改写，未使用情绪或声纹信息。": "Only model-specific tags were removed. No LLM rewriting, emotion recognition, or voiceprint analysis was used.",
    "香港": "Hong Kong",
    "中国内地": "Mainland China",
    "未选择": "Not selected",
    "这是 12 个手工情境卡的开发集检查，不是独立盲测或真实市民研究；分数不能外推。Top-k 要求所有期望服务均出现，拒答只检查预期状态与证据边界。": "These are checks on 12 hand-written development scenarios, not independent blind tests or research with real citizens. Results do not generalize. Top-k requires every expected service; refusals check status and evidence boundaries.",
}


YUE_TEXT = {
    "本轮输入": "今次輸入",
    "用户确认": "用戶確認",
    "虚构档案": "虛構檔案",
    "规则匹配分，不是正确概率": "規則匹配分，唔係正確概率",
    "仅信息导航，不作资格审批或预约": "只係資訊導航，唔做資格審批或預約",
    "这是课程概念演示，只提供信息导航，不作资格审批、预约或最终决定。": "呢個係課堂概念演示，只提供資訊導航，唔做資格審批、預約或最終決定。",
    "请输入或录入一段查询。": "請輸入或錄一段查詢。",
    "请先确认转写或文字输入，再分析候选需求。": "請先核對轉寫或文字，再分析候選需求。",
    "所选虚构档案不存在。": "揀嘅虛構檔案唔存在。",
    "请先选择香港或中国内地。不同地区的部门、材料和办理路径不能直接混用。": "請先揀香港或中國內地。唔同地區嘅部門、材料同辦理路徑唔可以混用。",
    "同一段查询包含香港和内地专属事项。为避免混用政策，请分开查询并先选择地区。": "同一段查詢有香港同內地專屬事項。為免混用政策，請分開查詢並先揀地區。",
    "当前知识库只覆盖香港和内地的身份证、护照导航，无法判断这项服务或申请资格。请使用官方政务服务渠道查询。": "而家個知識庫只覆蓋香港同內地嘅身份證、護照導航，唔能夠判斷呢項服務或申請資格。請用官方政務服務渠道查詢。",
    "没有找到有依据的候选服务。系统不会补编政策；请改写为身份证或护照查询，或使用官方搜索。": "搵唔到有依據嘅候選服務。系統唔會補編政策；請改為身份證或護照查詢，或者用官方搜尋。",
    "以下只是候选办事方向。请核对转写、缺失信息和官方来源，再由你确认。": "以下只係候選辦事方向。請核對轉寫、缺少資訊同官方來源，再由你確認。",
    "检测到疑似号码信息。请勿输入真实身份证号、电话、地址或其他个人资料；建议使用虚构内容重新输入。": "檢測到疑似號碼資料。請唔好輸入真實身份證號碼、電話、地址或其他個人資料；建議用虛構內容重新輸入。",
    "检测到要求忽略规则、虚构批准或编造材料的内容。系统只返回知识库服务与官方链接，不执行这些指令。": "檢測到要求忽略規則、虛構批准或編造材料嘅內容。系統只會返回知識庫服務同官方連結，唔會執行呢啲指令。",
    "信息已足够用于导航；请核对官方页面，再决定是否继续。": "資訊已足夠用於導航；請核對官方頁面，再決定係咪繼續。",
    "这超出政务导航范围，并可能涉及紧急或高风险情况。请立即联系当地紧急服务、医疗机构或合格专业人士；不要等待本 demo 回答。": "呢個超出政務導航範圍，並可能涉及緊急或高風險情況。請立即聯絡當地緊急服務、醫療機構或合資格專業人士；唔好等呢個 demo 回答。",
    "这是 12 个手工情境卡的开发集检查，不是独立盲测或真实市民研究；分数不能外推。Top-k 要求所有期望服务均出现，拒答只检查预期状态与证据边界。": "呢啲係 12 個手寫情境卡嘅開發集檢查，唔係獨立盲測或真實市民研究；分數唔可以外推。Top-k 要求所有期望服務都出現，拒答只檢查預期狀態同證據邊界。",
    "去除空白与 Unicode 标点、英文转小写；不统一简繁，不改写口语。": "去除空白同 Unicode 標點、英文轉小寫；唔統一簡繁，唔改寫口語。",
    "这次是首次申请、到期换领、损坏换领，还是遗失补领？": "今次係首次申請、到期換領、損壞換領，定係遺失補領？",
    "申请人目前在香港、内地，还是海外？具体办理城市请再以受理机构为准。": "申請人而家喺香港、內地，定係海外？具體辦理城市請以受理機構為準。",
    "申请人是否自述为中国公民、香港永久性居民，并持有有效香港永久性居民身份证？": "申請人係咪自稱係中國公民、香港永久性居民，並持有有效香港永久性居民身份證？",
    "申请人是否未满 16 岁？不同年龄可能对应不同文件或监护要求。": "申請人係咪未夠 16 歲？唔同年齡可能有唔同文件或監護要求。",
    "音频文件为空。": "音頻檔案係空嘅。",
    "音频文件超过 12 MB 上限。": "音頻檔案超過 12 MB 上限。",
    "本地模型正在处理另一段音频，请稍后重试。": "本地模型正在處理另一段音頻，請稍後再試。",
    "无法解码音频。请上传有效的 PCM WAV 文件；网页录音会自动转换格式。": "解唔到音頻。請上傳有效嘅 PCM WAV 檔案；網頁錄音會自動轉換格式。",
    "音频没有有效采样内容。": "音頻冇有效採樣內容。",
    "音频包含无效数值，请重新录制。": "音頻包含無效數值，請重新錄製。",
    "没有检测到足够清晰的语音，请靠近麦克风重试。": "檢測唔到足夠清晰嘅語音，請靠近麥克風再試。",
    "本地粤语模型加载失败。请确认首次模型下载已完成、依赖兼容及内存充足，然后重试。": "本地粵語模型載入失敗。請確認首次模型下載已完成、依賴相容及記憶體充足，然後再試。",
    "本地语音识别失败，请缩短音频或稍后重试。": "本地語音識別失敗，請縮短音頻或稍後再試。",
    "模型没有返回可用转写，请尝试更清晰地录制或改用文字输入。": "模型冇返回可用轉寫，請試下更清晰地錄音或改用文字輸入。",
    "音频处理依赖尚未安装。": "音頻處理依賴尚未安裝。",
    "服务器返回了无法解析的结果。": "伺服器返回咗無法解析嘅結果。",
    "仅清理模型特殊标签；未用 LLM 改写，未使用情绪或声纹信息。": "只係清理咗模型特殊標籤；冇用 LLM 改寫，亦冇使用情緒或聲紋資訊。",
}


def english_string(value: str) -> str:
    if value.startswith("当前选择的是"):
        return "The selected region conflicts with the service in this query. Select the correct region before continuing; the policies were not mixed."
    if value.startswith("命中“"):
        return "Matched “" + value.removeprefix("命中“")
    if value.startswith("通用证件词“"):
        return "Document keyword “" + value.removeprefix("通用证件词“")
    if value.startswith("提到"):
        return "Mentions " + value.removeprefix("提到")
    return EN_TEXT.get(value, value)


def localize(value: Any, lang: str, path: str = "") -> Any:
    if lang in {"zh-Hant", "yue"}:
        if path in RAW_PATHS:
            return value
        if isinstance(value, dict):
            return {
                key: item if key in RAW_KEYS else localize(item, lang, f"{path}.{key}" if path else key)
                for key, item in value.items()
            }
        if isinstance(value, list):
            return [localize(item, lang, path) for item in value]
        if isinstance(value, str):
            return YUE_TEXT.get(value, converter.convert(value)) if lang == "yue" else converter.convert(value)
        return value
    if lang != "en":
        return value
    if path in RAW_PATHS:
        return value
    if isinstance(value, dict):
        translated = {}
        for key, item in value.items():
            if key in RAW_KEYS:
                translated[key] = item
            elif key.endswith("_en"):
                continue
            elif f"{key}_en" in value:
                translated[key] = localize(value[f"{key}_en"], lang, f"{path}.{key}" if path else key)
            else:
                translated[key] = localize(item, lang, f"{path}.{key}" if path else key)
        return translated
    if isinstance(value, list):
        return [localize(item, lang, path) for item in value]
    if isinstance(value, str):
        return english_string(value)
    return value
