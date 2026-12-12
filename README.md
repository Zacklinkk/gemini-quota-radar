# Gemini Quota Radar

**别让你的 Google AI Pro 会员权益在月底悄悄清零。**

一个极简、零后端、遵循 Google Material 3 风格的 Chrome 侧边栏扩展（Manifest V3），帮助你实时追踪 **Google AI Pro** 订阅附带的所有分散额度，并把枯燥的点数直接换算为**可落地的视频成片期数**与**小模型 GPU 训练轮次**。

> **Zero-config Chrome Side Panel extension (MV3)** that helps Google AI Pro subscribers actually use everything they pay for — tracking expiring video credits, Colab GPU compute units, Cloud/Developer API grants (converted to CNY), Drive storage, and NotebookLM limits locally inside your browser.

---

## 为什么我们要做这个项目？

大多数订阅 **Google AI Pro（$19.99/月）** 的用户，日常只用到了网页版 Gemini 对话和云盘扩容，**超过一半的真金白银权益因为分散在不同站点、没有统一账单、到期自动清零而被白白浪费**：

- **Google Flow 月度 1,000 点 + 每日 50 点视频积分**：月底/当日直接清零，不滚存。
- **Google Colab 每月 200 Compute Units**：足够在 L4 24GB 上跑约 52 小时小模型 SFT/DPO 微调，很多人甚至不知道会员自带。
- **Developer Program 每月 $10 API 赠金（+ 新户 $300 GCP 90 天赠金）**：散落在 AI Studio / Google Cloud 结算台，且不同账号币种（USD / JPY / CNY）换算麻烦。
- **Google One 5 TB 云盘** 与 **NotebookLM 4x 预算池**：没有统一的节奏视图。

**更重要的是：这些服务大多没有官方公开的余额 REST API。** 传统的服务端监控脚本需要导出浏览器 Cookie 或跑无头爬虫，极易失效且存在账号安全风险。因此我们选择做成 **纯本地 Chrome 扩展**——天然运行在你已登录的浏览器进程内，零密钥上传、零 Cookie 导出、数据 100% 留在 `chrome.storage.local`。

---

## 界面预览

| 多账号汇总 · P0→P2 优先队列 | 浅色单号 · 视频净产能 | 横向吸附 · 云赠金（CNY） | 深色账本 · 校准与同步桥 |
| :---: | :---: | :---: | :---: |
| ![Fleet Overview](docs/images/fleet-overview.png) | ![Light Overview](docs/images/light-overview.png) | ![Credits CNY](docs/images/light-credits-cny.png) | ![Dark Ledger](docs/images/dark-ledger.png) |

---

## 核心特性

- **多账号汇总 & 消耗顺位管理（v0.3.0 新增）**：
  - 同时管理多个 **AI Pro / AI Ultra 5x / AI Ultra 20x** 账号，支持标记消耗顺位（`P0 优先榨干` / `P1 本月副号` / `P2 主号底座`）与 `Antigravity 受限` 状态。
  - **全部汇总视图**：一键统计所有账号合并后的视频净成片期数、Colab GPU 总小时数与人民币赠金总额，按 `P0 → P1 → P2` 给出消耗队列。
  - **可选跨 Chrome Profile 本地同步桥（`bridge/sync_hub.py`）**：多号分布在不同 Chrome Profile 时，本机运行 `python3 bridge/sync_hub.py`（仅监听 `127.0.0.1:18960`，零第三方依赖）即可把多个 Profile 的抓取结果自动合并到同一面板。
- **支持 Ultra 第三方 Harness 独立池 & Antigravity 双池提示**：追踪 Ultra 独享的第三方 Harness（OpenCode / OpenClaw / Pi / Amp / fx）独立月度额度与试点倒计时，以及 Antigravity 内部 Gemini 与 Claude 双独立池。

- **Google Material 3 极简设计**：零 Emoji 堆砌，全站细线条 SVG 图标；默认浅色阶梯白（对标 Google One / AI Studio），一键切换 Gemini 深色；内置滑动胶囊 Tab、横向 `scroll-snap` 吸附卡片、四档磁吸废片率滑块与手风琴折叠抽屉。
- **双维度“产能折算”而非干瘪数字**：
  - **自媒体视频净产能**：合并月度 1,000 点与每日免费 50 点（Veo 3.1 Lite 按 10 点 / 8 秒），结合**可调抽卡废片率（默认 50%）**，实时算出毛片秒数、净可用分钟数、**5 分钟纯 AI 成片期数**及 **30% 空镜混剪期数**。
  - **小模型后训练算力产能**：将 Colab 剩余 Compute Units 实时换算为 **L4 / A100 / T4 可用小时数** 及 **4B–7B LoRA SFT + DPO 可迭代轮次**。
- **多币种 Cloud 赠金自动换算人民币（CNY）**：支持直接按原账单币种（`USD` / `JPY` / `CNY`）录入或抓取 `GCP Free Credit`（90 天倒计时）与 `Developer Monthly Credit`，统一换算展示人民币余额。
- **四重采集与校准链路（诚实标注证据来源）**：
  1. **日常被动嗅探**：正常浏览 Flow / Colab / Google One / AI Studio / NotebookLM 时自动解析页面文本（支持 Shadow DOM 穿透与中英文文案）。
  2. **后台静默巡检**：每 6 小时自动执行（或手动点击刷新按钮）；**优先复用已打开的同源标签页**，否则静默打开未激活页抓取后自动关闭，并记录逐站未命中诊断原因。
  3. **一键读取当前标签页**：打开 Colab 资源浮层或 GCP 赠金详情页后，点击标题栏扫描图标立即提取。
  4. **粘贴文本智能解析 & 回车校准**：支持把整个 GCP 赠金表格复制粘贴进文本框一键识别多笔赠金与到期日；手动校准支持回车直接保存。
- **月度节奏对比与清零系统通知**：将“本月已过时间百分比”与积分/算力消耗率并排对比，距离月底 `≤ 5 天` 或 GCP 赠金 `≤ 14 天` 时自动触发桌面通知。

---

## 快速安装（30 秒）

1. 克隆或下载本仓库：
   ```bash
   git clone https://github.com/Zacklinkk/gemini-quota-radar.git
   ```
2. 打开 Chrome 地址栏访问 `chrome://extensions/`（macOS 用户也可直接双击 `打开扩展安装引导.command`）。
3. 打开右上角 **开发者模式（Developer mode）**。
4. 点击左上角 **加载已解压的扩展程序（Load unpacked）**，选择 `gemini-quota-radar` 目录。
5. 将 **Gemini Quota Radar** 固定到工具栏，点击图标即可呼出右侧常驻侧边栏。

---

## 隐私与安全承诺

- **100% 本地运行**：无任何第三方服务器、埋点或遥测请求。
- **仅请求最小目标域权限**：只作用于 Google AI Pro 相关页面 DOM 读取，绝不读取或导出你的密码、Token 或 Cookie。

## License

[MIT](LICENSE)
