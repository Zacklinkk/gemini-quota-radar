(function (root) {
  "use strict";

  const SCHEMA_VERSION = 3;
  const DEFAULT_FX_TO_CNY = { CNY: 1.0, USD: 6.67, JPY: 0.0415 };

  const PLAN_PRESETS = {
    pro: {
      label: "AI Pro",
      flowMonthlyTotal: 1000,
      veoCostPerClip: 10,
      colabCuTotal: 200,
      driveTotalGb: 5120,
      apiMonthlyUsd: 10,
      hasThirdPartyHarness: false,
      hasClaudePool: true
    },
    ultra_5x: {
      label: "AI Ultra 5x",
      flowMonthlyTotal: 10000,
      veoCostPerClip: 5,
      colabCuTotal: 2000,
      driveTotalGb: 20480,
      apiMonthlyUsd: 40,
      hasThirdPartyHarness: true,
      hasClaudePool: true
    },
    ultra_20x: {
      label: "AI Ultra 20x",
      flowMonthlyTotal: 25000,
      veoCostPerClip: 5,
      colabCuTotal: 2000,
      driveTotalGb: 30720,
      apiMonthlyUsd: 100,
      hasThirdPartyHarness: true,
      hasClaudePool: true
    }
  };

  function getDefaultExpiry(daysAhead) {
    return new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
  }

  function createAccount(opts) {
    const o = opts || {};
    const tier = PLAN_PRESETS[o.tier] ? o.tier : "pro";
    const p = PLAN_PRESETS[tier];
    return {
      id: o.id || `acc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: o.name || "主账号",
      tier,
      priority: o.priority || "P2", // P0 = burn first, P1 = secondary, P2 = primary long-term
      antigravityBanned: Boolean(o.antigravityBanned),
      flowMonthly: {
        remaining: p.flowMonthlyTotal,
        total: p.flowMonthlyTotal,
        unit: "credits",
        source: "unverified",
        rawText: "",
        diag: "",
        updatedAt: null,
        url: "https://labs.google/fx/tools/flow"
      },
      flowDailyClaimedToday: {
        claimedDate: null,
        remainingToday: 50,
        totalToday: 50
      },
      colabCu: {
        remaining: p.colabCuTotal,
        total: p.colabCuTotal,
        unit: "CU",
        source: "unverified",
        rawText: "",
        diag: "",
        updatedAt: null,
        url: "https://colab.research.google.com/"
      },
      apiCredit: {
        remaining: p.apiMonthlyUsd,
        total: p.apiMonthlyUsd,
        currency: "USD",
        expiresAt: getDefaultExpiry(365),
        source: "unverified",
        rawText: "",
        diag: "",
        updatedAt: null,
        url: "https://aistudio.google.com/usage"
      },
      gcpTrialCredit: {
        remaining: 300.0,
        total: 300.0,
        currency: "USD",
        expiresAt: getDefaultExpiry(90),
        source: "unverified",
        rawText: "",
        diag: "",
        updatedAt: null,
        url: "https://console.cloud.google.com/billing"
      },
      thirdPartyHarness: {
        remainingPct: p.hasThirdPartyHarness ? 100 : 0,
        supported: p.hasThirdPartyHarness,
        pilotEndsAt: "2027-01-09",
        source: "unverified",
        rawText: p.hasThirdPartyHarness ? "OpenCode / Pi / Amp / OpenClaw 独立月度池" : "仅 Ultra 可用",
        diag: "",
        updatedAt: null,
        url: "https://one.google.com/"
      },
      driveStorage: {
        usedGb: 0,
        totalGb: p.driveTotalGb,
        unit: "GB",
        source: "unverified",
        rawText: "",
        diag: "",
        updatedAt: null,
        url: "https://one.google.com/storage"
      },
      notebookLm: {
        notebooksCount: null,
        maxNotebooks: 500,
        budgetPercentUsed: null,
        source: "unverified",
        rawText: "",
        diag: "",
        updatedAt: null,
        url: "https://notebooklm.google.com/"
      }
    };
  }

  const DEFAULT_SETTINGS = {
    wasteRatePercent: 50,
    episodeMinutes: 5,
    veoMixRatioPercent: 30,
    autoPatrolHours: 6,
    dailyCreditHabit: true,
    theme: "light",
    fxToCny: Object.assign({}, DEFAULT_FX_TO_CNY),
    bridgeUrl: "http://127.0.0.1:18960",
    bridgeEnabled: false
  };

  function createDefaultStore() {
    const primary = createAccount({ id: "acc_primary", name: "主账号", tier: "ultra_5x", priority: "P2" });
    return {
      schemaVersion: SCHEMA_VERSION,
      activeAccountId: primary.id,
      viewMode: primary.id, // "fleet" or account.id
      accounts: [primary],
      settings: structuredClone(DEFAULT_SETTINGS)
    };
  }

  function normalizeAccount(raw) {
    const tier = PLAN_PRESETS[raw?.tier] ? raw.tier : "pro";
    const base = createAccount({
      id: raw?.id,
      name: raw?.name || "主账号",
      tier,
      priority: ["P0", "P1", "P2"].includes(raw?.priority) ? raw.priority : "P2",
      antigravityBanned: Boolean(raw?.antigravityBanned)
    });
    for (const k of ["flowMonthly", "colabCu", "apiCredit", "gcpTrialCredit", "thirdPartyHarness", "driveStorage", "notebookLm"]) {
      if (raw && raw[k] && typeof raw[k] === "object") {
        base[k] = Object.assign(base[k], raw[k]);
      }
    }
    if (raw && raw.flowDailyClaimedToday) {
      base.flowDailyClaimedToday = Object.assign(base.flowDailyClaimedToday, raw.flowDailyClaimedToday);
    }
    for (const ck of ["apiCredit", "gcpTrialCredit"]) {
      if (!["CNY", "USD", "JPY"].includes(base[ck].currency)) base[ck].currency = "USD";
      if (!Number.isFinite(Number(base[ck].total)) || Number(base[ck].total) <= 0) {
        base[ck].total = Math.max(Number(base[ck].remaining) || 1, 1);
      }
    }
    return base;
  }

  /**
   * Migrates v1/v2 single-account `quotas` OR normalizes v3 `fleetStore`.
   */
  function normalizeStore(rawStore, legacyQuotas) {
    if (rawStore && Array.isArray(rawStore.accounts) && rawStore.accounts.length > 0) {
      const accounts = rawStore.accounts.map(normalizeAccount);
      const settings = Object.assign(structuredClone(DEFAULT_SETTINGS), rawStore.settings || {});
      settings.fxToCny = Object.assign({}, DEFAULT_FX_TO_CNY, settings.fxToCny || {});
      const validIds = new Set(accounts.map((a) => a.id));
      const activeAccountId = validIds.has(rawStore.activeAccountId) ? rawStore.activeAccountId : accounts[0].id;
      const viewMode = rawStore.viewMode === "fleet" || validIds.has(rawStore.viewMode) ? rawStore.viewMode : activeAccountId;
      return { schemaVersion: SCHEMA_VERSION, activeAccountId, viewMode, accounts, settings };
    }

    // Migrate legacy v2 single-account `quotas` seamlessly
    const fresh = createDefaultStore();
    if (legacyQuotas && typeof legacyQuotas === "object") {
      const migrated = normalizeAccount(Object.assign({ id: "acc_primary", name: "主账号", tier: "pro", priority: "P2" }, legacyQuotas));
      fresh.accounts = [migrated];
      fresh.activeAccountId = migrated.id;
      fresh.viewMode = migrated.id;
      if (legacyQuotas.settings) {
        fresh.settings = Object.assign(fresh.settings, legacyQuotas.settings);
        fresh.settings.fxToCny = Object.assign({}, DEFAULT_FX_TO_CNY, legacyQuotas.settings.fxToCny || {});
      }
    }
    return fresh;
  }

  function applyTierPreset(account, newTier) {
    const p = PLAN_PRESETS[newTier];
    if (!p) return account;
    account.tier = newTier;
    account.flowMonthly.total = p.flowMonthlyTotal;
    if (account.flowMonthly.source === "unverified") account.flowMonthly.remaining = p.flowMonthlyTotal;
    account.colabCu.total = p.colabCuTotal;
    if (account.colabCu.source === "unverified") account.colabCu.remaining = p.colabCuTotal;
    account.driveStorage.totalGb = p.driveTotalGb;
    if (account.apiCredit.source === "unverified" && account.apiCredit.currency === "USD") {
      account.apiCredit.total = p.apiMonthlyUsd;
      account.apiCredit.remaining = p.apiMonthlyUsd;
    }
    account.thirdPartyHarness.supported = p.hasThirdPartyHarness;
    if (account.thirdPartyHarness.source === "unverified") {
      account.thirdPartyHarness.remainingPct = p.hasThirdPartyHarness ? 100 : 0;
    }
    return account;
  }

  function parseNumber(str) {
    if (str === null || str === undefined) return null;
    const cleaned = String(str).replace(/,/g, "").trim();
    if (!cleaned) return null;
    const val = Number.parseFloat(cleaned);
    return Number.isFinite(val) ? val : null;
  }

  function toGb(val, unitStr) {
    const u = String(unitStr || "GB").toUpperCase();
    if (u.startsWith("TB")) return val * 1024;
    if (u.startsWith("MB")) return val / 1024;
    return val;
  }

  function toCny(amount, currency, fxTable) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return 0;
    const rates = Object.assign({}, DEFAULT_FX_TO_CNY, fxTable || {});
    return num * (rates[String(currency || "USD").toUpperCase()] || 1.0);
  }

  function formatOriginalCurrency(amount, currency) {
    const n = Number(amount) || 0;
    const code = String(currency || "USD").toUpperCase();
    if (code === "JPY") return `JP¥${Math.round(n).toLocaleString()}`;
    if (code === "USD") return `$${n.toFixed(n >= 100 ? 0 : 2)} USD`;
    return `¥${n.toFixed(n >= 100 ? 0 : 1)} CNY`;
  }

  function formatCny(cnyAmount) {
    const n = Number(cnyAmount) || 0;
    if (n >= 100) return `¥${Math.round(n).toLocaleString()}`;
    return `¥${n.toFixed(1)}`;
  }

  function extractFlowCredits(text) {
    if (!text) return null;
    const patterns = [
      /(\d[\d,]*)\s*(?:AI\s*)?credits?\s*(?:remaining|left|available)/i,
      /(?:remaining|available|balance)\s*[:：]?\s*(\d[\d,]*)\s*(?:AI\s*)?credits?/i,
      /(?:剩余|可用)\s*(\d[\d,]*)\s*(?:点|个)?\s*(?:AI\s*)?(?:积分|点数|credits?)/i,
      /(\d[\d,]*)\s*\/\s*(?:1[,_]?000|10[,_]?000|25[,_]?000)\s*(?:credits?|积分|点)/i,
      /\b(\d{1,5}(?:,\d{3})?)\s+(?:AI\s+)?credits?\b/i,
      /(\d{1,5}(?:,\d{3})?)\s*(?:点|个)?\s*(?:AI\s*)?积分/i
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        const n = parseNumber(m[1]);
        if (n !== null && n >= 0 && n <= 100000) return { remaining: n, rawText: m[0].trim() };
      }
    }
    return null;
  }

  function extractColabComputeUnits(text) {
    if (!text) return null;
    const patterns = [
      /(?:available|remaining)?\s*(\d+(?:\.\d+)?)\s*compute\s*units?\s*(?:available|remaining|left)?/i,
      /compute\s*units?\s*(?:available|balance|remaining)?\s*[:：]?\s*(\d+(?:\.\d+)?)/i,
      /(?:可用|剩余)的?(?:计算单元|算力单元)\s*[:：]?\s*(\d+(?:\.\d+)?)/i,
      /(\d+(?:\.\d+)?)\s*个?(?:可用|剩余)?(?:计算单元|算力单元)/i,
      /计算单元\s*[:：]?\s*(\d+(?:\.\d+)?)/i
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        const n = parseNumber(m[1]);
        if (n !== null && n >= 0 && n <= 20000) return { remaining: n, rawText: m[0].trim() };
      }
    }
    return null;
  }

  function extractDriveStorage(text) {
    if (!text) return null;
    const patterns = [
      /(\d+(?:\.\d+)?)\s*(TB|GB|MB)\s*(?:of|\/)\s*(\d+(?:\.\d+)?)\s*(TB|GB)\s*(?:used)?/i,
      /已使用\s*(\d+(?:\.\d+)?)\s*(TB|GB|MB)[，,（(\s]*共\s*(\d+(?:\.\d+)?)\s*(TB|GB)/i,
      /已用\s*(\d+(?:\.\d+)?)\s*(TB|GB|MB)\s*[/／共]\s*(\d+(?:\.\d+)?)\s*(TB|GB)/i
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        const used = parseNumber(m[1]);
        const total = parseNumber(m[3]);
        if (used !== null && total !== null && total > 0) {
          return {
            usedGb: Math.round(toGb(used, m[2]) * 10) / 10,
            totalGb: Math.round(toGb(total, m[4]) * 10) / 10,
            rawText: m[0].trim()
          };
        }
      }
    }
    return null;
  }

  function parseChineseOrIsoDate(str) {
    if (!str) return null;
    const cn = str.match(/(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
    if (cn) return `${cn[1]}-${String(cn[2]).padStart(2, "0")}-${String(cn[3]).padStart(2, "0")}`;
    const iso = str.match(/(20\d{2})-(\d{2})-(\d{2})/);
    return iso ? iso[0] : null;
  }

  function detectCurrencyFromSymbol(sym, numericValue, contextText) {
    if (/US\$|\$/i.test(sym) && !/[¥￥]/.test(sym)) return "USD";
    if (/CN¥|RMB|人民币/i.test(contextText || "")) return "CNY";
    if (/[¥￥]/.test(sym)) {
      if (/JPY|日元/i.test(contextText || "")) return "JPY";
      if ((numericValue >= 1000 && numericValue <= 20000) || (numericValue >= 25000 && numericValue <= 65000)) return "JPY";
      return "CNY";
    }
    return "USD";
  }

  function extractCloudCreditsBundle(text) {
    if (!text) return {};
    const out = {};
    const gcpBlock = text.match(/GCP\s*Free\s*(?:Trial\s*)?Credit[\s\S]{0,360}/i);
    if (gcpBlock) {
      const snippet = gcpBlock[0];
      const amounts = Array.from(snippet.matchAll(/(US\$|\$|[¥￥])\s*([\d,]+(?:\.\d{1,2})?)/g));
      if (amounts.length >= 1) {
        const rem = parseNumber(amounts[0][2]);
        const tot = amounts.length >= 2 ? parseNumber(amounts[1][2]) : rem;
        const currency = detectCurrencyFromSymbol(amounts[0][1], tot || rem, snippet);
        const dates = Array.from(snippet.matchAll(/20\d{2}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|20\d{2}-\d{2}-\d{2}/g));
        const expiresAt = dates.length >= 2 ? parseChineseOrIsoDate(dates[1][0]) : (dates[0] ? parseChineseOrIsoDate(dates[0][0]) : null);
        if (rem !== null) {
          out.gcpTrialCredit = { remaining: rem, total: tot && tot >= rem ? tot : rem, currency, rawText: `GCP Free Credit ${amounts[0][1]}${amounts[0][2]}` };
          if (expiresAt) out.gcpTrialCredit.expiresAt = expiresAt;
        }
      }
    }
    const devBlock = text.match(/(?:Google\s+Developer\s+Program[\s\S]{0,40}?)?CREDIT_TYPE_MONTHLY[\s\S]{0,360}/i);
    if (devBlock) {
      const snippet = devBlock[0];
      const amounts = Array.from(snippet.matchAll(/(US\$|\$|[¥￥])\s*([\d,]+(?:\.\d{1,2})?)/g));
      if (amounts.length >= 1) {
        const rem = parseNumber(amounts[0][2]);
        const tot = amounts.length >= 2 ? parseNumber(amounts[1][2]) : rem;
        const currency = detectCurrencyFromSymbol(amounts[0][1], tot || rem, snippet);
        const dates = Array.from(snippet.matchAll(/20\d{2}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|20\d{2}-\d{2}-\d{2}/g));
        const expiresAt = dates.length >= 2 ? parseChineseOrIsoDate(dates[1][0]) : (dates[0] ? parseChineseOrIsoDate(dates[0][0]) : null);
        if (rem !== null) {
          out.apiCredit = { remaining: rem, total: tot && tot >= rem ? tot : rem, currency, rawText: `Developer Monthly ${amounts[0][1]}${amounts[0][2]}` };
          if (expiresAt) out.apiCredit.expiresAt = expiresAt;
        }
      }
    }
    return out;
  }

  function extractNotebookLm(text, cardCountFallback) {
    let notebooksCount = null;
    let budgetPercentUsed = null;
    const rawParts = [];
    if (text) {
      const mCount = text.match(/(\d{1,3})\s*(?:of|\/)\s*500\s*notebooks?/i) || text.match(/(\d{1,3})\s*个笔记本/);
      if (mCount) { notebooksCount = parseNumber(mCount[1]); rawParts.push(mCount[0].trim()); }
      const mPct = text.match(/usage\s*[:：]?\s*(\d{1,3})%/i) || text.match(/已用\s*(\d{1,3})%/);
      if (mPct) { budgetPercentUsed = parseNumber(mPct[1]); rawParts.push(mPct[0].trim()); }
    }
    if (notebooksCount === null && Number.isInteger(cardCountFallback) && cardCountFallback > 0) {
      notebooksCount = cardCountFallback;
      rawParts.push(`DOM 统计 ${cardCountFallback} 个笔记本卡片`);
    }
    return (notebooksCount !== null || budgetPercentUsed !== null) ? { notebooksCount, budgetPercentUsed, rawText: rawParts.join(" · ") } : null;
  }

  function parsePastedText(text) {
    const updates = {};
    if (!text || !text.trim()) return updates;
    const credits = extractCloudCreditsBundle(text);
    if (credits.gcpTrialCredit) updates.gcpTrialCredit = credits.gcpTrialCredit;
    if (credits.apiCredit) updates.apiCredit = credits.apiCredit;
    const flow = extractFlowCredits(text);
    if (flow) updates.flowMonthly = flow;
    const colab = extractColabComputeUnits(text);
    if (colab) updates.colabCu = colab;
    const drive = extractDriveStorage(text);
    if (drive) updates.driveStorage = drive;
    const nlm = extractNotebookLm(text);
    if (nlm) updates.notebookLm = nlm;
    return updates;
  }

  function computeAccountMetrics(rawAccount, settings, nowDate) {
    const acc = normalizeAccount(rawAccount);
    const s = Object.assign(structuredClone(DEFAULT_SETTINGS), settings || {});
    const preset = PLAN_PRESETS[acc.tier] || PLAN_PRESETS.pro;
    const now = nowDate ? new Date(nowDate) : new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const dayOfMonth = now.getDate();
    const daysRemaining = Math.max(0, daysInMonth - dayOfMonth);
    const monthElapsedPct = Math.round(((dayOfMonth - 1 + now.getHours() / 24) / daysInMonth) * 1000) / 10;

    const yieldRate = Math.max(0.05, Math.min(1.0, (100 - s.wasteRatePercent) / 100));
    const episodeSeconds = Math.max(60, s.episodeMinutes * 60);
    const mixRatio = Math.max(0.1, Math.min(1.0, s.veoMixRatioPercent / 100));

    // Video (Ultra = 5 pts/clip, Pro = 10 pts/clip)
    const costPerClip = preset.veoCostPerClip;
    const monthlyRem = Math.max(0, Number(acc.flowMonthly.remaining ?? preset.flowMonthlyTotal));
    const monthlyTotal = Math.max(1, Number(acc.flowMonthly.total ?? preset.flowMonthlyTotal));
    const todayIso = now.toISOString().slice(0, 10);
    const todayRem = acc.flowDailyClaimedToday?.claimedDate === todayIso ? Math.max(0, Number(acc.flowDailyClaimedToday?.remainingToday ?? 0)) : 50;
    const futureDailyCredits = s.dailyCreditHabit ? (daysRemaining * 50 + todayRem) : 0;

    const monthlyClips8s = Math.floor(monthlyRem / costPerClip);
    const totalClips8s = Math.floor((monthlyRem + futureDailyCredits) / costPerClip);
    const rawMonthlySeconds = monthlyClips8s * 8;
    const rawTotalSeconds = totalClips8s * 8;
    const netMonthlySeconds = Math.round(rawMonthlySeconds * yieldRate);
    const netTotalSeconds = Math.round(rawTotalSeconds * yieldRate);
    const fullAiEpisodes = Math.round((netTotalSeconds / episodeSeconds) * 10) / 10;
    const hybridEpisodes = Math.round((netTotalSeconds / (episodeSeconds * mixRatio)) * 10) / 10;
    const flowMonthlyUsedPct = Math.round(((monthlyTotal - Math.min(monthlyTotal, monthlyRem)) / monthlyTotal) * 1000) / 10;

    // Colab Compute
    const cuRem = Math.max(0, Number(acc.colabCu.remaining ?? preset.colabCuTotal));
    const cuTotal = Math.max(1, Number(acc.colabCu.total ?? preset.colabCuTotal));
    const l4Hours = Math.round((cuRem / 3.8) * 10) / 10;
    const a100Hours = Math.round((cuRem / 13.0) * 10) / 10;
    const t4Hours = Math.round((cuRem / 1.8) * 10) / 10;
    const sftRuns7bLora = Math.round((l4Hours / 6.0) * 10) / 10;
    const colabUsedPct = Math.round(((cuTotal - Math.min(cuTotal, cuRem)) / cuTotal) * 1000) / 10;

    // Cloud Credits -> CNY
    const gcpExpStr = acc.gcpTrialCredit.expiresAt || getDefaultExpiry(90);
    const gcpExp = new Date(gcpExpStr + "T23:59:59");
    const gcpDaysLeft = Math.max(0, Math.ceil((gcpExp.getTime() - now.getTime()) / 86400000));
    const gcpOrigRem = Math.max(0, Number(acc.gcpTrialCredit.remaining ?? 0));
    const gcpOrigTot = Math.max(gcpOrigRem || 1, Number(acc.gcpTrialCredit.total ?? 300));
    const gcpCur = acc.gcpTrialCredit.currency || "USD";
    const gcpRemCny = Math.round(toCny(gcpOrigRem, gcpCur, s.fxToCny) * 10) / 10;
    const gcpUsedPct = Math.round(((gcpOrigTot - Math.min(gcpOrigTot, gcpOrigRem)) / gcpOrigTot) * 1000) / 10;

    const apiOrigRem = Math.max(0, Number(acc.apiCredit.remaining ?? 0));
    const apiOrigTot = Math.max(apiOrigRem || 1, Number(acc.apiCredit.total ?? preset.apiMonthlyUsd));
    const apiCur = acc.apiCredit.currency || "USD";
    const apiRemCny = Math.round(toCny(apiOrigRem, apiCur, s.fxToCny) * 10) / 10;
    const apiUsedPct = Math.round(((apiOrigTot - Math.min(apiOrigTot, apiOrigRem)) / apiOrigTot) * 1000) / 10;

    // Third-party Harness Pilot (until 2027-01-09)
    const pilotEnd = new Date((acc.thirdPartyHarness.pilotEndsAt || "2027-01-09") + "T23:59:59");
    const harnessDaysLeft = Math.max(0, Math.ceil((pilotEnd.getTime() - now.getTime()) / 86400000));
    const harnessRemPct = acc.thirdPartyHarness.supported ? Math.max(0, Math.min(100, Number(acc.thirdPartyHarness.remainingPct ?? 100))) : 0;

    // Alerts
    const alerts = [];
    if (acc.priority === "P0" && (monthlyRem > 500 || cuRem > 200)) {
      alerts.push({
        level: "critical",
        title: `P0 优先榨干 · ${acc.name}`,
        detail: `该号建议本月清空：Flow 尚余 ${monthlyRem.toLocaleString()} 点（${monthlyClips8s} 镜），Colab 余 ${cuRem} CU（${l4Hours} h L4），产物请直推主号 GCS/HF。`
      });
    } else if (daysRemaining <= 5 && monthlyRem >= 100) {
      alerts.push({
        level: "critical",
        title: `月底清零提醒 · 剩余 ${daysRemaining} 天`,
        detail: `${acc.name} Flow 尚余 ${monthlyRem.toLocaleString()} 点（净成片 ${(netMonthlySeconds / 60).toFixed(1)} 分钟），月底归零。`
      });
    }
    if (acc.thirdPartyHarness.supported && harnessRemPct >= 50 && harnessDaysLeft <= 30) {
      alerts.push({
        level: "warn",
        title: `第三方 Harness 独立池 · 试点剩 ${harnessDaysLeft} 天`,
        detail: `${acc.name} 在 OpenCode / OpenClaw / Pi / Amp 的独立月度额度余 ${harnessRemPct}%（2027-01-09 试点截止，不扣 Antigravity 额度）。`
      });
    }

    return {
      accountId: acc.id,
      accountName: acc.name,
      tier: acc.tier,
      tierLabel: preset.label,
      priority: acc.priority,
      antigravityBanned: acc.antigravityBanned,
      calendar: { monthLabel: `${month + 1}月`, daysInMonth, dayOfMonth, daysRemaining, monthElapsedPct },
      video: { costPerClip, monthlyRem, monthlyTotal, todayRem, futureDailyCredits, monthlyClips8s, totalClips8s, rawMonthlySeconds, rawTotalSeconds, netMonthlySeconds, netTotalSeconds, fullAiEpisodes, hybridEpisodes, flowMonthlyUsedPct },
      compute: { cuRem, cuTotal, t4Hours, l4Hours, a100Hours, sftRuns7bLora, colabUsedPct },
      credits: { gcpDaysLeft, gcpExpiresAt: gcpExpStr, gcpOrigRem, gcpCur, gcpRemCny, gcpOrigLabel: formatOriginalCurrency(gcpOrigRem, gcpCur), gcpUsedPct, apiOrigRem, apiCur, apiRemCny, apiOrigLabel: formatOriginalCurrency(apiOrigRem, apiCur), apiUsedPct, totalCreditsCny: Math.round((gcpRemCny + apiRemCny) * 10) / 10 },
      harness: { supported: acc.thirdPartyHarness.supported, remainingPct: harnessRemPct, daysLeft: harnessDaysLeft, pilotEndsAt: acc.thirdPartyHarness.pilotEndsAt || "2027-01-09" },
      alerts
    };
  }

  /**
   * Aggregates all accounts into one Fleet-level summary (sorted P0 -> P1 -> P2)
   */
  function computeFleetMetrics(store, nowDate) {
    const norm = normalizeStore(store);
    const perAccount = norm.accounts.map((a) => computeAccountMetrics(a, norm.settings, nowDate));
    const priorityRank = { P0: 0, P1: 1, P2: 2 };
    perAccount.sort((a, b) => (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9));

    const sum = (fn) => perAccount.reduce((acc, x) => acc + fn(x), 0);
    const totalFlowRem = sum((x) => x.video.monthlyRem);
    const totalFlowCap = Math.max(1, sum((x) => x.video.monthlyTotal));
    const totalCuRem = sum((x) => x.compute.cuRem);
    const totalCuCap = Math.max(1, sum((x) => x.compute.cuTotal));
    const totalNetSec = sum((x) => x.video.netTotalSeconds);
    const totalRawSec = sum((x) => x.video.rawTotalSeconds);
    const totalClips = sum((x) => x.video.totalClips8s);

    const epSec = Math.max(60, (norm.settings.episodeMinutes || 5) * 60);
    const mix = Math.max(0.1, (norm.settings.veoMixRatioPercent || 30) / 100);
    const cal = perAccount[0].calendar;
    const totalGcpCny = Math.round(sum((x) => x.credits.gcpRemCny) * 10) / 10;
    const totalApiCny = Math.round(sum((x) => x.credits.apiRemCny) * 10) / 10;

    return {
      accountCount: perAccount.length,
      calendar: cal,
      perAccount,
      video: {
        monthlyRem: totalFlowRem,
        monthlyTotal: totalFlowCap,
        totalClips8s: totalClips,
        rawTotalSeconds: totalRawSec,
        netTotalSeconds: totalNetSec,
        fullAiEpisodes: Math.round((totalNetSec / epSec) * 10) / 10,
        hybridEpisodes: Math.round((totalNetSec / (epSec * mix)) * 10) / 10,
        flowMonthlyUsedPct: Math.round(((totalFlowCap - Math.min(totalFlowCap, totalFlowRem)) / totalFlowCap) * 1000) / 10
      },
      compute: {
        cuRem: Math.round(totalCuRem * 10) / 10,
        cuTotal: totalCuCap,
        l4Hours: Math.round((totalCuRem / 3.8) * 10) / 10,
        a100Hours: Math.round((totalCuRem / 13.0) * 10) / 10,
        t4Hours: Math.round((totalCuRem / 1.8) * 10) / 10,
        sftRuns7bLora: Math.round(((totalCuRem / 3.8) / 6.0) * 10) / 10,
        colabUsedPct: Math.round(((totalCuCap - Math.min(totalCuCap, totalCuRem)) / totalCuCap) * 1000) / 10
      },
      credits: {
        gcpRemCny: totalGcpCny,
        apiRemCny: totalApiCny,
        totalCreditsCny: Math.round((totalGcpCny + totalApiCny) * 10) / 10
      },
      alerts: perAccount.flatMap((x) => x.alerts).filter((a) => a.level === "critical").slice(0, 1)
    };
  }

  const exported = {
    SCHEMA_VERSION,
    PLAN_PRESETS,
    DEFAULT_FX_TO_CNY,
    DEFAULT_SETTINGS,
    createAccount,
    createDefaultStore,
    normalizeAccount,
    normalizeStore,
    applyTierPreset,
    toCny,
    formatCny,
    formatOriginalCurrency,
    extractFlowCredits,
    extractColabComputeUnits,
    extractDriveStorage,
    extractCloudCreditsBundle,
    extractNotebookLm,
    parsePastedText,
    computeAccountMetrics,
    computeFleetMetrics
  };

  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  root.AIProExtractors = exported;
})(typeof globalThis !== "undefined" ? globalThis : window);
