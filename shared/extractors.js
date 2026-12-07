(function (root) {
  "use strict";

  const SCHEMA_VERSION = 2;

  // Baseline FX rates to CNY (Dec 2026 reference; user-editable in settings)
  const DEFAULT_FX_TO_CNY = {
    CNY: 1.0,
    USD: 6.67,
    JPY: 0.0415
  };

  function getDefaultExpiry(daysAhead) {
    const d = new Date(Date.now() + daysAhead * 86400000);
    return d.toISOString().slice(0, 10);
  }

  const DEFAULT_QUOTAS = {
    schemaVersion: SCHEMA_VERSION,
    flowMonthly: {
      remaining: 1000,
      total: 1000,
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
      remaining: 200,
      total: 200,
      unit: "CU",
      source: "unverified",
      rawText: "",
      diag: "",
      updatedAt: null,
      url: "https://colab.research.google.com/"
    },
    apiCredit: {
      remaining: 10.0,
      total: 10.0,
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
    driveStorage: {
      usedGb: 0,
      totalGb: 5120,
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
    },
    settings: {
      wasteRatePercent: 50,
      episodeMinutes: 5,
      veoMixRatioPercent: 30,
      autoPatrolHours: 6,
      dailyCreditHabit: true,
      theme: "light",
      fxToCny: Object.assign({}, DEFAULT_FX_TO_CNY)
    }
  };

  function normalizeQuotas(stored) {
    const base = structuredClone(DEFAULT_QUOTAS);
    if (!stored || typeof stored !== "object") return base;

    for (const key of ["flowMonthly", "colabCu", "apiCredit", "gcpTrialCredit", "driveStorage", "notebookLm"]) {
      if (stored[key] && typeof stored[key] === "object") {
        base[key] = Object.assign(base[key], stored[key]);
      }
    }
    if (stored.flowDailyClaimedToday && typeof stored.flowDailyClaimedToday === "object") {
      base.flowDailyClaimedToday = Object.assign(base.flowDailyClaimedToday, stored.flowDailyClaimedToday);
    }
    if (stored.settings && typeof stored.settings === "object") {
      base.settings = Object.assign(base.settings, stored.settings);
      base.settings.fxToCny = Object.assign({}, DEFAULT_FX_TO_CNY, stored.settings.fxToCny || {});
    }

    // Ensure valid currency codes on credit buckets
    for (const ck of ["apiCredit", "gcpTrialCredit"]) {
      if (!["CNY", "USD", "JPY"].includes(base[ck].currency)) {
        base[ck].currency = "USD";
      }
      if (!Number.isFinite(Number(base[ck].total)) || Number(base[ck].total) <= 0) {
        base[ck].total = Math.max(Number(base[ck].remaining) || 1, 1);
      }
    }
    base.schemaVersion = SCHEMA_VERSION;
    return base;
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
    const code = String(currency || "USD").toUpperCase();
    const rate = rates[code] || 1.0;
    return num * rate;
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
      /(\d[\d,]*)\s*\/\s*1[,_]?000\s*(?:credits?|积分|点)/i,
      /\b(\d{1,5}(?:,\d{3})?)\s+(?:AI\s+)?credits?\b/i,
      /(\d{1,5}(?:,\d{3})?)\s*(?:点|个)?\s*(?:AI\s*)?积分/i
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        const n = parseNumber(m[1]);
        if (n !== null && n >= 0 && n <= 100000) {
          return { remaining: n, rawText: m[0].trim() };
        }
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
        if (n !== null && n >= 0 && n <= 10000) {
          return { remaining: n, rawText: m[0].trim() };
        }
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
    if (cn) {
      return `${cn[1]}-${String(cn[2]).padStart(2, "0")}-${String(cn[3]).padStart(2, "0")}`;
    }
    const iso = str.match(/(20\d{2})-(\d{2})-(\d{2})/);
    if (iso) return iso[0];
    return null;
  }

  function detectCurrencyFromSymbol(sym, numericValue, contextText) {
    if (/US\$|\$/i.test(sym) && !/[¥￥]/.test(sym)) return "USD";
    if (/CN¥|RMB|人民币/i.test(contextText || "")) return "CNY";
    // On Google Cloud Japanese Yen billing, $10 ≈ ¥1,500+ and $300 ≈ ¥45,000+
    if (/[¥￥]/.test(sym)) {
      if (/JPY|日元/i.test(contextText || "")) return "JPY";
      if (numericValue >= 1000 && numericValue <= 2500) return "JPY"; // $10 monthly grant
      if (numericValue >= 25000 && numericValue <= 65000) return "JPY"; // $300 starter grant
      return "CNY";
    }
    return "USD";
  }

  /**
   * Parse both GCP Free Credit (90-day trial) and Developer Program Monthly credit
   * from GCP Billing Console page text OR user-pasted billing table text.
   */
  function extractCloudCreditsBundle(text) {
    if (!text) return {};
    const out = {};

    // 1. GCP Free Credit / Free Trial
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
          out.gcpTrialCredit = {
            remaining: rem,
            total: tot && tot >= rem ? tot : rem,
            currency,
            rawText: `GCP Free Credit ${amounts[0][1]}${amounts[0][2]}`
          };
          if (expiresAt) out.gcpTrialCredit.expiresAt = expiresAt;
        }
      }
    }

    // 2. Google Developer Program Monthly Credit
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
          out.apiCredit = {
            remaining: rem,
            total: tot && tot >= rem ? tot : rem,
            currency,
            rawText: `Developer Monthly ${amounts[0][1]}${amounts[0][2]}`
          };
          if (expiresAt) out.apiCredit.expiresAt = expiresAt;
        }
      }
    }

    // 3. Fallback single-line AI Studio credit patterns
    if (!out.apiCredit) {
      const patterns = [
        /(US\$|\$)\s*(\d+(?:\.\d{1,2})?)\s*(?:USD\s*)?(?:in\s+)?(?:credits?\s*(?:remaining|available|left)|remaining\s+credit)/i,
        /(?:remaining|available)\s+(?:developer\s+|cloud\s+|API\s+)?credits?\s*[:：]?\s*(US\$|\$|[¥￥])\s*([\d,]+(?:\.\d{1,2})?)/i,
        /(?:剩余|可用)(?:赠金|抵用金|额度)\s*[:：]?\s*(US\$|\$|[¥￥])\s*([\d,]+(?:\.\d{1,2})?)/i
      ];
      for (const re of patterns) {
        const m = text.match(re);
        if (m) {
          const n = parseNumber(m[2]);
          if (n !== null && n >= 0 && n <= 100000) {
            const currency = detectCurrencyFromSymbol(m[1], n, m[0]);
            out.apiCredit = { remaining: n, currency, rawText: m[0].trim() };
            break;
          }
        }
      }
    }
    return out;
  }

  function extractApiCredits(text) {
    const bundle = extractCloudCreditsBundle(text);
    return bundle.apiCredit || null;
  }

  function extractNotebookLm(text, cardCountFallback) {
    let notebooksCount = null;
    let budgetPercentUsed = null;
    const rawParts = [];

    if (text) {
      const mCount = text.match(/(\d{1,3})\s*(?:of|\/)\s*500\s*notebooks?/i) ||
                     text.match(/(\d{1,3})\s*个笔记本/);
      if (mCount) {
        notebooksCount = parseNumber(mCount[1]);
        rawParts.push(mCount[0].trim());
      }
      const mPct = text.match(/usage\s*[:：]?\s*(\d{1,3})%/i) ||
                   text.match(/已用\s*(\d{1,3})%/);
      if (mPct) {
        budgetPercentUsed = parseNumber(mPct[1]);
        rawParts.push(mPct[0].trim());
      }
    }

    if (notebooksCount === null && Number.isInteger(cardCountFallback) && cardCountFallback > 0) {
      notebooksCount = cardCountFallback;
      rawParts.push(`DOM 统计 ${cardCountFallback} 个笔记本卡片`);
    }

    if (notebooksCount !== null || budgetPercentUsed !== null) {
      return { notebooksCount, budgetPercentUsed, rawText: rawParts.join(" · ") };
    }
    return null;
  }

  /**
   * Smart universal parser for pasted text from ANY supported Google page
   */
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

  function computeCapacityMetrics(rawQuotas, nowDate) {
    const quotas = normalizeQuotas(rawQuotas);
    const now = nowDate ? new Date(nowDate) : new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const dayOfMonth = now.getDate();
    const daysRemaining = Math.max(0, daysInMonth - dayOfMonth);
    const monthElapsedPct = Math.round(((dayOfMonth - 1 + now.getHours() / 24) / daysInMonth) * 1000) / 10;

    const settings = quotas.settings;
    const fx = settings.fxToCny;
    const yieldRate = Math.max(0.05, Math.min(1.0, (100 - settings.wasteRatePercent) / 100));
    const episodeSeconds = Math.max(60, settings.episodeMinutes * 60);
    const mixRatio = Math.max(0.1, Math.min(1.0, settings.veoMixRatioPercent / 100));

    // 1. Video Capacity
    const monthlyRem = Math.max(0, Number(quotas.flowMonthly.remaining ?? 1000));
    const monthlyTotal = Math.max(1, Number(quotas.flowMonthly.total ?? 1000));
    const todayIso = now.toISOString().slice(0, 10);
    const todayRem = quotas.flowDailyClaimedToday?.claimedDate === todayIso
      ? Math.max(0, Number(quotas.flowDailyClaimedToday?.remainingToday ?? 0))
      : 50;
    const futureDailyCredits = settings.dailyCreditHabit ? (daysRemaining * 50 + todayRem) : 0;

    const monthlyClips8s = Math.floor(monthlyRem / 10);
    const totalClips8s = Math.floor((monthlyRem + futureDailyCredits) / 10);
    const rawMonthlySeconds = monthlyClips8s * 8;
    const rawTotalSeconds = totalClips8s * 8;
    const netMonthlySeconds = Math.round(rawMonthlySeconds * yieldRate);
    const netTotalSeconds = Math.round(rawTotalSeconds * yieldRate);

    const fullAiEpisodes = Math.round((netTotalSeconds / episodeSeconds) * 10) / 10;
    const hybridEpisodes = Math.round((netTotalSeconds / (episodeSeconds * mixRatio)) * 10) / 10;
    const flowMonthlyUsedPct = Math.round(((monthlyTotal - Math.min(monthlyTotal, monthlyRem)) / monthlyTotal) * 1000) / 10;

    // 2. SFT Compute Capacity
    const cuRem = Math.max(0, Number(quotas.colabCu.remaining ?? 200));
    const cuTotal = Math.max(1, Number(quotas.colabCu.total ?? 200));
    const l4Hours = Math.round((cuRem / 3.8) * 10) / 10;
    const a100Hours = Math.round((cuRem / 13.0) * 10) / 10;
    const t4Hours = Math.round((cuRem / 1.8) * 10) / 10;
    const sftRuns7bLora = Math.round((l4Hours / 6.0) * 10) / 10;
    const colabUsedPct = Math.round(((cuTotal - Math.min(cuTotal, cuRem)) / cuTotal) * 1000) / 10;

    // 3. Cloud Grants -> Converted to CNY
    const gcpExpStr = quotas.gcpTrialCredit.expiresAt || getDefaultExpiry(90);
    const gcpExp = new Date(gcpExpStr + "T23:59:59");
    const gcpDaysLeft = Math.max(0, Math.ceil((gcpExp.getTime() - now.getTime()) / 86400000));
    const gcpOrigRem = Math.max(0, Number(quotas.gcpTrialCredit.remaining ?? 0));
    const gcpOrigTot = Math.max(gcpOrigRem || 1, Number(quotas.gcpTrialCredit.total ?? 300));
    const gcpCur = quotas.gcpTrialCredit.currency || "USD";
    const gcpRemCny = Math.round(toCny(gcpOrigRem, gcpCur, fx) * 10) / 10;
    const gcpUsedPct = Math.round(((gcpOrigTot - Math.min(gcpOrigTot, gcpOrigRem)) / gcpOrigTot) * 1000) / 10;

    const apiOrigRem = Math.max(0, Number(quotas.apiCredit.remaining ?? 0));
    const apiOrigTot = Math.max(apiOrigRem || 1, Number(quotas.apiCredit.total ?? 10));
    const apiCur = quotas.apiCredit.currency || "USD";
    const apiRemCny = Math.round(toCny(apiOrigRem, apiCur, fx) * 10) / 10;
    const apiUsedPct = Math.round(((apiOrigTot - Math.min(apiOrigTot, apiOrigRem)) / apiOrigTot) * 1000) / 10;

    const totalCreditsCny = Math.round((gcpRemCny + apiRemCny) * 10) / 10;

    // 4. Alerts
    const alerts = [];
    if (daysRemaining <= 5 && monthlyRem >= 100) {
      alerts.push({
        level: "critical",
        title: `月底清零提醒 · 剩余 ${daysRemaining} 天`,
        detail: `Flow 月度池尚余 ${monthlyRem} 点（约 ${monthlyClips8s} 镜 / 净成片 ${(netMonthlySeconds / 60).toFixed(1)} 分钟），月底自动归零。`
      });
    }
    if (gcpDaysLeft <= 14 && gcpRemCny >= 100) {
      alerts.push({
        level: "critical",
        title: `GCP 试用赠金即将到期 · 剩 ${gcpDaysLeft} 天`,
        detail: `尚余约 ${formatCny(gcpRemCny)} CNY（${formatOriginalCurrency(gcpOrigRem, gcpCur)}）。`
      });
    }
    if (monthElapsedPct >= 20 && colabUsedPct + 12 < monthElapsedPct) {
      alerts.push({
        level: "warn",
        title: "算力消耗慢于月度进度",
        detail: `本月已过 ${monthElapsedPct}%，Colab 已用 ${colabUsedPct}%（余 ${l4Hours} h L4）。`
      });
    }
    if (monthElapsedPct >= 20 && flowMonthlyUsedPct + 12 < monthElapsedPct) {
      alerts.push({
        level: "warn",
        title: "视频积分消耗慢于月度进度",
        detail: `本月已过 ${monthElapsedPct}%，Flow 已用 ${flowMonthlyUsedPct}%（今日免费余 ${todayRem} 点）。`
      });
    }

    return {
      calendar: {
        monthLabel: `${month + 1}月`,
        daysInMonth,
        dayOfMonth,
        daysRemaining,
        monthElapsedPct
      },
      video: {
        monthlyRem,
        monthlyTotal,
        todayRem,
        futureDailyCredits,
        monthlyClips8s,
        totalClips8s,
        rawMonthlySeconds,
        rawTotalSeconds,
        netMonthlySeconds,
        netTotalSeconds,
        fullAiEpisodes,
        hybridEpisodes,
        flowMonthlyUsedPct
      },
      compute: {
        cuRem,
        cuTotal,
        t4Hours,
        l4Hours,
        a100Hours,
        sftRuns7bLora,
        colabUsedPct
      },
      credits: {
        gcpDaysLeft,
        gcpExpiresAt: gcpExpStr,
        gcpOrigRem,
        gcpCur,
        gcpRemCny,
        gcpOrigLabel: formatOriginalCurrency(gcpOrigRem, gcpCur),
        gcpUsedPct,
        apiOrigRem,
        apiCur,
        apiRemCny,
        apiOrigLabel: formatOriginalCurrency(apiOrigRem, apiCur),
        apiUsedPct,
        totalCreditsCny
      },
      alerts
    };
  }

  const exported = {
    SCHEMA_VERSION,
    DEFAULT_FX_TO_CNY,
    DEFAULT_QUOTAS,
    normalizeQuotas,
    toCny,
    formatCny,
    formatOriginalCurrency,
    extractFlowCredits,
    extractColabComputeUnits,
    extractDriveStorage,
    extractCloudCreditsBundle,
    extractApiCredits,
    extractNotebookLm,
    parsePastedText,
    computeCapacityMetrics
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.AIProExtractors = exported;
})(typeof globalThis !== "undefined" ? globalThis : window);
