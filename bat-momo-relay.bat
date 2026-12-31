@echo off
setlocal
title XD Manager - MoMo Sandbox Relay
pushd "%~dp0" || exit /b 1
where node.exe >nul 2>&1 && where npx.cmd >nul 2>&1
if errorlevel 1 (
  echo Can cai Node.js va npm de chay MoMo Relay.
  pause
  exit /b 1
)
node momo-vn-relay.cjs
set "result=%errorlevel%"
popd
if not "%result%"=="0" (
  echo MoMo Relay da dung. Kiem tra ket noi mang va cong 8787.
  pause
)
exit /b %result%
