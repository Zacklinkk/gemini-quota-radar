(function () {
  "use strict";

  const E = globalThis.AIProExtractors;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 26;

  const els = {
    html: document.documentElement,
    calendarSummary: document.getElementById("calendarSummary"),
    daysLeftBadge: document.getElementById("daysLeftBadge"),
    btnScanCurrent: document.getElementById("btnScanCurrent"),
    btnPatrol: document.getElementById("btnPatrol"),
    btnTestAlert: document.getElementById("btnTestAlert"),
    btnTheme: document.getElementById("btnTheme"),
    segThumb: document.getElementById("segThumb"),
    viewsTrack: document.getElementById("viewsTrack"),
    alertsContainer: document.getElementById("alertsContainer"),
    timePctText: document.getElementById("timePctText"),
    timeBar: document.getElementById("timeBar"),
    flowPctText: document.getElementById("flowPctText"),
    flowBar: document.getElementById("flowBar"),
    colabPctText: document.getElementById("colabPctText"),
    colabBar: document.getElementById("colabBar"),
    snapDeck: document.getElementById("snapDeck"),
    deckPills: document.getElementById("deckPills"),
    deckPillIndicator: document.getElementById("deckPillIndicator"),
    deckDots: document.getElementById("deckDots"),
    fullAiEps: document.getElementById("fullAiEps"),
    flowRing: document.getElementById("flowRing"),
    flowRemShort: document.getElementById("flowRemShort"),
    hybridEps: document.getElementById("hybridEps"),
    netVideoMin: document.getElementById("netVideoMin"),
    rawVideoSec: document.getElementById("rawVideoSec"),
    wasteSlider: document.getElementById("wasteSlider"),
    wasteValLabel: document.getElementById("wasteValLabel"),
    wasteTicks: document.getElementById("wasteTicks"),
    chkDailyHabit: document.getElementById("chkDailyHabit"),
    chkTodayDone: document.getElementById("chkTodayDone"),
    l4Hours: document.getElementById("l4Hours"),
    colabRing: document.getElementById("colabRing"),
    colabRemShort: document.getElementById("colabRemShort"),
    sftRuns: document.getElementById("sftRuns"),
    a100Hours: document.getElementById("a100Hours"),
    t4Hours: document.getElementById("t4Hours"),
    gcpDaysChip: document.getElementById("gcpDaysChip"),
    gcpRemCny: document.getElementById("gcpRemCny"),
    gcpOrigSub: document.getElementById("gcpOrigSub"),
    gcpBar: document.getElementById("gcpBar"),
    gcpHint: document.getElementById("gcpHint"),
    apiRemCny: document.getElementById("apiRemCny"),
    apiOrigSub: document.getElementById("apiOrigSub"),
    apiBar: document.getElementById("apiBar"),
    miniGrid: document.getElementById("miniGrid"),
    patrolMeta: document.getElementById("patrolMeta"),
    ledgerList: document.getElementById("ledgerList"),
    pasteInput: document.getElementById("pasteInput"),
    btnParsePaste: document.getElementById("btnParsePaste"),
    fxLabel: document.getElementById("fxLabel"),
    snackbar: document.getElementById("snackbar")
  };

  let activeSlide = 0;
  let openLedgerKey = null;
  let toastTimer = null;

  function showToast(text, durationMs) {
    els.snackbar.textContent = text;
    els.snackbar.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.snackbar.classList.remove("show");
    }, durationMs || 2800);
  }

  function animateNumber(el, targetVal, decimals) {
    const startVal = Number.parseFloat(el.dataset.numVal);
    el.dataset.numVal = String(targetVal);
    if (!Number.isFinite(startVal) || Math.abs(startVal - targetVal) < 0.01) {
      el.textContent = targetVal.toFixed(decimals);
      return;
    }
    const start = performance.now();
    const duration = 240;
    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = (startVal + (targetVal - startVal) * eased).toFixed(decimals);
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function setRingRatio(circleEl, ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    circleEl.style.strokeDasharray = String(RING_CIRCUMFERENCE);
    circleEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - clamped));
  }

  function formatTime(iso) {
    if (!iso) return "尚未同步";
    const d = new Date(iso);
    return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function sourceMeta(src) {
    if (src === "auto-dom") return { cls: "auto", label: "DOM 实测" };
    if (src === "manual") return { cls: "manual", label: "已校准" };
    return { cls: "unverified", label: "默认" };
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isEditingLedger() {
    const ae = document.activeElement;
    return Boolean(ae && els.ledgerList.contains(ae) && (ae.tagName === "INPUT" || ae.tagName === "SELECT"));
  }

  function switchTab(tab) {
    const isLedger = tab === "ledger";
    els.segThumb.style.transform = isLedger ? "translateX(100%)" : "translateX(0%)";
    els.viewsTrack.style.transform = isLedger ? "translateX(-50%)" : "translateX(0%)";
    document.querySelectorAll(".seg-btn").forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
  }

  function positionDeckIndicator(index) {
    const pills = Array.from(els.deckPills.querySelectorAll(".deck-pill"));
    const target = pills[index];
    if (!target) return;
    pills.forEach((p, i) => p.classList.toggle("active", i === index));
    els.deckPillIndicator.style.width = `${target.offsetWidth}px`;
    els.deckPillIndicator.style.transform = `translateX(${target.offsetLeft - 2}px)`;

    Array.from(els.deckDots.querySelectorAll(".dot")).forEach((d, i) => {
      d.classList.toggle("active", i === index);
    });
  }

  function snapToSlide(index) {
    activeSlide = Math.max(0, Math.min(2, index));
    const cardWidth = els.snapDeck.clientWidth + 10;
    els.snapDeck.scrollTo({ left: activeSlide * cardWidth, behavior: "smooth" });
    positionDeckIndicator(activeSlide);
  }

  let scrollDebounce = null;
  els.snapDeck.addEventListener("scroll", () => {
    if (scrollDebounce) clearTimeout(scrollDebounce);
    scrollDebounce = setTimeout(() => {
      const cardWidth = els.snapDeck.clientWidth + 10;
      if (cardWidth <= 0) return;
      const idx = Math.round(els.snapDeck.scrollLeft / cardWidth);
      if (idx !== activeSlide) {
        activeSlide = Math.max(0, Math.min(2, idx));
        positionDeckIndicator(activeSlide);
      }
    }, 60);
  }, { passive: true });

  async function loadQuotas() {
    const res = await chrome.storage.local.get(["quotas", "patrolStatus"]);
    const quotas = E.normalizeQuotas(res.quotas);
    return { quotas, patrolStatus: res.patrolStatus || null };
  }

  async function saveQuotas(quotas, opts) {
    await chrome.storage.local.set({ quotas: E.normalizeQuotas(quotas) });
    await render(opts);
  }

  function buildRows(quotas, m) {
    return [
      {
        key: "flowMonthly",
        title: "Flow 视频积分",
        shortVal: `${quotas.flowMonthly.remaining} / ${quotas.flowMonthly.total}`,
        sub: "月底清零 · 10点/8s",
        field: "remaining",
        val: quotas.flowMonthly.remaining,
        hasCurrency: false,
        meta: quotas.flowMonthly,
        slide: 0
      },
      {
        key: "colabCu",
        title: "Colab 计算单元",
        shortVal: `${quotas.colabCu.remaining} CU`,
        sub: `约 ${m.compute.l4Hours} h L4`,
        field: "remaining",
        val: quotas.colabCu.remaining,
        hasCurrency: false,
        meta: quotas.colabCu,
        slide: 1
      },
      {
        key: "gcpTrialCredit",
        title: "GCP 90天赠金",
        shortVal: E.formatCny(m.credits.gcpRemCny),
        sub: `${m.credits.gcpOrigLabel} · 剩 ${m.credits.gcpDaysLeft} 天`,
        field: "remaining",
        val: quotas.gcpTrialCredit.remaining,
        hasCurrency: true,
        currency: quotas.gcpTrialCredit.currency,
        meta: quotas.gcpTrialCredit,
        slide: 2
      },
      {
        key: "apiCredit",
        title: "API 月度赠金",
        shortVal: E.formatCny(m.credits.apiRemCny),
        sub: `${m.credits.apiOrigLabel} · Batch 5折`,
        field: "remaining",
        val: quotas.apiCredit.remaining,
        hasCurrency: true,
        currency: quotas.apiCredit.currency,
        meta: quotas.apiCredit,
        slide: 2
      },
      {
        key: "driveStorage",
        title: "Google One 云盘",
        shortVal: quotas.driveStorage.usedGb >= 1024
          ? `${(quotas.driveStorage.usedGb / 1024).toFixed(2)} TB`
          : `${quotas.driveStorage.usedGb} GB`,
        sub: `共 ${Math.round(quotas.driveStorage.totalGb / 1024)} TB`,
        field: "usedGb",
        val: quotas.driveStorage.usedGb,
        hasCurrency: false,
        meta: quotas.driveStorage,
        slide: null
      },
      {
        key: "notebookLm",
        title: "NotebookLM",
        shortVal: quotas.notebookLm.notebooksCount !== null
          ? `${quotas.notebookLm.notebooksCount} / 500`
          : "4x 预算池",
        sub: "5h 滚动恢复",
        field: "notebooksCount",
        val: quotas.notebookLm.notebooksCount ?? "",
        hasCurrency: false,
        meta: quotas.notebookLm,
        slide: null
      }
    ];
  }

  function renderMiniGrid(rows) {
    els.miniGrid.innerHTML = "";
    for (const r of rows) {
      const s = sourceMeta(r.meta.source);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mini-tile";
      btn.innerHTML = `
        <div class="mini-top">
          <span>${escapeHtml(r.title)}</span>
          <span class="status-dot ${s.cls}" title="${s.label}"></span>
        </div>
        <div class="mini-val">${escapeHtml(r.shortVal)}</div>
        <div class="mini-sub">${escapeHtml(r.sub)}</div>
      `;
      btn.addEventListener("click", () => {
        if (r.slide !== null) {
          snapToSlide(r.slide);
        } else {
          openLedgerKey = r.key;
          switchTab("ledger");
          render({ forceLedger: true });
        }
      });
      els.miniGrid.appendChild(btn);
    }
  }

  async function commitCalibration(key, field, inputEl, currencyEl) {
    const raw = String(inputEl.value || "").replace(/,/g, "").trim();
    const num = Number.parseFloat(raw);
    if (!Number.isFinite(num) || num < 0) {
      showToast("请输入有效的非负数字");
      return;
    }
    const { quotas } = await loadQuotas();
    quotas[key][field] = num;
    if (currencyEl) {
      const newCur = currencyEl.value;
      const oldCur = quotas[key].currency;
      quotas[key].currency = newCur;
      if (oldCur !== newCur || num > (Number(quotas[key].total) || 0)) {
        quotas[key].total = num > 0 ? num : 1;
      }
    }
    quotas[key].source = "manual";
    quotas[key].diag = "";
    quotas[key].updatedAt = new Date().toISOString();
    openLedgerKey = null;
    await saveQuotas(quotas, { forceLedger: true });
    showToast("已保存校准数值");
  }

  function renderLedger(rows) {
    els.ledgerList.innerHTML = "";
    for (const r of rows) {
      const s = sourceMeta(r.meta.source);
      const isOpen = openLedgerKey === r.key;
      const item = document.createElement("div");
      item.className = `ledger-item${isOpen ? " open" : ""}`;
      const curSelectHtml = r.hasCurrency
        ? `<select class="currency-select" data-currency="${r.key}" aria-label="原币种">
             <option value="CNY" ${r.currency === "CNY" ? "selected" : ""}>CNY</option>
             <option value="USD" ${r.currency === "USD" ? "selected" : ""}>USD</option>
             <option value="JPY" ${r.currency === "JPY" ? "selected" : ""}>JPY</option>
           </select>`
        : "";
      const diagHtml = r.meta.diag && r.meta.source !== "auto-dom"
        ? `<div class="drawer-diag">上次巡检：${escapeHtml(r.meta.diag)}</div>`
        : "";

      item.innerHTML = `
        <button type="button" class="ledger-trigger" data-toggle="${r.key}">
          <div class="ledger-left">
            <span class="ledger-title">
              <span class="status-dot ${s.cls}"></span>
              ${escapeHtml(r.title)}
            </span>
            <span class="ledger-meta">${s.label} · ${formatTime(r.meta.updatedAt)}</span>
          </div>
          <div class="ledger-right">
            <span class="ledger-val">${escapeHtml(r.shortVal)}</span>
            <svg class="chev" viewBox="0 0 24 24" fill="none">
              <path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
        </button>
        <div class="ledger-drawer">
          <div class="ledger-drawer-inner">
            <div class="drawer-content">
              ${diagHtml}
              <div class="drawer-quote">
                ${r.meta.rawText ? `证据原文：“${escapeHtml(r.meta.rawText)}”` : "输入最新数值后按回车或点击保存；赠金可按原币种自动换算 CNY。"}
              </div>
              <form class="drawer-form" data-form="${r.key}" data-field="${r.field}">
                <input class="drawer-input" type="number" step="any" min="0" data-input="${r.key}" value="${escapeHtml(r.val)}" placeholder="输入数值" />
                ${curSelectHtml}
                <button type="submit" class="btn-pill" data-save="${r.key}">保存</button>
                <a class="text-link" href="${r.meta.url}" target="_blank">前往</a>
              </form>
            </div>
          </div>
        </div>
      `;
      els.ledgerList.appendChild(item);
    }

    els.ledgerList.querySelectorAll("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggle;
        openLedgerKey = openLedgerKey === key ? null : key;
        els.ledgerList.querySelectorAll(".ledger-item").forEach((el) => {
          const k = el.querySelector("[data-toggle]").dataset.toggle;
          el.classList.toggle("open", k === openLedgerKey);
        });
      });
    });

    els.ledgerList.querySelectorAll("form[data-form]").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const key = form.dataset.form;
        const field = form.dataset.field;
        const inp = form.querySelector(`[data-input="${key}"]`);
        const cur = form.querySelector(`[data-currency="${key}"]`);
        await commitCalibration(key, field, inp, cur);
      });
    });
  }

  function renderPatrolIndicator(patrolStatus) {
    const syncIcon = els.btnPatrol.querySelector(".sync-ic");
    if (patrolStatus && patrolStatus.running) {
      els.btnPatrol.disabled = true;
      syncIcon.classList.add("spinning");
      els.patrolMeta.textContent = patrolStatus.step || "巡检中...";
    } else {
      els.btnPatrol.disabled = false;
      syncIcon.classList.remove("spinning");
      if (patrolStatus && patrolStatus.finishedAt) {
        const hits = (patrolStatus.results || []).filter((r) => r.hit).length;
        els.patrolMeta.textContent = `上次 ${formatTime(patrolStatus.finishedAt)} · 命中 ${hits}/${(patrolStatus.results || []).length}`;
      }
    }
  }

  async function render(opts) {
    const forceLedger = Boolean(opts && opts.forceLedger);
    const { quotas, patrolStatus } = await loadQuotas();
    const m = E.computeCapacityMetrics(quotas, new Date());

    els.html.setAttribute("data-theme", quotas.settings.theme === "dark" ? "dark" : "light");

    els.calendarSummary.textContent = `${m.calendar.monthLabel}第 ${m.calendar.dayOfMonth} 天 · 距月底 ${m.calendar.daysRemaining} 天`;
    els.daysLeftBadge.textContent = `剩 ${m.calendar.daysRemaining} 天`;

    els.timePctText.textContent = `${m.calendar.monthElapsedPct}%`;
    els.timeBar.style.width = `${Math.min(100, m.calendar.monthElapsedPct)}%`;
    els.flowPctText.textContent = `${m.video.flowMonthlyUsedPct}%`;
    els.flowBar.style.width = `${Math.min(100, m.video.flowMonthlyUsedPct)}%`;
    els.colabPctText.textContent = `${m.compute.colabUsedPct}%`;
    els.colabBar.style.width = `${Math.min(100, m.compute.colabUsedPct)}%`;

    els.alertsContainer.innerHTML = "";
    for (const a of m.alerts) {
      const div = document.createElement("div");
      div.className = `alert-pill${a.level === "critical" ? " critical" : ""}`;
      div.innerHTML = `<strong>${escapeHtml(a.title)}</strong><span>${escapeHtml(a.detail)}</span>`;
      els.alertsContainer.appendChild(div);
    }

    // Slide 0: Video
    animateNumber(els.fullAiEps, m.video.fullAiEpisodes, 1);
    setRingRatio(els.flowRing, m.video.monthlyRem / m.video.monthlyTotal);
    els.flowRemShort.textContent = `${Math.round(m.video.monthlyRem)}`;
    els.hybridEps.textContent = `${m.video.hybridEpisodes} 期`;
    els.netVideoMin.textContent = `${(m.video.netTotalSeconds / 60).toFixed(1)} 分`;
    els.rawVideoSec.textContent = `${m.video.rawTotalSeconds} s`;

    const waste = quotas.settings.wasteRatePercent;
    els.wasteSlider.value = waste;
    els.wasteValLabel.textContent = `${waste}%`;
    els.wasteSlider.style.background = `linear-gradient(to right, var(--blue) ${(waste / 80) * 100}%, var(--surface-tonal) ${(waste / 80) * 100}%)`;
    els.wasteTicks.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.val) === waste);
    });

    els.chkDailyHabit.checked = Boolean(quotas.settings.dailyCreditHabit);
    const todayIso = new Date().toISOString().slice(0, 10);
    els.chkTodayDone.checked =
      quotas.flowDailyClaimedToday?.claimedDate === todayIso &&
      quotas.flowDailyClaimedToday?.remainingToday === 0;

    // Slide 1: Compute
    animateNumber(els.l4Hours, m.compute.l4Hours, 1);
    setRingRatio(els.colabRing, m.compute.cuRem / m.compute.cuTotal);
    els.colabRemShort.textContent = `${Math.round(m.compute.cuRem)}`;
    els.sftRuns.textContent = `~${m.compute.sftRuns7bLora} 轮`;
    els.a100Hours.textContent = `${m.compute.a100Hours} h`;
    els.t4Hours.textContent = `${m.compute.t4Hours} h`;

    // Slide 2: Cloud Credits (CNY)
    els.gcpDaysChip.textContent = `剩 ${m.credits.gcpDaysLeft} 天`;
    els.gcpRemCny.textContent = E.formatCny(m.credits.gcpRemCny);
    els.gcpOrigSub.textContent = m.credits.gcpCur === "CNY" ? "人民币原币" : `原币 ${m.credits.gcpOrigLabel}`;
    els.gcpBar.style.width = `${m.credits.gcpOrigRem > 0 ? Math.max(2, 100 - m.credits.gcpUsedPct) : 0}%`;
    els.gcpHint.textContent = `${m.credits.gcpExpiresAt} 到期 · 适用于 GCE 主机 / 存储；不含 Vertex Gemini`;

    els.apiRemCny.textContent = E.formatCny(m.credits.apiRemCny);
    els.apiOrigSub.textContent = m.credits.apiCur === "CNY" ? "人民币原币" : `原币 ${m.credits.apiOrigLabel}`;
    els.apiBar.style.width = `${m.credits.apiOrigRem > 0 ? Math.max(2, 100 - m.credits.apiUsedPct) : 0}%`;

    const fx = quotas.settings.fxToCny;
    els.fxLabel.textContent = `参考汇率 1 USD = ${fx.USD} · 100 JPY = ${(fx.JPY * 100).toFixed(2)} CNY`;

    renderPatrolIndicator(patrolStatus);

    const rows = buildRows(quotas, m);
    renderMiniGrid(rows);
    // Avoid clobbering active text input while user is calibrating manually
    if (forceLedger || !isEditingLedger()) {
      renderLedger(rows);
    }
    requestAnimationFrame(() => positionDeckIndicator(activeSlide));
  }

  // Events
  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  els.deckPills.querySelectorAll(".deck-pill").forEach((btn) => {
    btn.addEventListener("click", () => snapToSlide(Number(btn.dataset.slide)));
  });

  els.deckDots.querySelectorAll(".dot").forEach((btn) => {
    btn.addEventListener("click", () => snapToSlide(Number(btn.dataset.slide)));
  });

  els.wasteSlider.addEventListener("input", async () => {
    let val = Number(els.wasteSlider.value);
    for (const anchor of [0, 25, 50, 75]) {
      if (Math.abs(val - anchor) <= 2) {
        val = anchor;
        els.wasteSlider.value = val;
      }
    }
    const { quotas } = await loadQuotas();
    quotas.settings.wasteRatePercent = val;
    await saveQuotas(quotas);
  });

  els.wasteTicks.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const { quotas } = await loadQuotas();
      quotas.settings.wasteRatePercent = Number(btn.dataset.val);
      await saveQuotas(quotas);
    });
  });

  els.chkDailyHabit.addEventListener("change", async () => {
    const { quotas } = await loadQuotas();
    quotas.settings.dailyCreditHabit = els.chkDailyHabit.checked;
    await saveQuotas(quotas);
  });

  els.chkTodayDone.addEventListener("change", async () => {
    const { quotas } = await loadQuotas();
    const todayIso = new Date().toISOString().slice(0, 10);
    quotas.flowDailyClaimedToday = {
      claimedDate: todayIso,
      remainingToday: els.chkTodayDone.checked ? 0 : 50,
      totalToday: 50
    };
    await saveQuotas(quotas);
  });

  els.btnTheme.addEventListener("click", async () => {
    const { quotas } = await loadQuotas();
    quotas.settings.theme = quotas.settings.theme === "dark" ? "light" : "dark";
    await saveQuotas(quotas);
  });

  els.btnScanCurrent.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "SCAN_CURRENT_ACTIVE_TAB" }, (resp) => {
      if (resp && resp.hit) {
        showToast(`当前页提取成功（${(resp.buckets || []).join(", ")}）`);
        render({ forceLedger: true });
      } else {
        showToast(resp?.diag || "当前页未检测到余额文案，请打开余额浮层或用粘贴解析", 3600);
      }
    });
  });

  els.btnPatrol.addEventListener("click", () => {
    showToast("正在后台巡检 5 个站点（优先读取已打开的标签页）", 3200);
    chrome.runtime.sendMessage({ type: "START_SILENT_PATROL" }, (summary) => {
      if (summary && summary.results) {
        const hits = summary.results.filter((r) => r.hit).length;
        showToast(`巡检完成 · 命中 ${hits}/${summary.results.length} 个站点（未命中原因见账本）`, 3600);
      }
      render();
    });
  });

  els.btnTestAlert.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "TEST_EXPIRATION_NOTIFICATION" }, (resp) => {
      if (resp && resp.fired) {
        showToast(`已发送系统通知：${resp.title}`);
      }
    });
  });

  els.btnParsePaste.addEventListener("click", async () => {
    const text = els.pasteInput.value;
    const updates = E.parsePastedText(text);
    const keys = Object.keys(updates);
    if (keys.length === 0) {
      showToast("未识别到可解析的额度或赠金文本");
      return;
    }
    const { quotas } = await loadQuotas();
    const nowIso = new Date().toISOString();
    for (const k of keys) {
      quotas[k] = Object.assign({}, quotas[k], updates[k], {
        source: "manual",
        diag: "",
        updatedAt: nowIso
      });
    }
    els.pasteInput.value = "";
    await saveQuotas(quotas, { forceLedger: true });
    showToast(`已识别并更新 ${keys.length} 项额度（已换算 CNY）`);
  });

  window.addEventListener("resize", () => positionDeckIndicator(activeSlide));
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.patrolStatus && !changes.quotas) {
      renderPatrolIndicator(changes.patrolStatus.newValue);
      return;
    }
    render();
  });

  render({ forceLedger: true });
})();
