@echo off
chcp 65001 >nul
set "EXT=%~dp0"
echo.
echo    B站评论时间机器 - 安装助手
echo    ==========================
echo.
echo    扩展目录：
echo    %EXT%
echo.
echo    已装过旧版？在扩展页点「重新加载」即可升级
echo    第一次安装：
echo      1. 在打开的 Edge 扩展页右上角打开「开发人员模式」
echo      2. 点击「加载解压缩的扩展」
echo      3. 选择上面的目录（可在地址栏直接粘贴路径）
echo.
echo    %EXT% | clip
echo    已把扩展路径复制到剪贴板
start msedge edge://extensions/
timeout /t 1 >nul
echo.
echo    已尝试打开 edge://extensions/
echo.
pause
