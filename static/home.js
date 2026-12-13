document.documentElement.classList.add("js");

const home$ = (id) => document.getElementById(id);
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const wideQuery = window.matchMedia("(min-width: 821px)");
const homeState = {
  lang: (() => {
    try {
      const stored = localStorage.getItem("civicvoice-lang");
      return stored === "zh-Hant" ? "yue" : ["zh-Hans", "yue", "en"].includes(stored) ? stored : "zh-Hans";
    } catch {
      return "zh-Hans";
    }
  })(),
  bootstrap: null,
  example: { text: "我唔見咗香港身份證，而家喺香港，應該點補領？" },
  service: { name: "香港身份证登记／换领／补领", agency: "香港特别行政区政府入境事务处" },
  elapsed: 0,
  startedAt: 0,
  animationFrame: null,
  manualPaused: false,
  heroVisible: true,
  processStep: 0,
  scrollFrame: null,
  scrollAnimation: null,
  scrollIntent: null,
  requestVersion: 0,
};
const homeT = (key, fallback) => window.civicvoiceT(key, fallback, homeState.lang);

function fillHomeContent() {
  const example = homeState.bootstrap?.examples.find((item) => item.id === "hk-id-lost");
  const service = homeState.bootstrap?.services.find((item) => item.id === "hk_id_card");
  if (example) homeState.example = { text: homeState.lang === "en" ? example.text_en || example.text : example.text };
  if (service) homeState.service = { name: service.name, agency: service.agency };
  const text = homeState.example.text;
  document.querySelectorAll(".ribbon-text").forEach((element) => { element.textContent = text; });
  home$("orbitText").textContent = homeState.lang === "en" ? text : `${text}${text}`;
  home$("processRaw").textContent = text;
  home$("processTranscript").textContent = text;
  home$("demoCandidateName").textContent = homeState.service.name;
  home$("demoAgency").textContent = homeState.service.agency;
  home$("processCandidateName").textContent = homeState.service.name;
  home$("processAgency").textContent = homeState.service.agency;
  renderHero(homeState.elapsed);
}

function renderHero(elapsed) {
  const phase = elapsed < 650 ? "idle" : elapsed < 3000 ? "listening" : elapsed < 4400 ? "asr" : elapsed < 5800 ? "transcript" : "candidate";
  const stageKeys = { idle: "home.stageIdle", listening: "home.stageVoice", asr: "home.stageASR", transcript: "home.stageTranscript", candidate: "home.stageCandidate" };
  const fallbacks = { idle: "虚构语音查询", listening: "语音输入 · 情境演示", asr: "ASR 识别 · 情境演示", transcript: "转写完成 · 虚构示例", candidate: "候选服务 · 虚构示例" };
  const hero = document.querySelector(".hero-slide");
  if (hero.dataset.phase !== phase) hero.dataset.phase = phase;
  const stage = `${stageKeys[phase]}:${homeState.lang}`;
  if (home$("speechStage").dataset.stage !== stage) {
    home$("speechStage").textContent = homeT(stageKeys[phase], fallbacks[phase]);
    home$("speechStage").dataset.stage = stage;
  }
  const characters = phase === "idle" ? 0 : phase === "listening" ? Math.floor((elapsed - 650) / 65) : homeState.example.text.length;
  home$("demoTranscript").textContent = homeState.example.text.slice(0, characters);
  document.querySelector(".speech-ribbon").classList.toggle("playing", phase === "listening");
  const label = phase === "candidate" ? ["home.candidateReady", "显示候选服务"] : ["transcript", "asr"].includes(phase) ? ["home.reviewed", "可编辑转写"] : ["home.cleaning", "语音转文字"];
  home$("cleanupLabel").textContent = homeT(...label);
}

function animationCanRun() {
  return !motionQuery.matches && !homeState.manualPaused && homeState.heroVisible && !document.hidden;
}

function syncHeroPlayback() {
  const hero = document.querySelector(".hero-slide");
  const canRun = animationCanRun();
  hero.classList.toggle("paused", !canRun);
  home$("animationToggle").hidden = motionQuery.matches;
  home$("animationToggle").textContent = homeT(homeState.manualPaused ? "demo.resume" : "demo.pause", homeState.manualPaused ? "继续动画" : "暂停动画");
  if (motionQuery.matches) {
    cancelAnimationFrame(homeState.animationFrame);
    homeState.animationFrame = null;
    homeState.elapsed = 6000;
    renderHero(homeState.elapsed);
    return;
  }
  if (!canRun) {
    cancelAnimationFrame(homeState.animationFrame);
    homeState.animationFrame = null;
    return;
  }
  if (homeState.animationFrame === null) {
    homeState.startedAt = performance.now() - homeState.elapsed;
    homeState.animationFrame = requestAnimationFrame(tickHero);
  }
}

function tickHero(now) {
  homeState.animationFrame = null;
  if (!animationCanRun()) return;
  homeState.elapsed = (now - homeState.startedAt) % 8200;
  renderHero(homeState.elapsed);
  homeState.animationFrame = requestAnimationFrame(tickHero);
}

function replayHero() {
  homeState.elapsed = 0;
  homeState.manualPaused = false;
  renderHero(0);
  syncHeroPlayback();
}

function addWaveBars() {
  const fragment = document.createDocumentFragment();
  for (let index = 0; index < 44; index += 1) {
    const bar = document.createElement("span");
    const height = 16 + ((Math.sin(index * 0.65) + Math.sin(index * 0.27) + 2) / 4) * 63;
    bar.style.setProperty("--height", `${height.toFixed(1)}px`);
    bar.style.setProperty("--delay", `${(-index * 0.057).toFixed(3)}s`);
    fragment.appendChild(bar);
  }
  home$("processWave").appendChild(fragment);
}

function setProcessStep(index, options = {}) {
  const { fromScroll = false, focus = false } = options;
  homeState.processStep = index;
  document.querySelector(".process-preview").dataset.step = String(index);
  document.querySelector(".process-preview").style.setProperty("--step", index);
  document.querySelectorAll(".process-tab").forEach((tab, tabIndex) => {
    const active = tabIndex === index;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus({ preventScroll: true });
  });
  document.querySelectorAll(".process-panel").forEach((panel, panelIndex) => {
    const inactive = panelIndex !== index;
    panel.setAttribute("aria-hidden", String(inactive));
    panel.inert = inactive;
  });
  if (!fromScroll && document.querySelector(".process-story").classList.contains("scroll-motion")) {
    const { start, range } = getProcessBounds();
    homeState.scrollIntent = { index, until: performance.now() + 1250 };
    scrollHomeTo(start + range * (index / 2));
  }
}

function getProcessBounds() {
  const story = document.querySelector(".process-story");
  const intro = document.querySelector(".process-intro");
  const pin = document.querySelector(".process-pin");
  const pinTop = pin.getBoundingClientRect().top + window.scrollY;
  const start = pinTop - window.innerHeight * 0.68;
  const end = pinTop - Math.max(112, window.innerHeight * 0.2);
  return { start, range: Math.max(1, end - start) };
}

function updateProcessScroll() {
  homeState.scrollFrame = null;
  if (!document.querySelector(".process-story").classList.contains("scroll-motion")) return;
  if (homeState.scrollIntent && homeState.scrollIntent.until > performance.now()) return;
  homeState.scrollIntent = null;
  const { start, range } = getProcessBounds();
  const progress = Math.max(0, Math.min(1, (window.scrollY - start) / range));
  setProcessStep(Math.round(progress * 2), { fromScroll: true });
}

function updateScrollMode() {
  const enabled = wideQuery.matches && !motionQuery.matches;
  document.querySelector(".process-story").classList.toggle("scroll-motion", enabled);
  document.querySelector(".process-preview").classList.toggle("is-scroll", enabled);
  cancelAnimationFrame(homeState.scrollAnimation);
  homeState.scrollAnimation = null;
  homeState.scrollIntent = null;
  setProcessStep(homeState.processStep, { fromScroll: true });
  updateProcessScroll();
}

function scrollHomeTo(endY, hash, focusTarget = null) {
  cancelAnimationFrame(homeState.scrollAnimation);
  const destination = Math.max(0, Math.min(endY, document.documentElement.scrollHeight - window.innerHeight));
  const complete = () => {
    if (hash) history.replaceState(null, "", hash);
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  };
  if (motionQuery.matches) {
    window.scrollTo(0, destination);
    complete();
    return;
  }
  const startY = window.scrollY;
  const distance = destination - startY;
  const duration = Math.min(1100, Math.max(500, Math.abs(distance) * 0.4));
  const startedAt = performance.now();
  const animate = (now) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
    window.scrollTo(0, startY + distance * eased);
    if (progress < 1) {
      homeState.scrollAnimation = requestAnimationFrame(animate);
    } else {
      homeState.scrollAnimation = null;
      complete();
    }
  };
  homeState.scrollAnimation = requestAnimationFrame(animate);
}

function syncHeroVisibility() {
  const rect = document.querySelector(".hero-slide").getBoundingClientRect();
  const visible = rect.bottom > 0 && rect.top < window.innerHeight;
  if (homeState.heroVisible !== visible) {
    homeState.heroVisible = visible;
    syncHeroPlayback();
  }
}

function initHomeMotion() {
  syncHeroVisibility();
  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) entry.target.classList.add("is-visible");
      if (entry.target.id === "process") entry.target.classList.toggle("in-view", entry.isIntersecting);
    });
  }, { threshold: 0.08 });
  document.querySelectorAll(".home-slide").forEach((section) => sectionObserver.observe(section));
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (event) => {
      const href = anchor.getAttribute("href");
      const target = href && href !== "#" ? document.querySelector(href) : null;
      if (!target) return;
      event.preventDefault();
      const offset = window.innerWidth <= 680 ? 84 : 104;
      const focusTarget = anchor.classList.contains("skip-link") ? target : null;
      scrollHomeTo(target.getBoundingClientRect().top + window.scrollY - offset, href, focusTarget);
    });
  });
  ["wheel", "touchstart"].forEach((eventName) => {
    window.addEventListener(eventName, () => {
      cancelAnimationFrame(homeState.scrollAnimation);
      homeState.scrollAnimation = null;
      homeState.scrollIntent = null;
    }, { passive: true });
  });
  window.addEventListener("scroll", () => {
    syncHeroVisibility();
    if (homeState.scrollFrame === null) homeState.scrollFrame = requestAnimationFrame(updateProcessScroll);
  }, { passive: true });
  window.addEventListener("resize", () => {
    updateScrollMode();
    syncHeroVisibility();
  });
  document.addEventListener("visibilitychange", syncHeroPlayback);
}

function syncLanguagePreview(animate = false) {
  const names = { "zh-Hans": "普通话", yue: "粵語", en: "English" };
  const captionKeys = { "zh-Hans": "home.mandarinCaption", yue: "home.cantoneseCaption", en: "home.englishCaption" };
  home$("languagePreviewTitle").textContent = names[homeState.lang];
  home$("languagePreviewCaption").textContent = homeT(captionKeys[homeState.lang], "自动识别语音");
  document.querySelectorAll("[data-home-lang]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.homeLang === homeState.lang));
  });
  if (animate && !motionQuery.matches) {
    document.querySelector(".language-preview").animate(
      [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "translateY(0)" }],
      { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" },
    );
  }
}

async function refreshHomeBootstrap() {
  const version = ++homeState.requestVersion;
  try {
    const response = await fetch(`/api/bootstrap?lang=${encodeURIComponent(homeState.lang)}`);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.detail || "Bootstrap failed");
    if (version !== homeState.requestVersion) return;
    homeState.bootstrap = payload;
    fillHomeContent();
  } catch {
    if (version === homeState.requestVersion) home$("speechStage").textContent = homeT("home.loadError", "静态内容 · 后端未连接");
  }
}

async function changeHomeLanguage(lang) {
  if (!["zh-Hans", "yue", "en"].includes(lang)) return;
  homeState.lang = lang;
  try { localStorage.setItem("civicvoice-lang", lang); } catch { /* Storage is optional. */ }
  home$("languageSelect").value = lang;
  window.civicvoiceApplyTranslations(lang);
  syncLanguagePreview(true);
  if (homeState.bootstrap) fillHomeContent();
  renderHero(homeState.elapsed);
  await refreshHomeBootstrap();
}

function initHome() {
  home$("languageSelect").value = homeState.lang;
  window.civicvoiceApplyTranslations(homeState.lang);
  syncLanguagePreview();
  fillHomeContent();
  addWaveBars();
  setProcessStep(0, { fromScroll: true });
  updateScrollMode();
  initHomeMotion();
  syncHeroPlayback();
  home$("languageSelect").addEventListener("change", (event) => changeHomeLanguage(event.target.value));
  document.querySelectorAll("[data-home-lang]").forEach((button) => {
    button.addEventListener("click", () => changeHomeLanguage(button.dataset.homeLang));
  });
  home$("animationToggle").addEventListener("click", () => {
    homeState.manualPaused = !homeState.manualPaused;
    syncHeroPlayback();
  });
  home$("animationReplay").addEventListener("click", replayHero);
  document.querySelectorAll(".process-tab").forEach((tab, index) => {
    tab.addEventListener("click", () => setProcessStep(index));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? 2 : (index + (event.key === "ArrowRight" ? 1 : -1) + 3) % 3;
      setProcessStep(next, { focus: true });
    });
  });
  motionQuery.addEventListener("change", () => {
    homeState.manualPaused = false;
    updateScrollMode();
    syncHeroPlayback();
  });
  window.addEventListener("beforeunload", () => {
    cancelAnimationFrame(homeState.animationFrame);
    cancelAnimationFrame(homeState.scrollFrame);
    cancelAnimationFrame(homeState.scrollAnimation);
  });
  refreshHomeBootstrap();
}

initHome();
