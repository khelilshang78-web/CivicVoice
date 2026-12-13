import io
import logging
import os
import re
import tempfile
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE_DIR = ROOT / ".cache"
LIBRARY_CACHE_ALIAS = Path(r"D:\civicvoice-cache")
LIBRARY_CACHE_DIR = LIBRARY_CACHE_ALIAS if LIBRARY_CACHE_ALIAS.exists() else CACHE_DIR
TEMP_DIR = CACHE_DIR / "tmp"
os.environ.setdefault("HF_HOME", str(LIBRARY_CACHE_DIR / "huggingface"))
os.environ.setdefault("MODELSCOPE_CACHE", str(LIBRARY_CACHE_DIR / "modelscope"))
os.environ.setdefault("FUNASR_HOME", str(LIBRARY_CACHE_DIR / "funasr"))

MODEL_ID = "FunAudioLLM/SenseVoiceSmall"
MAX_AUDIO_BYTES = 12 * 1024 * 1024
MAX_DURATION_SECONDS = 30.0
logger = logging.getLogger(__name__)


class ASRError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class SenseVoiceEngine:
    def __init__(self) -> None:
        self._model = None
        self._lock = threading.Lock()
        self._loaded = False

    @property
    def status(self) -> dict[str, object]:
        return {
            "model_id": MODEL_ID,
            "loaded": self._loaded,
            "mode": "local_cpu",
            "max_duration_seconds": MAX_DURATION_SECONDS,
        }

    def _local_model_dir(self) -> Path | None:
        snapshots = (
            LIBRARY_CACHE_DIR
            / "huggingface"
            / "hub"
            / "models--FunAudioLLM--SenseVoiceSmall"
            / "snapshots"
        )
        if not snapshots.exists():
            return None
        candidates = [
            path
            for path in snapshots.iterdir()
            if path.is_dir()
            and (path / "config.yaml").exists()
            and (path / "model.pt").exists()
            and (path / "chn_jpn_yue_eng_ko_spectok.bpe.model").exists()
        ]
        return max(candidates, key=lambda path: path.stat().st_mtime) if candidates else None

    def _load_model(self):
        if self._model is not None:
            return self._model
        try:
            import torch
            from funasr import AutoModel

            model_dir = self._local_model_dir()
            if model_dir is None:
                from huggingface_hub import snapshot_download

                snapshot_download(
                    MODEL_ID,
                    cache_dir=str(LIBRARY_CACHE_DIR / "huggingface" / "hub"),
                )
                model_dir = self._local_model_dir()
            if model_dir is None:
                raise FileNotFoundError("SenseVoiceSmall local snapshot is incomplete")
            torch.set_num_threads(max(1, min(4, (os.cpu_count() or 2) // 2)))
            self._model = AutoModel(
                model=str(model_dir),
                model_path=str(model_dir),
                device="cpu",
                hub="hf",
                disable_update=True,
            )
            self._loaded = True
            return self._model
        except Exception as exc:
            self._loaded = False
            logger.exception("SenseVoice model loading failed")
            raise ASRError(
                "本地粤语模型加载失败。请确认首次模型下载已完成、依赖兼容及内存充足，然后重试。",
                status_code=503,
            ) from exc

    def transcribe(self, audio_bytes: bytes) -> dict[str, object]:
        if not audio_bytes:
            raise ASRError("音频文件为空。")
        if len(audio_bytes) > MAX_AUDIO_BYTES:
            raise ASRError("音频文件超过 12 MB 上限。", status_code=413)
        if not self._lock.acquire(blocking=False):
            raise ASRError("本地模型正在处理另一段音频，请稍后重试。", status_code=429)
        started = time.perf_counter()
        try:
            return self._transcribe_locked(audio_bytes, started)
        finally:
            self._lock.release()

    def _transcribe_locked(self, audio_bytes: bytes, started: float) -> dict[str, object]:
        try:
            import numpy as np
            import soundfile as sf
        except ImportError as exc:
            raise ASRError("音频处理依赖尚未安装。", status_code=503) from exc
        try:
            samples, sample_rate = sf.read(io.BytesIO(audio_bytes), dtype="float32", always_2d=True)
        except Exception as exc:
            raise ASRError("无法解码音频。请上传有效的 PCM WAV 文件；网页录音会自动转换格式。", status_code=415) from exc
        if sample_rate <= 0 or samples.shape[0] == 0:
            raise ASRError("音频没有有效采样内容。")
        duration = samples.shape[0] / sample_rate
        if duration > MAX_DURATION_SECONDS:
            raise ASRError(f"音频为 {duration:.1f} 秒，超过 {MAX_DURATION_SECONDS:.0f} 秒上限；请缩短查询。", status_code=413)
        if not np.isfinite(samples).all():
            raise ASRError("音频包含无效数值，请重新录制。")
        mono = samples.mean(axis=1)
        if float(np.sqrt(np.mean(np.square(mono)))) < 0.00001:
            raise ASRError("没有检测到足够清晰的语音，请靠近麦克风重试。", status_code=422)
        if sample_rate != 16000:
            target_length = max(1, round(len(mono) * 16000 / sample_rate))
            mono = np.interp(
                np.linspace(0.0, 1.0, target_length),
                np.linspace(0.0, 1.0, len(mono)),
                mono,
            ).astype(np.float32)
        TEMP_DIR.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="asr-", dir=TEMP_DIR) as temp_dir:
            wav_path = Path(temp_dir) / "input.wav"
            sf.write(wav_path, mono, 16000, subtype="PCM_16")
            model = self._load_model()
            try:
                result = model.generate(
                    input=str(wav_path),
                    cache={},
                    language="auto",
                    use_itn=True,
                    batch_size=1,
                )
            except Exception as exc:
                logger.exception("SenseVoice inference failed")
                raise ASRError("本地语音识别失败，请缩短音频或稍后重试。", status_code=503) from exc
        raw_text = ""
        if isinstance(result, list) and result:
            first = result[0]
            raw_text = first.get("text", "") if isinstance(first, dict) else str(first)
        detected = re.search(r"<\|(zh|yue|en)\|>", raw_text)
        transcript = re.sub(r"<\|[^>]+\|>", "", raw_text).strip()
        if not transcript or not re.search(r"\w", transcript, flags=re.UNICODE):
            raise ASRError("模型没有返回可用转写，请尝试更清晰地录制或改用文字输入。", status_code=422)
        return {
            "transcript": transcript,
            "model_id": MODEL_ID,
            "mode": "local_cpu",
            "language": detected.group(1) if detected else "auto",
            "duration_seconds": round(duration, 3),
            "elapsed_ms": round((time.perf_counter() - started) * 1000, 1),
            "audio_retained": False,
            "note": "仅清理模型特殊标签；未用 LLM 改写，未使用情绪或声纹信息。",
        }


engine = SenseVoiceEngine()
