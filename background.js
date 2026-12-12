importScripts("shared/extractors.js");

const E = globalThis.AIProExtractors;

const PATROL_TARGETS = [
  { bucket: "flowMonthly", label: "Flow", url: "https://labs.google/fx/tools/flow", matchPatterns: ["https://labs.google/fx/*", "https://flow.google/*"] },
  { bucket: "driveStorage", label: "Google One", url: "https://one.google.com/storage", matchPatterns: ["https://one.google.com/*"] },
  { bucket: "colabCu", label: "Colab", url: "https://colab.research.google.com/", matchPatterns: ["https://colab.research.google.com/*"] },
  { bucket: "apiCredit", label: "Cloud / AI Studio", url: "https://aistudio.google.com/usage", matchPatterns: ["https://console.cloud.google.com/billing*", "https://aistudio.google.com/*"] },
  { bucket: "notebookLm", label: "NotebookLM", url: "https://notebooklm.google.com/", matchPatterns: ["https://notebooklm.google.com/*"] }
];

async function getFleetState() {
  const res = await chrome.storage.local.get(["fleetStore", "quotas", "patrolStatus"]);
  const store = E.normalizeStore(res.fleetStore, res.quotas);
  return { store, patrolStatus: res.patrolStatus || null };
}

async function persistFleetState(store) {
  await chrome.storage.local.set({ fleetStore: store });
  if (store.settings.bridgeEnabled && store.settings.bridgeUrl) {
    try {
      const activeAcc = store.accounts.find((a) => a.id === store.activeAccountId) || store.accounts[0];
      await fetch(`${store.settings.bridgeUrl}/accounts/${encodeURIComponent(activeAcc.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(activeAcc)
      });
    } catch (_) {}
  }
}

async function pullFromBridge(store) {
  if (!store.settings.bridgeEnabled || !store.settings.bridgeUrl) return { ok: false, reason: "bridge_disabled" };
  try {
    const resp = await fetch(`${store.settings.bridgeUrl}/accounts`);
    if (!resp.ok) return { ok: false, reason: `HTTP ${resp.status}` };
    const remoteList = await resp.json();
    if (!Array.isArray(remoteList)) return { ok: false, reason: "invalid_payload" };
    const byId = new Map(store.accounts.map((a) => [a.id, a]));
    for (const r of remoteList) {
      if (!r || !r.id) continue;
      if (r.id === store.activeAccountId && byId.has(r.id)) continue; // keep local active freshest
      byId.set(r.id, E.normalizeAccount(r));
    }
    store.accounts = Array.from(byId.values());
    await chrome.storage.local.set({ fleetStore: store });
    return { ok: true, count: store.accounts.length };
  } catch (err) {
    return { ok: false, reason: String(err) };
  }
}

async function setupAlarmsAndSidePanel() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
  const { store } = await getFleetState();
  await chrome.storage.local.set({ fleetStore: store });
  const periodMinutes = Math.max(60, (store.settings.autoPatrolHours || 6) * 60);
  chrome.alarms.create("auto_patrol_quotas", { periodInMinutes: periodMinutes });
  chrome.alarms.create("daily_expiration_guard", { delayInMinutes: 5, periodInMinutes: 360 });
}

chrome.runtime.onInstalled.addListener(() => setupAlarmsAndSidePanel());
chrome.runtime.onStartup.addListener(() => setupAlarmsAndSidePanel());

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === "QUOTA_SCRAPED") {
    getFleetState().then(async ({ store }) => {
      const acc = store.accounts.find((a) => a.id === store.activeAccountId) || store.accounts[0];
      if (acc && acc[msg.bucket]) {
        acc[msg.bucket] = Object.assign({}, acc[msg.bucket], msg.data, {
          source: "auto-dom",
          diag: "DOM 自动实测命中",
          updatedAt: new Date().toISOString()
        });
        await persistFleetState(store);
      }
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

  if (msg.type === "SYNC_BRIDGE_NOW") {
    getFleetState().then(async ({ store }) => {
      await persistFleetState(store);
      const r = await pullFromBridge(store);
      sendResponse(r);
    });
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
      if (!done) { done = true; chrome.tabs.onUpdated.removeListener(listener); resolve(false); }
    }, timeoutMs);
    function listener(updatedId, changeInfo) {
      if (updatedId === tabId && changeInfo.status === "complete" && !done) {
        done = true; clearTimeout(timer); chrome.tabs.onUpdated.removeListener(listener); resolve(true);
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
      await chrome.scripting.executeScript({ target: { tabId }, files: ["shared/extractors.js", "content/collector.js"] });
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
  if (!tab || !tab.id || !tab.url) return { hit: false, diag: "未找到当前激活标签页" };
  if (/^chrome:|^edge:|^about:/i.test(tab.url)) return { hit: false, diag: "请先切换到 Flow / Colab / Google One / GCP 赠金页后再点击" };
  return await sendScanWithInjectFallback(tab.id, "SCAN_ACTIVE_TAB");
}

async function runSilentPatrol() {
  const startedAt = new Date().toISOString();
  await chrome.storage.local.set({ patrolStatus: { running: true, startedAt, step: "正在启动静默巡检..." } });
  const results = [];

  for (const item of PATROL_TARGETS) {
    await chrome.storage.local.set({ patrolStatus: { running: true, startedAt, step: `正在读取 ${item.label}...` } });
    let createdTabId = null;
    let targetTabId = null;
    try {
      const existingTabs = await chrome.tabs.query({ url: item.matchPatterns });
      if (existingTabs && existingTabs.length > 0 && existingTabs[0].id) {
        targetTabId = existingTabs[0].id;
      } else {
        const tab = await chrome.tabs.create({ url: item.url, active: false, pinned: true });
        createdTabId = tab.id;
        targetTabId = tab.id;
        await waitForTabComplete(createdTabId, 12000);
        await new Promise((r) => setTimeout(r, 3000));
      }
      const resp = await sendScanWithInjectFallback(targetTabId, "TRIGGER_PATROL_SCAN");
      const hit = Boolean(resp && resp.hit);
      const diag = resp?.diag || (hit ? "DOM 自动实测命中" : "未检测到余额文案");
      if (!hit) {
        const { store } = await getFleetState();
        const acc = store.accounts.find((a) => a.id === store.activeAccountId) || store.accounts[0];
        if (acc && acc[item.bucket]) {
          acc[item.bucket].diag = diag;
          await persistFleetState(store);
        }
      }
      results.push({ bucket: item.bucket, label: item.label, hit, diag });
    } catch (err) {
      results.push({ bucket: item.bucket, label: item.label, hit: false, diag: String(err) });
    } finally {
      if (createdTabId !== null) {
        try { await chrome.tabs.remove(createdTabId); } catch (_) {}
      }
    }
  }

  const { store } = await getFleetState();
  await pullFromBridge(store);

  const finishedAt = new Date().toISOString();
  const statusObj = { running: false, startedAt, finishedAt, results };
  await chrome.storage.local.set({ patrolStatus: statusObj });
  await fireExpirationNotification(false);
  return statusObj;
}

async function fireExpirationNotification(forceDemo) {
  const { store } = await getFleetState();
  const fleet = E.computeFleetMetrics(store, new Date());
  const topAlert = fleet.alerts[0];
  if (!forceDemo && !topAlert) return { fired: false, reason: "no_active_alert" };

  const todayIso = new Date().toISOString().slice(0, 10);
  if (!forceDemo) {
    const last = await chrome.storage.local.get("lastAlertDate");
    if (last.lastAlertDate === todayIso) return { fired: false, reason: "already_notified_today" };
    await chrome.storage.local.set({ lastAlertDate: todayIso });
  }

  const title = topAlert ? topAlert.title : `Gemini Quota Radar · ${fleet.accountCount} 个账号汇总`;
  const message = topAlert
    ? topAlert.detail
    : `全号视频净产能 ${fleet.video.fullAiEpisodes} 期（5分钟），Colab 合计 ${fleet.compute.l4Hours} h L4，云赠金合计 ${E.formatCny(fleet.credits.totalCreditsCny)}。`;

  const notifId = `gqr-alert-${Date.now()}`;
  await chrome.notifications.create(notifId, { type: "basic", iconUrl: "icons/icon128.png", title, message, priority: 2 });
  return { fired: true, notifId, title, message };
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "auto_patrol_quotas") runSilentPatrol();
  else if (alarm.name === "daily_expiration_guard") fireExpirationNotification(false);
});

chrome.notifications.onClicked.addListener(() => {
  chrome.tabs.create({ url: "https://labs.google/fx/tools/flow" });
});
