(function () {
  "use strict";

  const E = globalThis.AIProExtractors;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 26;

  const els = {
    html: document.documentElement,
    calendarSummary: document.getElementById("calendarSummary"),
    accountBar: document.getElementById("accountBar"),
    addAccountDrawer: document.getElementById("addAccountDrawer"),
    addAccountForm: document.getElementById("addAccountForm"),
    btnCancelAdd: document.getElementById("btnCancelAdd"),
    newAccName: document.getElementById("newAccName"),
    newAccTier: document.getElementById("newAccTier"),
    newAccPriority: document.getElementById("newAccPriority"),
    newAccBanned: document.getElementById("newAccBanned"),
    daysLeftBadge: document.getElementById("daysLeftBadge"),
    pacingTitle: document.getElementById("pacingTitle"),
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
    fleetQueueCard: document.getElementById("fleetQueueCard"),
    fleetCountChip: document.getElementById("fleetCountChip"),
    fleetQueueList: document.getElementById("fleetQueueList"),
    snapDeck: document.getElementById("snapDeck"),
    deckPills: document.getElementById("deckPills"),
    deckPillIndicator: document.getElementById("deckPillIndicator"),
    deckDots: document.getElementById("deckDots"),
    flowCardTitle: document.getElementById("flowCardTitle"),
    flowHeroCaption: document.getElementById("flowHeroCaption"),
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
    todayDoneRow: document.getElementById("todayDoneRow"),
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
    harnessDaysChip: document.getElementById("harnessDaysChip"),
    harnessStateChip: document.getElementById("harnessStateChip"),
    harnessPctVal: document.getElementById("harnessPctVal"),
    harnessBar: document.getElementById("harnessBar"),
    agStatusChip: document.getElementById("agStatusChip"),
    agDetailHint: document.getElementById("agDetailHint"),
    miniGrid: document.getElementById("miniGrid"),
    accConfigCard: document.getElementById("accConfigCard"),
    accConfigTitle: document.getElementById("accConfigTitle"),
    btnDeleteAcc: document.getElementById("btnDeleteAcc"),
    editAccName: document.getElementById("editAccName"),
    editAccTier: document.getElementById("editAccTier"),
    editAccPriority: document.getElementById("editAccPriority"),
    editAccBanned: document.getElementById("editAccBanned"),
    patrolMeta: document.getElementById("patrolMeta"),
    ledgerList: document.getElementById("ledgerList"),
    pasteInput: document.getElementById("pasteInput"),
    btnParsePaste: document.getElementById("btnParsePaste"),
    fxLabel: document.getElementById("fxLabel"),
    chkBridge: document.getElementById("chkBridge"),
    btnBridgeSync: document.getElementById("btnBridgeSync"),
    snackbar: document.getElementById("snackbar")
  };

  let activeSlide = 0;
  let openLedgerKey = null;
  let toastTimer = null;

  function showToast(text, durationMs) {
    els.snackbar.textContent = text;
    els.snackbar.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.snackbar.classList.remove("show"), durationMs || 2800);
  }

  function escapeHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function compactNum(n) {
    if (n >= 10000) return `${(n / 1000).toFixed(0)}k`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
    return `${Math.round(n)}`;
  }

  function animateNumber(el, targetVal, decimals) {
    const startVal = Number.parseFloat(el.dataset.numVal);
    el.dataset.numVal = String(targetVal);
    if (!Number.isFinite(startVal) || Math.abs(startVal - targetVal) < 0.01) {
      el.textContent = targetVal.toFixed(decimals);
      return;
    }
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / 240);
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

  function isEditingField() {
    const ae = document.activeElement;
    return Boolean(ae && (els.ledgerList.contains(ae) || els.accConfigCard.contains(ae)) && (ae.tagName === "INPUT" || ae.tagName === "SELECT"));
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
    Array.from(els.deckDots.querySelectorAll(".dot")).forEach((d, i) => d.classList.toggle("active", i === index));
  }

  function snapToSlide(index) {
    activeSlide = Math.max(0, Math.min(3, index));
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
        activeSlide = Math.max(0, Math.min(3, idx));
        positionDeckIndicator(activeSlide);
      }
    }, 60);
  }, { passive: true });

  async function loadStore() {
    const res = await chrome.storage.local.get(["fleetStore", "quotas", "patrolStatus"]);
    const store = E.normalizeStore(res.fleetStore, res.quotas);
    return { store, patrolStatus: res.patrolStatus || null };
  }

  async function saveStore(store, opts) {
    const norm = E.normalizeStore(store);
    await chrome.storage.local.set({ fleetStore: norm });
    await render(opts);
  }

  function getActiveAccount(store) {
    return store.accounts.find((a) => a.id === store.activeAccountId) || store.accounts[0];
  }

  function renderAccountBar(store) {
    els.accountBar.innerHTML = "";
    if (store.accounts.length > 1) {
      const fleetBtn = document.createElement("button");
      fleetBtn.type = "button";
      fleetBtn.className = `acc-pill${store.viewMode === "fleet" ? " active" : ""}`;
      fleetBtn.textContent = `全部汇总 (${store.accounts.length})`;
      fleetBtn.addEventListener("click", async () => {
        const { store: s } = await loadStore();
        s.viewMode = "fleet";
        await saveStore(s, { forceLedger: true });
      });
      els.accountBar.appendChild(fleetBtn);
    }

    const rank = { P0: 0, P1: 1, P2: 2 };
    const sorted = [...store.accounts].sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));

    for (const acc of sorted) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `acc-pill${store.viewMode === acc.id ? " active" : ""}`;
      btn.innerHTML = `<span class="prio-dot ${acc.priority}"></span><span>${escapeHtml(acc.name)}</span>`;
      btn.addEventListener("click", async () => {
        const { store: s } = await loadStore();
        s.activeAccountId = acc.id;
        s.viewMode = acc.id;
        openLedgerKey = null;
        await saveStore(s, { forceLedger: true });
      });
      els.accountBar.appendChild(btn);
    }

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "acc-pill add-pill";
    addBtn.id = "btnOpenAddAccount";
    addBtn.textContent = "+ 添加账号";
    addBtn.addEventListener("click", () => {
      els.addAccountDrawer.classList.toggle("open");
      if (els.addAccountDrawer.classList.contains("open")) els.newAccName.focus();
    });
    els.accountBar.appendChild(addBtn);
  }

  function buildLedgerRows(acc, m) {
    return [
      {
        key: "flowMonthly",
        title: "Flow 视频积分",
        shortVal: `${acc.flowMonthly.remaining.toLocaleString()} / ${acc.flowMonthly.total.toLocaleString()}`,
        sub: `月底清零 · ${m.video.costPerClip}点/8s`,
        field: "remaining",
        val: acc.flowMonthly.remaining,
        hasCurrency: false,
        meta: acc.flowMonthly,
        slide: 0
      },
      {
        key: "colabCu",
        title: "Colab 计算单元",
        shortVal: `${acc.colabCu.remaining} CU`,
        sub: `约 ${m.compute.l4Hours} h L4`,
        field: "remaining",
        val: acc.colabCu.remaining,
        hasCurrency: false,
        meta: acc.colabCu,
        slide: 1
      },
      {
        key: "gcpTrialCredit",
        title: "GCP 90天赠金",
        shortVal: E.formatCny(m.credits.gcpRemCny),
        sub: `${m.credits.gcpOrigLabel} · 剩 ${m.credits.gcpDaysLeft} 天`,
        field: "remaining",
        val: acc.gcpTrialCredit.remaining,
        hasCurrency: true,
        currency: acc.gcpTrialCredit.currency,
        meta: acc.gcpTrialCredit,
        slide: 2
      },
      {
        key: "apiCredit",
        title: "API 月度赠金",
        shortVal: E.formatCny(m.credits.apiRemCny),
        sub: `${m.credits.apiOrigLabel} · 12月累计`,
        field: "remaining",
        val: acc.apiCredit.remaining,
        hasCurrency: true,
        currency: acc.apiCredit.currency,
        meta: acc.apiCredit,
        slide: 2
      },
      {
        key: "thirdPartyHarness",
        title: "第三方 Harness 池",
        shortVal: m.harness.supported ? `余 ${m.harness.remainingPct}%` : "仅 Ultra 可用",
        sub: m.harness.supported ? `试点剩 ${m.harness.daysLeft} 天` : "需升级 Ultra",
        field: "remainingPct",
        val: acc.thirdPartyHarness.remainingPct,
        hasCurrency: false,
        meta: acc.thirdPartyHarness,
        slide: 3
      },
      {
        key: "driveStorage",
        title: "Google One 云盘",
        shortVal: acc.driveStorage.usedGb >= 1024 ? `${(acc.driveStorage.usedGb / 1024).toFixed(2)} TB` : `${acc.driveStorage.usedGb} GB`,
        sub: `共 ${Math.round(acc.driveStorage.totalGb / 1024)} TB`,
        field: "usedGb",
        val: acc.driveStorage.usedGb,
        hasCurrency: false,
        meta: acc.driveStorage,
        slide: null
      },
      {
        key: "notebookLm",
        title: "NotebookLM",
        shortVal: acc.notebookLm.notebooksCount !== null ? `${acc.notebookLm.notebooksCount} / 500` : "高阶预算池",
        sub: "5h 滚动恢复",
        field: "notebooksCount",
        val: acc.notebookLm.notebooksCount ?? "",
        hasCurrency: false,
        meta: acc.notebookLm,
        slide: null
      }
    ];
  }

  function renderMiniGrid(rows) {
    els.miniGrid.innerHTML = "";
    for (const r of rows.slice(0, 6)) {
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
        if (r.slide !== null) snapToSlide(r.slide);
        else { openLedgerKey = r.key; switchTab("ledger"); render({ forceLedger: true }); }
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
    const { store } = await loadStore();
    const acc = getActiveAccount(store);
    acc[key][field] = num;
    if (currencyEl) {
      const newCur = currencyEl.value;
      const oldCur = acc[key].currency;
      acc[key].currency = newCur;
      if (oldCur !== newCur || num > (Number(acc[key].total) || 0)) acc[key].total = num > 0 ? num : 1;
    }
    if (key === "flowMonthly" && num > acc.flowMonthly.total) acc.flowMonthly.total = num;
    if (key === "colabCu" && num > acc.colabCu.total) acc.colabCu.total = num;
    acc[key].source = "manual";
    acc[key].diag = "";
    acc[key].updatedAt = new Date().toISOString();
    openLedgerKey = null;
    await saveStore(store, { forceLedger: true });
    showToast(`已保存 ${acc.name} 校准数值`);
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
      const diagHtml = r.meta.diag && r.meta.source !== "auto-dom" ? `<div class="drawer-diag">上次巡检：${escapeHtml(r.meta.diag)}</div>` : "";
      item.innerHTML = `
        <button type="button" class="ledger-trigger" data-toggle="${r.key}">
          <div class="ledger-left">
            <span class="ledger-title"><span class="status-dot ${s.cls}"></span>${escapeHtml(r.title)}</span>
            <span class="ledger-meta">${s.label} · ${formatTime(r.meta.updatedAt)}</span>
          </div>
          <div class="ledger-right">
            <span class="ledger-val">${escapeHtml(r.shortVal)}</span>
            <svg class="chev" viewBox="0 0 24 24" fill="none"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </div>
        </button>
        <div class="ledger-drawer">
          <div class="ledger-drawer-inner">
            <div class="drawer-content">
              ${diagHtml}
              <div class="drawer-quote">${r.meta.rawText ? `证据原文：“${escapeHtml(r.meta.rawText)}”` : "输入数值后按回车或点击保存。"}</div>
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
          el.classList.toggle("open", el.querySelector("[data-toggle]").dataset.toggle === openLedgerKey);
        });
      });
    });

    els.ledgerList.querySelectorAll("form[data-form]").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const key = form.dataset.form;
        await commitCalibration(key, form.dataset.field, form.querySelector(`[data-input="${key}"]`), form.querySelector(`[data-currency="${key}"]`));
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
    const { store, patrolStatus } = await loadStore();
    const isFleet = store.viewMode === "fleet" && store.accounts.length > 1;
    const activeAcc = getActiveAccount(store);
    const fleet = E.computeFleetMetrics(store, new Date());
    const accMetrics = E.computeAccountMetrics(activeAcc, store.settings, new Date());
    const m = isFleet ? fleet : accMetrics;

    els.html.setAttribute("data-theme", store.settings.theme === "dark" ? "dark" : "light");
    renderAccountBar(store);

    els.calendarSummary.textContent = isFleet
      ? `${m.calendar.monthLabel}第 ${m.calendar.dayOfMonth} 天 · ${fleet.accountCount} 个账号汇总`
      : `${activeAcc.name} (${accMetrics.tierLabel}) · 距月底 ${m.calendar.daysRemaining} 天`;
    els.pacingTitle.textContent = isFleet ? "全号合并月度节奏" : `${activeAcc.name} · 月度节奏`;
    els.daysLeftBadge.textContent = `剩 ${m.calendar.daysRemaining} 天`;

    els.timePctText.textContent = `${m.calendar.monthElapsedPct}%`;
    els.timeBar.style.width = `${Math.min(100, m.calendar.monthElapsedPct)}%`;
    els.flowPctText.textContent = `${m.video.flowMonthlyUsedPct}%`;
    els.flowBar.style.width = `${Math.min(100, m.video.flowMonthlyUsedPct)}%`;
    els.colabPctText.textContent = `${m.compute.colabUsedPct}%`;
    els.colabBar.style.width = `${Math.min(100, m.compute.colabUsedPct)}%`;

    // Alerts
    els.alertsContainer.innerHTML = "";
    for (const a of m.alerts) {
      const div = document.createElement("div");
      div.className = `alert-pill${a.level === "critical" ? " critical" : ""}`;
      div.innerHTML = `<strong>${escapeHtml(a.title)}</strong><span>${escapeHtml(a.detail)}</span>`;
      els.alertsContainer.appendChild(div);
    }

    // Fleet priority queue card
    if (isFleet) {
      els.fleetQueueCard.classList.remove("hidden");
      els.fleetCountChip.textContent = `${fleet.accountCount} 账号`;
      els.fleetQueueList.innerHTML = "";
      for (const item of fleet.perAccount) {
        const rowBtn = document.createElement("button");
        rowBtn.type = "button";
        rowBtn.className = "queue-row";
        rowBtn.innerHTML = `
          <div class="queue-left">
            <span class="prio-dot ${item.priority}"></span>
            <div>
              <div class="queue-name">${escapeHtml(item.accountName)} · ${item.priority}</div>
              <div class="queue-sub">${item.tierLabel}${item.antigravityBanned ? " · 反重力受限" : ""}</div>
            </div>
          </div>
          <div class="queue-right">
            <div>Flow ${compactNum(item.video.monthlyRem)} · ${item.compute.l4Hours}h L4</div>
            <div class="queue-sub">赠金 ${E.formatCny(item.credits.totalCreditsCny)}</div>
          </div>
        `;
        rowBtn.addEventListener("click", async () => {
          const { store: s } = await loadStore();
          s.activeAccountId = item.accountId;
          s.viewMode = item.accountId;
          await saveStore(s, { forceLedger: true });
        });
        els.fleetQueueList.appendChild(rowBtn);
      }
    } else {
      els.fleetQueueCard.classList.add("hidden");
    }

    // Slide 0: Video
    els.flowCardTitle.textContent = isFleet ? "全号 Flow · Veo 3.1" : `Flow · Veo 3.1 (${accMetrics.video.costPerClip}点/镜)`;
    animateNumber(els.fullAiEps, m.video.fullAiEpisodes, 1);
    setRingRatio(els.flowRing, m.video.monthlyRem / m.video.monthlyTotal);
    els.flowRemShort.textContent = compactNum(m.video.monthlyRem);
    els.hybridEps.textContent = `${m.video.hybridEpisodes} 期`;
    els.netVideoMin.textContent = `${(m.video.netTotalSeconds / 60).toFixed(1)} 分`;
    els.rawVideoSec.textContent = `${m.video.rawTotalSeconds} s`;

    const waste = store.settings.wasteRatePercent;
    els.wasteSlider.value = waste;
    els.wasteValLabel.textContent = `${waste}%`;
    els.wasteSlider.style.background = `linear-gradient(to right, var(--blue) ${(waste / 80) * 100}%, var(--surface-tonal) ${(waste / 80) * 100}%)`;
    els.wasteTicks.querySelectorAll("button").forEach((b) => b.classList.toggle("active", Number(b.dataset.val) === waste));
    els.chkDailyHabit.checked = Boolean(store.settings.dailyCreditHabit);
    els.todayDoneRow.classList.toggle("hidden", isFleet);
    const todayIso = new Date().toISOString().slice(0, 10);
    els.chkTodayDone.checked = activeAcc.flowDailyClaimedToday?.claimedDate === todayIso && activeAcc.flowDailyClaimedToday?.remainingToday === 0;

    // Slide 1: Compute
    animateNumber(els.l4Hours, m.compute.l4Hours, 1);
    setRingRatio(els.colabRing, m.compute.cuRem / m.compute.cuTotal);
    els.colabRemShort.textContent = compactNum(m.compute.cuRem);
    els.sftRuns.textContent = `~${m.compute.sftRuns7bLora} 轮`;
    els.a100Hours.textContent = `${m.compute.a100Hours} h`;
    els.t4Hours.textContent = `${m.compute.t4Hours} h`;

    // Slide 2: Cloud Credits (CNY)
    if (isFleet) {
      els.gcpDaysChip.textContent = `${fleet.accountCount} 号合计`;
      els.gcpRemCny.textContent = E.formatCny(fleet.credits.gcpRemCny);
      els.gcpOrigSub.textContent = `全号总赠金 ${E.formatCny(fleet.credits.totalCreditsCny)}`;
      els.gcpBar.style.width = "100%";
      els.apiRemCny.textContent = E.formatCny(fleet.credits.apiRemCny);
      els.apiOrigSub.textContent = "各号月度 API 赠金汇总";
      els.apiBar.style.width = "100%";
    } else {
      els.gcpDaysChip.textContent = `剩 ${accMetrics.credits.gcpDaysLeft} 天`;
      els.gcpRemCny.textContent = E.formatCny(accMetrics.credits.gcpRemCny);
      els.gcpOrigSub.textContent = accMetrics.credits.gcpCur === "CNY" ? "人民币原币" : `原币 ${accMetrics.credits.gcpOrigLabel}`;
      els.gcpBar.style.width = `${accMetrics.credits.gcpOrigRem > 0 ? Math.max(2, 100 - accMetrics.credits.gcpUsedPct) : 0}%`;
      els.gcpHint.textContent = `${accMetrics.credits.gcpExpiresAt} 到期 · 适用于 GCE 主机 / GCS 汇流桶；不含 Vertex Gemini`;
      els.apiRemCny.textContent = E.formatCny(accMetrics.credits.apiRemCny);
      els.apiOrigSub.textContent = accMetrics.credits.apiCur === "CNY" ? "人民币原币" : `原币 ${accMetrics.credits.apiOrigLabel}`;
      els.apiBar.style.width = `${accMetrics.credits.apiOrigRem > 0 ? Math.max(2, 100 - accMetrics.credits.apiUsedPct) : 0}%`;
    }

    // Slide 3: Harness
    const h = accMetrics.harness;
    els.harnessDaysChip.textContent = `试点剩 ${h.daysLeft} 天`;
    els.harnessStateChip.textContent = h.supported ? "Ultra 独享" : "需 Ultra";
    els.harnessPctVal.textContent = h.supported ? `${h.remainingPct}%` : "未开通";
    els.harnessBar.style.width = `${h.supported ? h.remainingPct : 0}%`;
    els.agStatusChip.textContent = activeAcc.antigravityBanned ? "受限" : "双池正常";
    els.agStatusChip.className = `chip${activeAcc.antigravityBanned ? " chip-amber" : ""}`;
    els.agDetailHint.textContent = activeAcc.antigravityBanned
      ? "当前账号 Antigravity 受限：请优先消耗该号的 Flow、Colab、API 赠金及测试官方第三方 Harness 独立池。"
      : "Gemini 4 池与 Claude Sonnet/Opus 5.5 池相互独立；避免中途切模型或改思考深度导致缓存失效。";

    const fx = store.settings.fxToCny;
    els.fxLabel.textContent = `参考汇率 1 USD = ${fx.USD} · 100 JPY = ${(fx.JPY * 100).toFixed(2)} CNY`;
    els.chkBridge.checked = Boolean(store.settings.bridgeEnabled);

    renderPatrolIndicator(patrolStatus);

    const rows = buildLedgerRows(activeAcc, accMetrics);
    renderMiniGrid(rows);

    if (forceLedger || !isEditingField()) {
      els.accConfigTitle.textContent = `正在编辑：${activeAcc.name}`;
      els.editAccName.value = activeAcc.name;
      els.editAccTier.value = activeAcc.tier;
      els.editAccPriority.value = activeAcc.priority;
      els.editAccBanned.checked = Boolean(activeAcc.antigravityBanned);
      els.btnDeleteAcc.classList.toggle("hidden", store.accounts.length <= 1);
      renderLedger(rows);
    }
    requestAnimationFrame(() => positionDeckIndicator(activeSlide));
  }

  // Account Add / Edit / Delete Events
  els.btnCancelAdd.addEventListener("click", () => els.addAccountDrawer.classList.remove("open"));
  els.addAccountForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = els.newAccName.value.trim();
    if (!name) return;
    const { store } = await loadStore();
    const acc = E.createAccount({
      name,
      tier: els.newAccTier.value,
      priority: els.newAccPriority.value,
      antigravityBanned: els.newAccBanned.checked
    });
    store.accounts.push(acc);
    store.activeAccountId = acc.id;
    store.viewMode = acc.id;
    els.newAccName.value = "";
    els.newAccBanned.checked = false;
    els.addAccountDrawer.classList.remove("open");
    await saveStore(store, { forceLedger: true });
    showToast(`已添加 ${acc.name}（可切换「全部汇总」查看合计数）`);
  });

  els.editAccName.addEventListener("change", async () => {
    const val = els.editAccName.value.trim();
    if (!val) return;
    const { store } = await loadStore();
    getActiveAccount(store).name = val;
    await saveStore(store, { forceLedger: true });
    showToast("已更新账号备注");
  });

  els.editAccTier.addEventListener("change", async () => {
    const { store } = await loadStore();
    E.applyTierPreset(getActiveAccount(store), els.editAccTier.value);
    await saveStore(store, { forceLedger: true });
    showToast("已切换会员档位并更新上限");
  });

  els.editAccPriority.addEventListener("change", async () => {
    const { store } = await loadStore();
    getActiveAccount(store).priority = els.editAccPriority.value;
    await saveStore(store, { forceLedger: true });
    showToast("已更新消耗顺位");
  });

  els.editAccBanned.addEventListener("change", async () => {
    const { store } = await loadStore();
    getActiveAccount(store).antigravityBanned = els.editAccBanned.checked;
    await saveStore(store, { forceLedger: true });
  });

  els.btnDeleteAcc.addEventListener("click", async () => {
    const { store } = await loadStore();
    if (store.accounts.length <= 1) return;
    const cur = getActiveAccount(store);
    store.accounts = store.accounts.filter((a) => a.id !== cur.id);
    store.activeAccountId = store.accounts[0].id;
    store.viewMode = store.accounts[0].id;
    await saveStore(store, { forceLedger: true });
    showToast(`已移除 ${cur.name}`);
  });

  // Tab, Carousel, Slider, Switches
  document.querySelectorAll(".seg-btn").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
  els.deckPills.querySelectorAll(".deck-pill").forEach((btn) => btn.addEventListener("click", () => snapToSlide(Number(btn.dataset.slide))));
  els.deckDots.querySelectorAll(".dot").forEach((btn) => btn.addEventListener("click", () => snapToSlide(Number(btn.dataset.slide))));

  els.wasteSlider.addEventListener("input", async () => {
    let val = Number(els.wasteSlider.value);
    for (const anchor of [0, 25, 50, 75]) {
      if (Math.abs(val - anchor) <= 2) { val = anchor; els.wasteSlider.value = val; }
    }
    const { store } = await loadStore();
    store.settings.wasteRatePercent = val;
    await saveStore(store);
  });

  els.wasteTicks.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const { store } = await loadStore();
      store.settings.wasteRatePercent = Number(btn.dataset.val);
      await saveStore(store);
    });
  });

  els.chkDailyHabit.addEventListener("change", async () => {
    const { store } = await loadStore();
    store.settings.dailyCreditHabit = els.chkDailyHabit.checked;
    await saveStore(store);
  });

  els.chkTodayDone.addEventListener("change", async () => {
    const { store } = await loadStore();
    const acc = getActiveAccount(store);
    acc.flowDailyClaimedToday = { claimedDate: new Date().toISOString().slice(0, 10), remainingToday: els.chkTodayDone.checked ? 0 : 50, totalToday: 50 };
    await saveStore(store);
  });

  els.btnTheme.addEventListener("click", async () => {
    const { store } = await loadStore();
    store.settings.theme = store.settings.theme === "dark" ? "light" : "dark";
    await saveStore(store);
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
    showToast("正在后台巡检当前账号 5 个站点", 3000);
    chrome.runtime.sendMessage({ type: "START_SILENT_PATROL" }, (summary) => {
      if (summary && summary.results) {
        const hits = summary.results.filter((r) => r.hit).length;
        showToast(`巡检完成 · 命中 ${hits}/${summary.results.length} 个站点`, 3200);
      }
      render();
    });
  });

  els.btnTestAlert.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "TEST_EXPIRATION_NOTIFICATION" }, (resp) => {
      if (resp && resp.fired) showToast(`已发送系统通知：${resp.title}`);
    });
  });

  els.btnParsePaste.addEventListener("click", async () => {
    const updates = E.parsePastedText(els.pasteInput.value);
    const keys = Object.keys(updates);
    if (keys.length === 0) { showToast("未识别到可解析的额度或赠金文本"); return; }
    const { store } = await loadStore();
    const acc = getActiveAccount(store);
    const nowIso = new Date().toISOString();
    for (const k of keys) {
      acc[k] = Object.assign({}, acc[k], updates[k], { source: "manual", diag: "", updatedAt: nowIso });
    }
    els.pasteInput.value = "";
    await saveStore(store, { forceLedger: true });
    showToast(`已为 ${acc.name} 更新 ${keys.length} 项额度（已换算 CNY）`);
  });

  els.chkBridge.addEventListener("change", async () => {
    const { store } = await loadStore();
    store.settings.bridgeEnabled = els.chkBridge.checked;
    await saveStore(store);
    if (els.chkBridge.checked) {
      chrome.runtime.sendMessage({ type: "SYNC_BRIDGE_NOW" }, (r) => {
        showToast(r && r.ok ? `已连上本机同步桥（共 ${r.count} 个账号）` : "未检测到本机 bridge/sync_hub.py，请先在终端启动");
      });
    }
  });

  els.btnBridgeSync.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "SYNC_BRIDGE_NOW" }, (r) => {
      showToast(r && r.ok ? `同步成功（已合并 ${r.count} 个账号）` : `同步失败：${r?.reason || "请先开启开关并启动 bridge/sync_hub.py"}`);
      render({ forceLedger: true });
    });
  });

  window.addEventListener("resize", () => positionDeckIndicator(activeSlide));
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.patrolStatus && !changes.fleetStore) {
      renderPatrolIndicator(changes.patrolStatus.newValue);
      return;
    }
    render();
  });

  render({ forceLedger: true });
})();
