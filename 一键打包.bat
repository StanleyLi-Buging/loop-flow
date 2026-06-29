@echo off
chcp 65001 >nul
title LoopFlow 一键打包

:: 检查 Node.js
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未找到 Node.js，请先安装 Node.js
    pause
    exit /b 1
)

:: 切换到脚本所在目录
cd /d "%~dp0"

:: 运行 Node.js 打包脚本
node "%~dp0build.js"

echo.
pause
