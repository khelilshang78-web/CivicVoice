document.documentElement.classList.add("js");

const $ = (id) => document.getElementById(id);
const state = {
  bootstrap: null,
  result: null,
  selectedService: null,
  answers: {},
  recorder: null,
  stream: null,
  chunks: [],
  timer: null,
  recordingStartedAt: 0,
  audioUrl: null,
  toastTimer: null,
  recordingCancelled: false,
  lang: (() => {
    const stored = localStorage.getItem("civicvoice-lang");
    return stored === "zh-Hant" ? "yue" : stored || "zh-Hans";
  })(),
  animationTimers: [],
  animationPaused: false,
  scrollFrame: null,
  lastAsr: null,
};
const t = (key, fallback) => window.civicvoiceT(key, fallback, state.lang);

function localizeHtml(html) {
  const replacements = {
    "官方导航摘要": "dynamic.officialSummary",
    "事实与缺口": "dynamic.facts",
    "官方依据": "dynamic.officialEvidence",
    "选择并继续": "dynamic.selectContinue",
    "规则匹配分": "dynamic.matchScore",
    "官方更新：": "dynamic.officialUpdated",
    "检索：": "dynamic.retrievedAt",
    "来源：": "dynamic.source",
    "待确认：": "dynamic.slotMissing",
    "没有提取到用户事实；不作补充": "dynamic.noFacts",
    "语义分析": "dynamic.analysisMs",
    "预期": "dynamic.expected",
    "无候选": "dynamic.noCandidates",
    "有效": "dynamic.valid",
    "缺失": "dynamic.missing",
    "无依据": "dynamic.unsupported",
    "通过": "dynamic.pass",
    "需检查": "dynamic.review",
    "查看来源与条款": "dynamic.sourceLink",
  };
  return Object.entries(replacements).reduce(
    (output, [source, key]) => output.replaceAll(source, t(key, source)),
    html,
  );
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "#";
  } catch {
    return "#";
  }
}

async function request(path, options = {}) {
  const response = await fetch(path, options);
  const payload = await response.json().catch(() => ({ detail: "服务器返回了无法解析的结果。" }));
  if (!response.ok) throw new Error(payload.detail || `请求失败（${response.status}）`);
  return payload;
}

function jsonOptions(payload) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, lang: state.lang }),
  };
}

function showToast(message) {
  clearTimeout(state.toastTimer);
  $("toast").textContent = message;
  $("toast").hidden = false;
  state.toastTimer = setTimeout(() => { $("toast").hidden = true; }, 4500);
}

function setBusy(button, busy, busyText) {
  if (busy) {
    button.dataset.originalText = button.textContent;
    button.textContent = busyText;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}

function selectedRegion() {
  return document.querySelector('input[name="region"]:checked')?.value || null;
}

function updateContextPreview() {
  const region = state.bootstrap?.regions.find((item) => item.id === selectedRegion());
  $("regionContext").textContent = region?.label || t("dynamic.regionUnknown", "未选择；提交后系统会追问");
  const text = $("transcriptInput").value.trim();
  $("inputContext").textContent = text || t("dynamic.noInput", "尚未输入");
  const profile = state.bootstrap?.profiles.find((item) => item.id === $("profileSelect").value);
  $("profileContext").textContent = profile?.name || t("dynamic.noProfile", "未启用（默认）");
  $("profileDetails").hidden = !profile;
  if (profile) {
    $("profileFacts").innerHTML = Object.values(profile.fact_labels).map((fact) => `<li>${escapeHtml(fact)}</li>`).join("");
    $("profileHistory").innerHTML = profile.history.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  } else {
    $("profileFacts").innerHTML = "";
    $("profileHistory").innerHTML = "";
  }
}

function setInputTab(tab) {
  const voice = tab === "voice";
  $("voicePanel").hidden = !voice;
  $("textPanel").hidden = voice;
  $("voiceTab").classList.toggle("active", voice);
  $("textTab").classList.toggle("active", !voice);
  $("voiceTab").setAttribute("aria-selected", String(voice));
  $("textTab").setAttribute("aria-selected", String(!voice));
  $("voiceTab").tabIndex = voice ? 0 : -1;
  $("textTab").tabIndex = voice ? -1 : 0;
}

function handleTabKey(event) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const current = $("voiceTab").getAttribute("aria-selected") === "true" ? "voice" : "text";
  let next = current;
  if (event.key === "Home") next = "voice";
  if (event.key === "End") next = "text";
  if (event.key === "ArrowLeft") next = "voice";
  if (event.key === "ArrowRight") next = "text";
  setInputTab(next);
  $(next === "voice" ? "voiceTab" : "textTab").focus();
}

function stopTracks() {
  state.stream?.getTracks().forEach((track) => track.stop());
  state.stream = null;
}

function updateRecordButton() {
  const recording = state.recorder?.state === "recording";
  document.body.classList.toggle("recording", recording);
  $("recordButton").classList.toggle("recording", recording);
  $("recordButtonText").textContent = recording ? t("dynamic.recordStop", "停止并识别") : t("dynamic.recordStart", "开始粤语录音");
}

async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showToast(t("dynamic.unsupportedRecording", "当前浏览器不支持录音，请使用新版 Chrome／Edge，或改上传 WAV／文字。"));
    return;
  }
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    state.chunks = [];
    state.recordingCancelled = false;
    state.recorder = new MediaRecorder(state.stream);
    state.recorder.ondataavailable = (event) => {
      if (event.data.size) state.chunks.push(event.data);
    };
    state.recorder.onstop = handleRecordingStopped;
    state.recorder.start(500);
    state.recordingStartedAt = Date.now();
    clearInterval(state.timer);
    state.timer = setInterval(() => {
      const elapsed = Math.min(30, Math.floor((Date.now() - state.recordingStartedAt) / 1000));
      $("recordTimer").textContent = `00:${String(elapsed).padStart(2, "0")} / 00:30`;
      if (elapsed >= 30) stopRecording();
    }, 250);
    $("recordingStatus").textContent = t("dynamic.recordingStatus", "正在录音，仅保留在本次页面操作中；停止后自动转换并识别。");
    updateRecordButton();
  } catch (error) {
    stopTracks();
    showToast(error.name === "NotAllowedError" ? t("dynamic.micDenied", "未获得麦克风权限。可以改上传 WAV 或使用文字输入。") : `${t("dynamic.micError", "无法开始录音")}：${error.message}`);
  }
}

function stopRecording() {
  clearInterval(state.timer);
  if (state.recorder?.state === "recording") state.recorder.stop();
  updateRecordButton();
}

async function handleRecordingStopped() {
  stopTracks();
  if (state.recordingCancelled) {
    state.chunks = [];
    return;
  }
  const blob = new Blob(state.chunks, { type: state.recorder.mimeType || "audio/webm" });
  $("recordTimer").textContent = "00:00 / 00:30";
  if (!blob.size) {
    showToast(t("dynamic.noAudio", "没有录到音频，请重试。"));
    return;
  }
  try {
    $("recordingStatus").textContent = t("dynamic.converting", "正在把录音转换为 WAV…");
    const wavBlob = await convertToWav(blob);
    if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = URL.createObjectURL(wavBlob);
    $("audioPlayback").src = state.audioUrl;
    $("audioPlayback").hidden = false;
    await transcribeBlob(wavBlob);
  } catch (error) {
    $("asrStatus").classList.add("error");
    $("asrStatus").textContent = `${t("dynamic.convertError", "录音转换失败")}：${error.message}。${t("dynamic.convertSuffix", "可改用 WAV 上传或文字输入。")}`;
  }
}

async function convertToWav(blob) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) throw new Error(t("dynamic.decodeUnsupported", "浏览器不支持音频解码"));
  const context = new AudioContextClass();
  try {
    const audioBuffer = await context.decodeAudioData(await blob.arrayBuffer());
    return audioBufferToWav(audioBuffer);
  } finally {
    await context.close();
  }
}

function audioBufferToWav(buffer) {
  const samples = buffer.length;
  const sampleRate = buffer.sampleRate;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  const arrayBuffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(arrayBuffer);
  const writeText = (offset, text) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, samples * 2, true);
  let offset = 44;
  for (let index = 0; index < samples; index += 1) {
    const value = channels.reduce((sum, channel) => sum + channel[index], 0) / channels.length;
    const clamped = Math.max(-1, Math.min(1, value));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return new Blob([arrayBuffer], { type: "audio/wav" });
}

async function transcribeBlob(blob) {
  const form = new FormData();
  form.append("audio", blob, "query.wav");
  form.append("lang", state.lang);
  $("asrStatus").classList.remove("error");
  $("asrStatus").textContent = t("dynamic.asrLoading", "SenseVoiceSmall 正在识别；首次加载可能需要下载模型，请保持此页面打开。");
  setBusy($("uploadButton"), true, t("dynamic.busyASR", "识别中…"));
  $("recordButton").disabled = true;
  try {
    const result = await request(`/api/asr?lang=${state.lang}`, { method: "POST", body: form });
    $("transcriptInput").value = result.transcript;
    $("confirmCheckbox").checked = false;
    state.lastAsr = result;
    renderAsrStatus();
    updateContextPreview();
    $("transcriptInput").focus();
  } catch (error) {
    $("asrStatus").classList.add("error");
    $("asrStatus").textContent = `${error.message} ${t("dynamic.asrFallback", "仍可改用文字输入完成演示。")}`;
  } finally {
    setBusy($("uploadButton"), false);
    $("recordButton").disabled = false;
  }
}

async function analyzeCurrent(isFollowUp = false) {
  const text = $("transcriptInput").value.trim();
  if (!text) {
    showToast(t("dynamic.inputRequired", "请先录音、上传音频，或输入一段文字。"));
    return;
  }
  if (!$("confirmCheckbox").checked) {
    showToast(t("dynamic.confirmRequired", "请先人工核对文字，并勾选确认。"));
    $("confirmCheckbox").focus();
    return;
  }
  if (!isFollowUp) {
    state.answers = {};
    state.selectedService = null;
  }
  setBusy($("analyzeButton"), true, t("dynamic.busyAnalysis", "正在检索与分析…"));
  try {
    const result = await request("/api/analyze", jsonOptions({
      text,
      region: selectedRegion(),
      profile_id: $("profileSelect").value || null,
      answers: state.answers,
      selected_service: state.selectedService,
      confirmed: true,
    }));
    state.result = result;
    renderResult();
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy($("analyzeButton"), false);
  }
}

function statusLabel(status) {
  const labels = {
    ok: t("status.ok", "候选已生成，请逐项核对"),
    needs_region: t("status.needs_region", "需要先确认地区"),
    region_conflict: t("status.region_conflict", "发现地区冲突，已停止推断"),
    out_of_scope: t("status.out_of_scope", "超出当前有据可查的范围"),
    high_risk: t("status.high_risk", "请优先使用紧急或专业渠道"),
    invalid: t("status.invalid", "输入无效"),
  };
  return labels[status] || status;
}

function renderSlots(candidate, slotMeta) {
  const filled = Object.entries(candidate.slots).map(([key, slot]) => (
    `<li><strong>${escapeHtml(slotMeta[key]?.label || key)}：${escapeHtml(slot.label)}</strong><small>来源：${escapeHtml(slot.source_label)}</small></li>`
  ));
  const missing = candidate.missing_slots.map((key) => `<li class="missing-list">待确认：${escapeHtml(slotMeta[key]?.label || key)}</li>`);
  return [...filled, ...missing].join("") || "<li>没有提取到用户事实；不作补充</li>";
}

function renderResult() {
  const result = state.result;
  $("resultsSection").hidden = false;
  $("questionCard").hidden = true;
  $("finalCard").hidden = true;
  $("resultBanner").className = `result-banner ${result.status === "ok" ? "" : result.status === "high_risk" ? "error" : "warning"}`;
  $("resultBanner").innerHTML = localizeHtml(`<strong>${escapeHtml(statusLabel(result.status))}</strong>${escapeHtml(result.message)} <small>语义分析 ${escapeHtml(result.analysis_ms)} ms</small>`);
  $("warningList").innerHTML = result.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("");
  const slotMeta = result.slot_meta || state.bootstrap.slot_meta;
  $("candidateList").innerHTML = localizeHtml(result.candidates.map((candidate) => `
    <article class="candidate-card">
      <div class="candidate-top"><h3>${escapeHtml(candidate.name)}</h3><span class="region-tag">${escapeHtml(candidate.region_label)}</span></div>
      <p class="agency">${escapeHtml(candidate.agency)}</p>
      <p class="candidate-summary">${escapeHtml(candidate.summary)}</p>
      <ul class="reason-list">${candidate.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}</ul>
      <p class="score-note">规则匹配分 ${escapeHtml(candidate.match_score)} / 20 · ${escapeHtml(candidate.score_note)}</p>
      <h4>事实与缺口</h4>
      <ul class="slot-list">${renderSlots(candidate, slotMeta)}</ul>
      <h4>官方导航摘要</h4>
      <ol class="navigation-list">${candidate.navigation.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
      <div class="similar-case"><strong>${escapeHtml(candidate.similar_case.label)}</strong><br>${escapeHtml(candidate.similar_case.text)}</div>
      <div class="evidence-list">
        <h4>官方依据</h4>
        ${candidate.evidence.map((evidence) => `
          <a class="evidence-link" href="${escapeHtml(safeUrl(evidence.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(evidence.title)}</a>
          <div class="evidence-meta">${escapeHtml(evidence.text)}<br>官方更新：${escapeHtml(evidence.updated || "未标注")} · 检索：${escapeHtml(candidate.retrieved_at)}</div>
        `).join("")}
      </div>
      <button class="button button-primary candidate-select" type="button" data-service="${escapeHtml(candidate.service_id)}">选择并继续</button>
    </article>
  `).join(""));
  document.querySelectorAll(".candidate-select").forEach((button) => {
    button.addEventListener("click", () => selectCandidate(button.dataset.service));
  });
  if (result.status === "ok" && result.candidates.length) {
    selectCandidate(state.selectedService || result.candidates[0].service_id, false);
  }
  $("resultsSection").scrollIntoView({ block: "start" });
}

function selectCandidate(serviceId, scroll = true) {
  state.selectedService = serviceId;
  const candidate = state.result?.candidates.find((item) => item.service_id === serviceId);
  if (!candidate) return;
  $("finalCard").hidden = true;
  $("questionCard").hidden = false;
  $("questionText").textContent = candidate.question;
  const missing = candidate.missing_slots.length > 0;
  $("questionKicker").textContent = missing ? "MISSING INFORMATION" : "READY TO CONFIRM";
  $("answerArea").hidden = !missing;
  $("readyArea").hidden = missing;
  if (missing) {
    const meta = state.result.slot_meta[candidate.question_slot];
    $("answerSelect").innerHTML = `<option value="">${t("dynamic.answerPlaceholder", "请选择，不作猜测")}</option>${meta.options.map((option) => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`).join("")}`;
  }
  if (scroll) $("questionCard").scrollIntoView({ block: "center" });
}

async function submitAnswer() {
  const value = $("answerSelect").value;
  const candidate = state.result?.candidates.find((item) => item.service_id === state.selectedService);
  if (!value || !candidate) {
    showToast(t("dynamic.answerRequired", "请选择一个回答；如果不知道，可以返回修改或查看官方渠道。"));
    return;
  }
  const slot = candidate.question_slot;
  state.answers[state.selectedService] ||= {};
  state.answers[state.selectedService][slot] = value;
  await analyzeCurrent(true);
}

function confirmService() {
  const candidate = state.result?.candidates.find((item) => item.service_id === state.selectedService);
  if (!candidate) return;
  $("questionCard").hidden = true;
  $("finalCard").hidden = false;
  if (state.lang === "en") {
    $("finalText").textContent = `You selected “${candidate.name}”. No application was approved, and this system does not verify identity, eligibility, or documents. Continue through the official page of ${candidate.agency}.`;
  } else {
    $("finalText").textContent = `${t("dynamic.finalPrefix", "你选择的是")}“${candidate.name}”${t("dynamic.finalBody", "。系统没有批准申请，也不会代替官方核实身份、资格或材料。下一步应由你通过")}“${candidate.agency}”${t("dynamic.finalSuffix", "的官方页面继续。")}`;
  }
  $("finalOfficialLink").href = safeUrl(candidate.official_url);
  $("finalCard").scrollIntoView({ block: "center" });
}

function resetDemo() {
  state.recordingCancelled = true;
  stopRecording();
  stopTracks();
  state.result = null;
  state.selectedService = null;
  state.answers = {};
  state.chunks = [];
  state.lastAsr = null;
  $("transcriptInput").value = "";
  $("confirmCheckbox").checked = false;
  $("audioFile").value = "";
  $("audioPlayback").hidden = true;
  $("audioPlayback").removeAttribute("src");
  if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
  state.audioUrl = null;
  $("resultsSection").hidden = true;
  $("questionCard").hidden = true;
  $("finalCard").hidden = true;
  $("asrStatus").classList.remove("error");
  renderAsrStatus();
  document.querySelectorAll('input[name="region"]').forEach((input) => { input.checked = false; });
  $("profileSelect").value = "";
  $("exampleSelect").value = "";
  updateContextPreview();
  $("demo").scrollIntoView({ block: "start" });
}

function percent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

async function runEvaluation() {
  setBusy($("runEvaluationButton"), true, t("dynamic.busyEvaluation", "正在运行…"));
  try {
    const result = await request(`/api/evaluate?lang=${state.lang}`, { method: "POST" });
    const summary = result.summary;
    $("metricTop1").textContent = percent(summary.top1_accuracy);
    $("metricTopK").textContent = percent(summary.topk_case_success);
    $("metricSlots").textContent = percent(summary.slot_accuracy);
    $("metricRefusal").textContent = percent(summary.safe_refusal_accuracy);
    $("metricUnsupported").textContent = String(summary.unsupported_inferences);
    $("metricLatency").textContent = `${summary.average_analysis_ms} ms`;
    $("evaluationSummary").hidden = false;
    $("evaluationRows").innerHTML = localizeHtml(result.details.map((detail) => {
      const correctSlots = detail.slot_checks.filter((check) => check.correct).length;
      return `<tr>
        <td><strong>${escapeHtml(detail.category)}</strong><br><small>${escapeHtml(detail.id)}</small></td>
        <td>${escapeHtml(detail.actual_status)}<br><small>预期 ${escapeHtml(detail.expected_status)}</small></td>
        <td>${escapeHtml(detail.actual_services.join("、") || "无候选")}</td>
        <td>${correctSlots} / ${detail.slot_checks.length}</td>
        <td>${detail.evidence_valid ? "有效" : "缺失"} · 无依据 ${detail.unsupported_inferences}</td>
        <td class="${detail.passed ? "pass" : "fail"}">${detail.passed ? "通过" : "需检查"}</td>
      </tr>`;
    }).join(""));
    $("evaluationTableWrap").hidden = false;
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy($("runEvaluationButton"), false);
  }
}

async function calculateCER() {
  const reference = $("cerReference").value;
  const hypothesis = $("cerHypothesis").value;
  if (!reference.trim() && !hypothesis.trim()) {
    showToast(t("dynamic.cerRequired", "请至少输入人工稿或 ASR 稿。"));
    return;
  }
  setBusy($("cerButton"), true, t("dynamic.busyCER", "计算中…"));
  try {
    const result = await request("/api/evaluate/cer", jsonOptions({ reference, hypothesis }));
    $("cerResult").textContent = `CER：${percent(result.cer)}（${result.errors} ${t("dynamic.cerErrors", "个错误")} / ${result.reference_characters} ${t("dynamic.cerReferenceChars", "个参照字符")}）。${result.normalization}`;
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy($("cerButton"), false);
  }
}

function loadExample() {
  const example = state.bootstrap?.examples.find((item) => item.id === $("exampleSelect").value);
  if (!example) {
    showToast(t("dynamic.exampleRequired", "请先选择一张情境卡。"));
    return;
  }
  document.querySelectorAll('input[name="region"]').forEach((input) => { input.checked = input.value === example.region; });
  $("transcriptInput").value = example.text;
  $("confirmCheckbox").checked = false;
  $("resultsSection").hidden = true;
  state.answers = {};
  state.selectedService = null;
  updateContextPreview();
  $("transcriptInput").focus();
  showToast(`${t("dynamic.exampleLoadedPrefix", "已载入")}“${example.category}”${t("dynamic.exampleLoadedSuffix", "。请核对文字并手动勾选确认。")}`);
}

function renderAsrStatus() {
  if (state.lastAsr) {
    const result = state.lastAsr;
    const durationText = state.lang === "en" ? `${result.duration_seconds}s ${t("dynamic.audioWord", "audio")}` : `${result.duration_seconds} ${t("dynamic.seconds", "秒")}${t("dynamic.audioWord", "音频")}`;
    $("asrStatus").textContent = `${result.model_id} · ${durationText} · ${result.elapsed_ms} ms · ${t("dynamic.asrSuccess", "音频未保留。请人工核对转写。")}`;
    return;
  }
  const loaded = state.bootstrap.asr.loaded ? t("dynamic.modelLoaded", "模型已加载") : t("dynamic.modelLazy", "首次识别时加载");
  $("asrStatus").textContent = `${state.bootstrap.asr.model_id} · ${t("dynamic.localCPU", "CPU 识别")} · ${loaded} · ${t("dynamic.maxSeconds", "最长")} ${state.bootstrap.asr.max_duration_seconds} ${t("dynamic.seconds", "秒")}。`;
}

function populateBootstrap() {
  const profileValue = $("profileSelect").value;
  const exampleValue = $("exampleSelect").value;
  $("profileSelect").innerHTML = `<option value="" data-i18n="form.noProfile">不使用个人档案（默认）</option>` + state.bootstrap.profiles.map((profile) => `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.name)}</option>`).join("");
  $("exampleSelect").innerHTML = `<option value="" data-i18n="form.customInput">自行输入／录音</option>` + state.bootstrap.examples.map((example) => `<option value="${escapeHtml(example.id)}">${escapeHtml(example.category)} · ${escapeHtml(example.id)}</option>`).join("");
  if (state.bootstrap.profiles.some((profile) => profile.id === profileValue) || !profileValue) $("profileSelect").value = profileValue;
  if (state.bootstrap.examples.some((example) => example.id === exampleValue) || !exampleValue) $("exampleSelect").value = exampleValue;
  $("resourceList").innerHTML = localizeHtml(state.bootstrap.resources.map((resource) => `
    <li><strong>${escapeHtml(resource.name)}</strong><p>${escapeHtml(resource.note)}</p><a href="${escapeHtml(safeUrl(resource.url))}" target="_blank" rel="noopener noreferrer">查看来源与条款</a></li>
  `).join(""));
  updateContextPreview();
  renderAsrStatus();
  window.civicvoiceApplyTranslations(state.lang);
  startSpeechDemo();
}

async function refreshBootstrap() {
  state.bootstrap = await request(`/api/bootstrap?lang=${state.lang}`);
  populateBootstrap();
}

function clearSpeechTimers() {
  state.animationTimers.forEach((timer) => clearTimeout(timer));
  state.animationTimers = [];
}

function setProcessStage(stage) {
  document.querySelectorAll(".process-step").forEach((element) => {
    element.classList.toggle("active", element.dataset.step === stage);
  });
}

function startSpeechDemo() {
  clearSpeechTimers();
  state.animationPaused = false;
  const example = state.bootstrap?.examples.find((item) => item.id === "hk-id-lost");
  const service = state.bootstrap?.services.find((item) => item.id === "hk_id_card");
  if (!example || !service || !$("waveform")) return;
  const fullText = example.text;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("animationToggle").textContent = t("demo.pause", "暂停动画");
  $("waveform").classList.remove("playing");
  $("speechDemo").classList.remove("paused");
  $("demoCandidateName").textContent = service.name;
  if (reduced) {
    $("animationToggle").hidden = true;
    $("demoTranscript").textContent = fullText;
    $("demoCandidate").hidden = false;
    $("waveStatus").textContent = t("demo.candidateReady", "已生成候选服务");
    $("waveTime").textContent = "00:05";
    setProcessStage("candidate");
    return;
  }
  $("animationToggle").hidden = false;
  $("demoCandidate").hidden = true;
  $("demoTranscript").textContent = "";
  $("waveTime").textContent = "00:00";
  $("waveStatus").textContent = t("demo.waiting", "等待语音输入");
  setProcessStage("audio");
  const schedule = (callback, delay) => {
    const timer = setTimeout(callback, delay);
    state.animationTimers.push(timer);
  };
  schedule(() => {
    $("waveform").classList.add("playing");
    $("waveStatus").textContent = t("demo.recording", "正在录音");
    let index = 0;
    const typing = setInterval(() => {
      index += 1;
      $("demoTranscript").textContent = fullText.slice(0, index);
      if (index >= fullText.length) clearInterval(typing);
    }, 60);
    state.animationTimers.push(typing);
  }, 650);
  for (let second = 1; second <= 5; second += 1) {
    schedule(() => { $("waveTime").textContent = `00:0${second}`; }, second * 1000);
  }
  schedule(() => {
    $("waveform").classList.remove("playing");
    $("waveStatus").textContent = t("demo.recognizing", "ASR 识别中");
    setProcessStage("asr");
  }, 3000);
  schedule(() => {
    $("demoTranscript").textContent = fullText;
    $("waveStatus").textContent = t("demo.transcribed", "转写完成");
    setProcessStage("transcript");
  }, 4400);
  schedule(() => {
    $("demoCandidate").hidden = false;
    $("waveStatus").textContent = t("demo.candidateReady", "已生成候选服务");
    setProcessStage("candidate");
  }, 5400);
  schedule(startSpeechDemo, 8200);
}

function initMotion() {
  const fragment = document.createDocumentFragment();
  for (let index = 0; index < 44; index += 1) {
    const bar = document.createElement("span");
    bar.className = "wave-bar";
    bar.style.setProperty("--delay", `${-index * 0.055}s`);
    fragment.appendChild(bar);
  }
  $("waveform").appendChild(fragment);
  const sections = document.querySelectorAll(".slide-section");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05, rootMargin: "0px 0px -6% 0px" });
    sections.forEach((section) => observer.observe(section));
  } else {
    sections.forEach((section) => section.classList.add("is-visible"));
  }
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (event) => {
      const href = anchor.getAttribute("href");
      if (!href || href === "#") return;
      const target = document.querySelector(href);
      if (!target) return;
      event.preventDefault();
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        target.scrollIntoView();
        return;
      }
      cancelAnimationFrame(state.scrollFrame);
      const startY = window.scrollY;
      const offset = window.innerWidth <= 680 ? 76 : 96;
      const endY = Math.max(0, target.getBoundingClientRect().top + startY - offset);
      const distance = endY - startY;
      const duration = Math.min(1050, Math.max(550, Math.abs(distance) * 0.35));
      const startedAt = performance.now();
      const animate = (now) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = 1 - Math.pow(2, -10 * progress);
        window.scrollTo({ top: startY + distance * eased, behavior: "instant" });
        if (progress < 1) state.scrollFrame = requestAnimationFrame(animate);
        else history.replaceState(null, "", href);
      };
      state.scrollFrame = requestAnimationFrame(animate);
    });
  });
}

async function handleLanguageChange() {
  state.lang = $("languageSelect").value;
  localStorage.setItem("civicvoice-lang", state.lang);
  window.civicvoiceApplyTranslations(state.lang);
  try {
    await refreshBootstrap();
    if (state.result && $("confirmCheckbox").checked) await analyzeCurrent(true);
    if (!$("evaluationTableWrap").hidden) await runEvaluation();
  } catch (error) {
    showToast(error.message);
  }
}

async function init() {
  $("languageSelect").value = state.lang;
  window.civicvoiceApplyTranslations(state.lang);
  initMotion();
  try {
    await refreshBootstrap();
  } catch (error) {
    $("asrStatus").classList.add("error");
    $("asrStatus").textContent = `${t("dynamic.initError", "初始化失败")}：${error.message}。请确认后端已启动。`;
  }
  document.querySelectorAll('input[name="region"]').forEach((input) => input.addEventListener("change", updateContextPreview));
  $("languageSelect").addEventListener("change", handleLanguageChange);
  $("profileSelect").addEventListener("change", updateContextPreview);
  $("transcriptInput").addEventListener("input", () => {
    $("confirmCheckbox").checked = false;
    updateContextPreview();
  });
  $("voiceTab").addEventListener("click", () => setInputTab("voice"));
  $("textTab").addEventListener("click", () => setInputTab("text"));
  $("voiceTab").addEventListener("keydown", handleTabKey);
  $("textTab").addEventListener("keydown", handleTabKey);
  $("animationToggle").addEventListener("click", () => {
    if (state.animationPaused) {
      startSpeechDemo();
    } else {
      clearSpeechTimers();
      state.animationPaused = true;
      $("waveform").classList.remove("playing");
      $("speechDemo").classList.add("paused");
      $("animationToggle").textContent = t("demo.resume", "继续动画");
    }
  });
  $("animationReplay").addEventListener("click", startSpeechDemo);
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", startSpeechDemo);
  $("recordButton").addEventListener("click", () => state.recorder?.state === "recording" ? stopRecording() : startRecording());
  $("uploadButton").addEventListener("click", async () => {
    const file = $("audioFile").files[0];
    if (!file) {
      showToast(t("dynamic.fileRequired", "请先选择 WAV 文件。"));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      showToast(t("dynamic.fileTooLarge", "文件超过 12 MB，请选择较短的 WAV。"));
      return;
    }
    await transcribeBlob(file);
  });
  $("analyzeButton").addEventListener("click", () => analyzeCurrent(false));
  $("answerButton").addEventListener("click", submitAnswer);
  $("confirmServiceButton").addEventListener("click", confirmService);
  $("notThisButton").addEventListener("click", () => {
    $("questionCard").hidden = true;
    $("finalCard").hidden = true;
    $("transcriptInput").focus();
  });
  $("resetButton").addEventListener("click", resetDemo);
  document.querySelectorAll("[data-reset]").forEach((button) => button.addEventListener("click", resetDemo));
  $("loadExampleButton").addEventListener("click", loadExample);
  $("runEvaluationButton").addEventListener("click", runEvaluation);
  $("cerButton").addEventListener("click", calculateCER);
  window.addEventListener("beforeunload", () => {
    stopTracks();
    clearSpeechTimers();
    cancelAnimationFrame(state.scrollFrame);
    if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
  });
}

init();
