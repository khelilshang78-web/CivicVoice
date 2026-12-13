import time
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from .asr import ASRError, MAX_AUDIO_BYTES, engine
from .i18n import localize
from .services import PROFILES, analyze, bootstrap, character_error_rate, evaluate_scenarios

ROOT = Path(__file__).resolve().parents[1]
STATIC_DIR = ROOT / "static"

app = FastAPI(
    title="粤语政务语音导航 Demo",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


class AnalyzeRequest(BaseModel):
    text: str = Field(default="", max_length=2000)
    region: Literal["hk", "mainland"] | None = None
    profile_id: str | None = None
    answers: dict[str, Any] = Field(default_factory=dict)
    selected_service: str | None = None
    confirmed: bool
    lang: Literal["zh-Hans", "zh-Hant", "yue", "en"] = "zh-Hans"


class CERRequest(BaseModel):
    reference: str = Field(default="", max_length=5000)
    hypothesis: str = Field(default="", max_length=5000)
    lang: Literal["zh-Hans", "zh-Hant", "yue", "en"] = "zh-Hans"


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self'; "
        "img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; "
        "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    )
    return response


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "asr": engine.status}


@app.get("/api/bootstrap")
def get_bootstrap(lang: Literal["zh-Hans", "zh-Hant", "yue", "en"] = "zh-Hans") -> dict[str, Any]:
    payload = bootstrap()
    payload["asr"] = engine.status
    return localize(payload, lang)


@app.post("/api/analyze")
def post_analyze(payload: AnalyzeRequest) -> dict[str, Any]:
    if not payload.confirmed:
        raise HTTPException(status_code=400, detail=localize("请先确认转写或文字输入，再分析候选需求。", payload.lang))
    if payload.profile_id and payload.profile_id not in PROFILES:
        raise HTTPException(status_code=400, detail=localize("所选虚构档案不存在。", payload.lang))
    started = time.perf_counter()
    result = analyze(
        payload.text,
        region=payload.region,
        profile_id=payload.profile_id,
        answers=payload.answers,
        selected_service=payload.selected_service,
    )
    result["analysis_ms"] = round((time.perf_counter() - started) * 1000, 3)
    return localize(result, payload.lang)


@app.post("/api/asr")
async def post_asr(audio: UploadFile = File(...), lang: Literal["zh-Hans", "zh-Hant", "yue", "en"] = "zh-Hans") -> dict[str, Any]:
    content = await audio.read(MAX_AUDIO_BYTES + 1)
    await audio.close()
    try:
        result = await run_in_threadpool(engine.transcribe, content)
        return localize(result, lang)
    except ASRError as exc:
        return JSONResponse(status_code=exc.status_code, content={"detail": localize(exc.message, lang)})


@app.post("/api/evaluate")
def post_evaluate(lang: Literal["zh-Hans", "zh-Hant", "yue", "en"] = "zh-Hans") -> dict[str, Any]:
    return localize(evaluate_scenarios(), lang)


@app.post("/api/evaluate/cer")
def post_cer(payload: CERRequest) -> dict[str, Any]:
    result = character_error_rate(payload.reference, payload.hypothesis)
    result["normalization"] = "去除空白与 Unicode 标点、英文转小写；不统一简繁，不改写口语。"
    return localize(result, payload.lang)


@app.get("/", include_in_schema=False)
def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "home.html")


@app.get("/demo", include_in_schema=False)
def demo() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
