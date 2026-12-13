FROM python:3.11-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends libsndfile1 ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -m -u 1000 user

USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    HF_HOME=/home/user/app/.cache/huggingface \
    MODELSCOPE_CACHE=/home/user/app/.cache/modelscope \
    FUNASR_HOME=/home/user/app/.cache/funasr \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    DO_NOT_TRACK=1

WORKDIR $HOME/app
COPY --chown=user requirements.txt ./requirements.txt
RUN python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
       torch==2.15.0 torchaudio==2.11.1 \
    && python -m pip install --no-cache-dir -r requirements.txt

COPY --chown=user app ./app
COPY --chown=user static ./static
COPY --chown=user data ./data
RUN python -c "from pathlib import Path; from huggingface_hub import snapshot_download; p = Path(snapshot_download('FunAudioLLM/SenseVoiceSmall', revision='3847d57b6bdf2dd8875cb1508d2af43d80a16bf7', cache_dir='/home/user/app/.cache/huggingface/hub')); assert (p / 'model.pt').is_file(); assert (p / 'config.yaml').is_file(); assert (p / 'chn_jpn_yue_eng_ko_spectok.bpe.model').is_file(); print(p)"

ENV HF_HUB_OFFLINE=1
EXPOSE 7860
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
