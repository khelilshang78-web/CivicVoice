@echo off
setlocal
cd /d "%~dp0"
set HF_HOME=D:\civicvoice-cache\huggingface
set MODELSCOPE_CACHE=D:\civicvoice-cache\modelscope
set FUNASR_HOME=D:\civicvoice-cache\funasr
if not exist "D:\civicvoice-cache\" (
  echo Missing D:\civicvoice-cache junction required by the native ASR library.
  pause
  exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
  echo Missing .venv. Install the project environment before starting.
  pause
  exit /b 1
)
start "CivicVoice local server" ".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8765
timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:8765/"
echo Demo started. Close the CivicVoice local server window to stop it.
endlocal
