importScripts("shared/extractors.js");

const E = globalThis.AIProExtractors;

const PATROL_TARGETS = [
  {
    bucket: "flowMonthly",
    label: "Flow",
    url: "https://labs.google/fx/tools/flow",
    matchPatterns: ["https://labs.google/fx/*", "https://flow.google/*"]
  },
  {
    bucket: "driveStorage",
    label: "Google One",
    url: "https://one.google.com/storage",
    matchPatterns: ["https://one.google.com/*"]
  },
  {
    bucket: "colabCu",
    label: "Colab",
    url: "https://colab.research.google.com/",
    matchPatterns: ["https://colab.research.google.com/*"]
  },
  {
    bucket: "apiCredit",
    label: "Cloud / AI Studio",
    url: "https://aistudio.google.com/usage",
    matchPatterns: ["https://console.cloud.google.com/billing*", "https://aistudio.google.com/*"]
  },
  {
    bucket: "notebookLm",
    label: "NotebookLM",
    url: "https://notebooklm.google.com/",
    matchPatterns: ["https://notebooklm.google.com/*"]
  }
];

async function getStoredState() {
  const res = await chrome.storage.local.get(["quotas", "patrolStatus"]);
  const quotas = E.normalizeQuotas(res.quotas);
  return { quotas, patrolStatus: res.patrolStatus || null };
}

async function setupAlarmsAndSidePanel() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
  const { quotas } = await getStoredState();
  await chrome.storage.local.set({ quotas });

  const periodMinutes = Math.max(60, (quotas.settings.autoPatrolHours || 6) * 60);
  chrome.alarms.create("auto_patrol_quotas", { periodInMinutes: periodMinutes });
  chrome.alarms.create("daily_expiration_guard", { delayInMinutes: 5, periodInMinutes: 360 });
}

chrome.runtime.onInstalled.addListener(() => setupAlarmsAndSidePanel());
chrome.runtime.onStartup.addListener(() => setupAlarmsAndSidePanel());

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === "QUOTA_SCRAPED") {
    getStoredState().then(async ({ quotas }) => {
      const target = quotas[msg.bucket] || {};
      quotas[msg.bucket] = Object.assign({}, target, msg.data, {
        source: "auto-dom",
        diag: "DOM 自动实测命中",
        updatedAt: new Date().toISOString()
      });
      await chrome.storage.local.set({ quotas });
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "START_SILENT_PATROL") {
    runSilentPatrol().then((summary) => sendResponse(summary));
    return true;
  }

  if (msg.type === "SCAN_CURRENT_ACTIVE_TAB") {
    scanCurrentActiveTab().then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === "TEST_EXPIRATION_NOTIFICATION") {
    fireExpirationNotification(true).then((info) => sendResponse(info));
    return true;
  }
});

function waitForTabComplete(tabId, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        chrome.tabs.onUpdated.removeListener(listener);
        resolve(false);
      }
    }, timeoutMs);

    function listener(updatedId, changeInfo) {
      if (updatedId === tabId && changeInfo.status === "complete" && !done) {
        done = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve(true);
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function sendScanWithInjectFallback(tabId, msgType) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: msgType });
  } catch (_) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["shared/extractors.js", "content/collector.js"]
      });
      await new Promise((r) => setTimeout(r, 400));
      return await chrome.tabs.sendMessage(tabId, { type: msgType });
    } catch (err) {
      return { ok: false, hit: false, diag: "无法注入当前页面（请确认是受支持的 Google 网页）", error: String(err) };
    }
  }
}

async function scanCurrentActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const tab = tabs && tabs[0];
  if (!tab || !tab.id || !tab.url) {
    return { hit: false, diag: "未找到当前激活标签页" };
  }
  if (/^chrome:|^edge:|^about:/i.test(tab.url)) {
    return { hit: false, diag: "请先切换到 Flow / Colab / Google One / GCP 赠金页后再点击" };
  }
  return await sendScanWithInjectFallback(tab.id, "SCAN_ACTIVE_TAB");
}

async function runSilentPatrol() {
  const startedAt = new Date().toISOString();
  await chrome.storage.local.set({
    patrolStatus: { running: true, startedAt, step: "正在启动静默巡检..." }
  });

  const results = [];
  for (const item of PATROL_TARGETS) {
    await chrome.storage.local.set({
      patrolStatus: { running: true, startedAt, step: `正在读取 ${item.label}...` }
    });

    let createdTabId = null;
    let targetTabId = null;
    try {
      // Prefer reusing an already-open tab so live Notebook / Billing / Flow views get read directly!
      const existingTabs = await chrome.tabs.query({ url: item.matchPatterns });
      if (existingTabs && existingTabs.length > 0 && existingTabs[0].id) {
        targetTabId = existingTabs[0].id;
      } else {
        const tab = await chrome.tabs.create({ url: item.url, active: false, pinned: true });
        createdTabId = tab.id;
        targetTabId = tab.id;
        await waitForTabComplete(createdTabId, 12000);
        await new Promise((r) => setTimeout(r, 3200));
      }

      const resp = await sendScanWithInjectFallback(targetTabId, "TRIGGER_PATROL_SCAN");
      const hit = Boolean(resp && resp.hit);
      const diag = resp?.diag || (hit ? "DOM 自动实测命中" : "未检测到余额文案");

      if (!hit) {
        const { quotas } = await getStoredState();
        if (quotas[item.bucket]) {
          quotas[item.bucket].diag = diag;
          await chrome.storage.local.set({ quotas });
        }
      }

      results.push({
        bucket: item.bucket,
        label: item.label,
        hit,
        reusedTab: createdTabId === null,
        diag
      });
    } catch (err) {
      results.push({ bucket: item.bucket, label: item.label, hit: false, diag: String(err) });
    } finally {
      if (createdTabId !== null) {
        try {
          await chrome.tabs.remove(createdTabId);
        } catch (_) {}
      }
    }
  }

  const finishedAt = new Date().toISOString();
  const statusObj = { running: false, startedAt, finishedAt, results };
  await chrome.storage.local.set({ patrolStatus: statusObj });
  await fireExpirationNotification(false);
  return statusObj;
}

async function fireExpirationNotification(forceDemo) {
  const { quotas } = await getStoredState();
  const metrics = E.computeCapacityMetrics(quotas, new Date());

  const criticalOrWarn = metrics.alerts[0];
  if (!forceDemo && !criticalOrWarn) {
    return { fired: false, reason: "no_active_alert" };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  if (!forceDemo) {
    const last = await chrome.storage.local.get("lastAlertDate");
    if (last.lastAlertDate === todayIso) {
      return { fired: false, reason: "already_notified_today" };
    }
    await chrome.storage.local.set({ lastAlertDate: todayIso });
  }

  const title = criticalOrWarn
    ? criticalOrWarn.title
    : `Gemini Quota Radar · 距月底清零 ${metrics.calendar.daysRemaining} 天`;

  const message = criticalOrWarn
    ? criticalOrWarn.detail
    : `视频净产能余 ${(metrics.video.netTotalSeconds / 60).toFixed(1)} 分钟（约 ${metrics.video.fullAiEpisodes} 期 5 分钟视频），Colab 余 ${metrics.compute.l4Hours} h L4。`;

  const notifId = `gqr-alert-${Date.now()}`;
  await chrome.notifications.create(notifId, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title,
    message,
    priority: 2
  });

  return { fired: true, notifId, title, message };
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "auto_patrol_quotas") {
    runSilentPatrol();
  } else if (alarm.name === "daily_expiration_guard") {
    fireExpirationNotification(false);
  }
});

chrome.notifications.onClicked.addListener(() => {
  chrome.tabs.create({ url: "https://labs.google/fx/tools/flow" });
});
