@echo off
REM Cift tikla: TUM sarkilarin sozlerini ses tanima ile esler (5500 sarki).
REM Uzun surer (birkac saat). Yarida kapatirsan tekrar ac: bitenler atlanir, kaldigi yerden devam eder.
chcp 65001 >nul
cd /d "%~dp0"
set PY=python
if exist ".venv\Scripts\python.exe" set PY=.venv\Scripts\python.exe
%PY% -m pip install -q faster-whisper rapidfuzz >> veri\pip_kayit.txt 2>&1
%PY% 6_soz_esle.py --hepsi
echo.
echo Bitti. Telefonda gormek icin mobil klasorunde: npx.cmd expo start -c
pause
