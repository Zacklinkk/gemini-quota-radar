#!/bin/bash
EXT_DIR="$(cd "$(dirname "$0")" && pwd)"
echo -n "chrome://extensions/" | pbcopy
open -R "$EXT_DIR/manifest.json"
open -a "Google Chrome"
echo "========================================================"
echo "已打开 Finder 并定位到扩展目录：$EXT_DIR"
echo "已将 chrome://extensions/ 复制到剪贴板。"
echo ""
echo "在 Google Chrome 中："
echo "1. 新建标签页粘贴访问 chrome://extensions/"
echo "2. 打开右上角「开发者模式」"
echo "3. 点击「加载已解压的扩展程序」，选择该文件夹即可。"
echo "========================================================"
