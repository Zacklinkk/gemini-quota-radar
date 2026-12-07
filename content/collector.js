(function () {
  "use strict";

  const E = globalThis.AIProExtractors;
  if (!E) return;

  function detectSiteKind(url) {
    if (/accounts\.google\.com/i.test(url)) return "auth_wall";
    if (/labs\.google\/fx|flow\.google/i.test(url)) return "flow";
    if (/colab\.research\.google\.com/i.test(url)) return "colab";
    if (/one\.google\.com/i.test(url)) return "drive";
    if (/aistudio\.google\.com|console\.cloud\.google\.com/i.test(url)) return "cloud";
    if (/notebooklm\.google\.com/i.test(url)) return "notebooklm";
    return null;
  }

  function collectDeepText(rootNode, maxChars) {
    const chunks = [];
    let total = 0;
    const limit = maxChars || 90000;

    function walk(node) {
      if (!node || total >= limit) return;
      if (node.nodeType === Node.TEXT_NODE) {
        const v = node.nodeValue ? node.nodeValue.trim() : "";
        if (v) {
          chunks.push(v);
          total += v.length;
        }
        return;
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = node.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") return;
        const aria = node.getAttribute && (node.getAttribute("aria-label") || node.getAttribute("title"));
        if (aria) {
          chunks.push(aria);
          total += aria.length;
        }
        if (node.shadowRoot) walk(node.shadowRoot);
      }
      const children = node.childNodes;
      if (children) {
        for (let i = 0; i < children.length && total < limit; i++) {
          walk(children[i]);
        }
      }
    }

    walk(rootNode || document.body);
    return chunks.join(" ");
  }

  function countNotebookLmCards() {
    try {
      const cards = document.querySelectorAll("project-button, .project-button, [data-project-id], mat-card.project-card");
      return cards.length > 0 ? cards.length : null;
    } catch (_) {
      return null;
    }
  }

  function tryExpandColabResourcePane() {
    try {
      const candidates = document.querySelectorAll(
        "colab-connect-button, colab-usage-bar, [aria-label*='compute unit' i], [aria-label*='计算单元'], [aria-label*='资源']"
      );
      for (const el of candidates) {
        if (el.shadowRoot) {
          const btn = el.shadowRoot.querySelector("md-text-button, button, [role='button']");
          if (btn) {
            btn.click();
            return true;
          }
        }
      }
    } catch (_) {}
    return false;
  }

  let lastSentSignature = "";

  function scanNow(reason) {
    const kind = detectSiteKind(location.href);
    if (!kind || !document.body) return { hit: false, kind, diag: "非目标页面" };
    if (kind === "auth_wall") return { hit: false, kind, diag: "需要先在浏览器登录 Google 账号" };

    const text = collectDeepText(document.body, 90000);
    const matches = [];

    if (kind === "flow") {
      const res = E.extractFlowCredits(text);
      if (res) matches.push({ bucket: "flowMonthly", data: res });
    } else if (kind === "colab") {
      const res = E.extractColabComputeUnits(text);
      if (res) matches.push({ bucket: "colabCu", data: res });
    } else if (kind === "drive") {
      const res = E.extractDriveStorage(text);
      if (res) matches.push({ bucket: "driveStorage", data: res });
    } else if (kind === "cloud") {
      const bundle = E.extractCloudCreditsBundle(text);
      if (bundle.gcpTrialCredit) matches.push({ bucket: "gcpTrialCredit", data: bundle.gcpTrialCredit });
      if (bundle.apiCredit) matches.push({ bucket: "apiCredit", data: bundle.apiCredit });
    } else if (kind === "notebooklm") {
      const res = E.extractNotebookLm(text, countNotebookLmCards());
      if (res) matches.push({ bucket: "notebookLm", data: res });
    }

    if (matches.length > 0) {
      const sig = JSON.stringify(matches);
      if (sig !== lastSentSignature || reason === "patrol" || reason === "active_tab") {
        lastSentSignature = sig;
        for (const m of matches) {
          try {
            chrome.runtime.sendMessage({
              type: "QUOTA_SCRAPED",
              bucket: m.bucket,
              data: m.data,
              pageUrl: location.href,
              reason: reason || "passive"
            });
          } catch (_) {}
        }
      }
      return { hit: true, kind, buckets: matches.map((m) => m.bucket), diag: "DOM 自动提取成功" };
    }

    const hintMap = {
      flow: "页面未显示积分数字（请进入 Flow 创作页或点开右上角积分菜单后点「读当前页」）",
      colab: "首页不展示算力余额（请打开任意 Notebook 并展开右上角「查看资源」后点「读当前页」）",
      drive: "未匹配到存储用量文案（请确认已登录并打开 one.google.com/storage）",
      cloud: "未检测到赠金数字（请打开 GCP 结算台「赠金」页后点「读当前页」，或复制表格粘贴解析）",
      notebooklm: "未匹配到笔记本数量或用量条"
    };
    return { hit: false, kind, diag: hintMap[kind] || "未检测到余额文案" };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && (msg.type === "TRIGGER_PATROL_SCAN" || msg.type === "SCAN_ACTIVE_TAB")) {
      const kind = detectSiteKind(location.href);
      if (kind === "colab") tryExpandColabResourcePane();
      setTimeout(() => {
        const res = scanNow(msg.type === "SCAN_ACTIVE_TAB" ? "active_tab" : "patrol");
        sendResponse(Object.assign({ ok: true, url: location.href }, res));
      }, kind === "colab" ? 1200 : 250);
      return true;
    }
  });

  setTimeout(() => scanNow("idle_2s"), 2000);
  setTimeout(() => scanNow("idle_6s"), 6000);

  let timer = null;
  const obs = new MutationObserver(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => scanNow("mutation"), 1800);
  });
  if (document.documentElement) {
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
