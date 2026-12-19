@echo off
REM Cift tikla: sarki sozlerini 30 sn onizlemelerle ses tanima (Whisper) ile esler.
REM Ilk seferde gerekli paketleri ve ses tanima modelini (~480 MB) indirir.
REM En populer 500 sarki ~30-60 dk surebilir; yarida kapatirsan kaldigi yerden devam eder.
chcp 65001 >nul
cd /d "%~dp0"
set PY=python
if exist ".venv\Scripts\python.exe" set PY=.venv\Scripts\python.exe
echo Paketler kuruluyor (kayit: veri\pip_kayit.txt)...
%PY% --version > veri\pip_kayit.txt 2>&1
%PY% -m pip install faster-whisper rapidfuzz >> veri\pip_kayit.txt 2>&1
if errorlevel 1 (
  echo.
  echo Paketler kurulamadi. Ayrinti: veri\pip_kayit.txt
  pause
  exit /b 1
)
%PY% 6_soz_esle.py %*
echo.
echo Bitti. Telefonda gormek icin mobil klasorunde: npx.cmd expo start -c
pause
