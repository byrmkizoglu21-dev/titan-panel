const DEFAULT_URL = "http://100.88.159.32:8787";
const STORAGE_URL = "titan_panel_url";
const STORAGE_KEY = "titan_panel_api_key";

const $ = (id) => document.getElementById(id);

let currentTab = "panel";
let currentQueue = "yola";
let currentOrderStatus = "";
let currentReportPeriod = "bugun";
let dashboardCache = null;

function writeLog(msg) {
  const t = new Date().toLocaleTimeString("tr-TR");
  $("logBox").textContent = `[${t}] ${msg}\n` + $("logBox").textContent;
}

function setOnline(ok) {
  const b = $("statusBadge");
  b.textContent = ok ? "BAĞLI" : "BAĞLANTI YOK";
  b.className = "badge " + (ok ? "online" : "offline");
}

function getCleanUrl() {
  return ($("baseUrlInput").value || DEFAULT_URL).trim().replace(/\/+$/, "");
}

function getCleanKey() {
  return ($("apiKeyInput").value || "").replace(/[^\x20-\x7E]/g, "").trim();
}

async function apiReq(path, method = "GET", body = null) {
  const headers = { "Content-Type": "application/json" };
  const key = getCleanKey();
  if (key) headers["X-API-Key"] = key;

  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(`${getCleanUrl()}${path}`, opts);
  const txt = await res.text();
  let parsed = txt;
  try { parsed = JSON.parse(txt); } catch (_) {}
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`);
  }
  return parsed;
}

function fmtMoney(n) {
  const num = Number(n || 0);
  return `${num.toFixed(2)} ₺`;
}

function switchTab(tabName) {
  currentTab = tabName;
  document.querySelectorAll(".tab-view").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((el) => el.classList.remove("active"));
  $(`tab-${tabName}`).classList.add("active");
  document.querySelector(`.nav-item[data-tab="${tabName}"]`).classList.add("active");

  if (tabName === "panel") loadDashboard();
  else if (tabName === "queues") loadQueue();
  else if (tabName === "orders") loadOrders();
  else if (tabName === "reports") loadReport();
  else if (tabName === "settings") loadHealth();
}

async function loadDashboard() {
  try {
    const d = await apiReq("/api/dashboard");
    dashboardCache = d;
    setOnline(true);

    const running = !!(d.saglik && d.saglik.tarama_calisiyor);
    const chip = $("scanChip");
    chip.textContent = running ? "TARAMA SÜRÜYOR" : "BOŞTA";
    chip.className = "chip" + (running ? " running" : "");

    $("dashBugunSiparis").textContent = d.bugun?.sayac?.toplam ?? 0;
    const kar = Number(d.bugun?.net_kar ?? 0);
    $("dashBugunKar").textContent = fmtMoney(kar);
    $("dashBugunKar").style.color = kar >= 0 ? "#34d399" : "#f87171";

    const seri = d.seri || [];
    const sparkChars = "▁▂▃▄▅▆▇█";
    const maxS = Math.max(0, ...seri.map((x) => Number(x.siparis || 0)));
    const last7 = seri.slice(-7);
    $("dashSpark").textContent = maxS > 0
      ? last7.map((x) => sparkChars[Math.min(7, Math.round((Number(x.siparis || 0) / maxS) * 7))]).join("")
      : "▁▁▁▁▁▁▁";
    $("dashHaftaTop").textContent = `${last7.reduce((a, b) => a + Number(b.siparis || 0), 0)}`;

    $("dashHedefTarih").textContent = d.hedef_tarih || "02.09.2026";
    const s = d.sayilar || {};
    $("stToplam").textContent = s.toplam ?? 0;
    $("stTeslim").textContent = s.teslim ?? 0;
    $("stIptal").textContent = s.iptal ?? 0;
    $("stIade").textContent = s.iade ?? 0;

    const q = d.kuyruk || {};
    $("qYola").textContent = q.yola ?? 0;
    $("qSorunlu").textContent = q.sorunlu ?? 0;
    $("qKoy").textContent = q.koy ?? 0;
    $("qRisk").textContent = q.iade_risk ?? 0;
    $("qTeslim").textContent = q.teslim ?? 0;
    if ($("qIade")) $("qIade").textContent = q.iade ?? "—";

    $("dashLastScan").textContent = `▶ Son tarama: ${d.saglik?.son_basarili_tarama || "-"}`;
    apiReq("/api/settings").then((st) => {
      const gunler = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
      $("dashSchedule").textContent =
        `▶ Sabah: ${st.sabah_saat || "-"} | Excel: ${gunler[(st.excel_gun ?? 6) % 7]} ${st.excel_saat || ""} | Yedek: ${d.saglik?.yedek_son_zaman || "-"}`;
    }).catch(() => {});
  } catch (err) {
    setOnline(false);
    writeLog("Panel hatası: " + err.message);
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    writeLog("Hazır mesaj panoya kopyalandı.");
  } catch (_) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    writeLog("Hazır mesaj kopyalandı.");
  }
}

async function loadQueue() {
  const showDone = $("showDoneToggle").checked;
  $("queueSummary").textContent = "Yükleniyor...";
  $("queueList").innerHTML = "";
  try {
    const data = await apiReq(`/api/queue/${currentQueue}`);
    setOnline(true);
    const items = (data.liste || []).filter((x) => showDone || !x.yapildi);
    $("queueSummary").textContent = `Bekleyen: ${data.bekleyen} / Toplam: ${data.toplam} (Gösterilen: ${items.length})`;

    if (!items.length) {
      $("queueList").innerHTML = `<div class="card"><div class="muted-sm">Bu kategoride gösterilecek kayıt yok.</div></div>`;
      return;
    }

    $("queueList").innerHTML = items.map((it) => {
      const canMark = ["yola", "sorunlu", "teslim"].includes(currentQueue);
      const markBtn = canMark
        ? (it.yapildi
            ? `<button class="btn btn-ghost" onclick="queueAction('${currentQueue}','${it.siparis_no}','undo')">↩ Geri Al</button>`
            : `<button class="btn btn-ok" onclick="queueAction('${currentQueue}','${it.siparis_no}','mark')">✓ İşaretle</button>`)
        : "";
      const waBtn = it.whatsapp_url
        ? `<a class="btn btn-primary" href="${it.whatsapp_url}" target="_blank" rel="noopener">WhatsApp</a>`
        : "";
      return `
        <div class="item-card ${it.yapildi ? "done" : ""}">
          <div class="item-head" onclick="openOrderModal('${it.siparis_no}')">
            <div>
              <div class="item-title">#${it.siparis_no} · ${it.alici}</div>
              <div class="item-sub">${it.telefon || "-"} · KP: ${it.takip || "Yok"} · ${it.bekleme_gun}g</div>
            </div>
            <span class="chip">${it.durum}</span>
          </div>
          <div class="msg-preview">${it.mesaj || ""}</div>
          <div class="row">
            <button class="btn btn-secondary" onclick="copyText(${JSON.stringify(it.mesaj || "")})">Kopyala</button>
            ${waBtn}
            ${markBtn}
          </div>
        </div>
      `;
    }).join("");
  } catch (err) {
    setOnline(false);
    $("queueSummary").textContent = "Hata oluştu";
    writeLog("Kuyruk hatası: " + err.message);
  }
}

window.queueAction = async function (tip, no, islem) {
  try {
    await apiReq(`/api/queue/${tip}/${no}/${islem}`, "POST");
    writeLog(`#${no} (${tip}) -> ${islem}`);
    loadQueue();
    loadDashboard();
  } catch (err) {
    writeLog("İşlem hatası: " + err.message);
  }
};

async function loadOrders() {
  const q = encodeURIComponent($("orderSearchInput").value.trim());
  const durum = encodeURIComponent(currentOrderStatus);
  $("ordersList").innerHTML = `<div class="card"><div class="muted-sm">Siparişler yükleniyor...</div></div>`;
  try {
    const data = await apiReq(`/api/orders?q=${q}&durum=${durum}&limit=50`);
    setOnline(true);
    const list = data.liste || [];
    if (!list.length) {
      $("ordersList").innerHTML = `<div class="card"><div class="muted-sm">Kayıt bulunamadı.</div></div>`;
      return;
    }
    $("ordersList").innerHTML = list.map((o) => `
      <div class="item-card" onclick="openOrderModal('${o.siparis_no}')">
        <div class="item-head">
          <div>
            <div class="item-title">#${o.siparis_no} · ${o.alici}</div>
            <div class="item-sub">${o.tarih || "-"} · ${o.telefon || "-"} · KP: ${o.takip || "Yok"}</div>
          </div>
          <span class="chip">${o.durum}</span>
        </div>
        <div class="item-sub">Ödeme: ${fmtMoney(o.odeme)} | Kâr: ${fmtMoney(o.kar)}</div>
      </div>
    `).join("");
  } catch (err) {
    setOnline(false);
    writeLog("Sipariş listesi hatası: " + err.message);
  }
}

window.openOrderModal = async function (no) {
  $("modalTitle").textContent = `Sipariş #${no}`;
  $("modalBody").innerHTML = `<div class="muted-sm">Detay yükleniyor...</div>`;
  $("orderModal").classList.remove("hidden");
  try {
    const d = await apiReq(`/api/orders/${no}`);
    const riskTxt = (d.risk && d.risk.length) ? `🚨 Risk: ${d.risk.join(", ")}` : "✅ Geçmiş temiz";
    const gecmisTxt = (d.gecmis || []).map((g) => `• ${g.degisiklik_tarihi}: ${g.onceki_durum} → ${g.yeni_durum}`).join("\n") || "Kayıt yok";
    $("modalBody").innerHTML = `
      <div><strong>Alıcı:</strong> ${d.alici} (${d.telefon || "-"})</div>
      <div><strong>Ürün:</strong> ${d.urun || "-"}</div>
      <div><strong>Durum:</strong> ${d.durum} (${d.guncel_durum} / ${d.kargo_durumu})</div>
      <div><strong>Takip Kodu:</strong> ${d.takip || "Bulunamadı"}</div>
      <div><strong>Finans:</strong> Ödeme ${fmtMoney(d.odeme)} · Maliyet ${fmtMoney(d.maliyet)} · Kâr ${fmtMoney(d.kar)}</div>
      <div>${riskTxt}</div>
      <div class="msg-preview">${d.mesaj || ""}</div>
      <div class="row">
        <button class="btn btn-secondary" onclick="copyText(${JSON.stringify(d.mesaj || "")})">Mesajı Kopyala</button>
        ${d.whatsapp_url ? `<a class="btn btn-primary" href="${d.whatsapp_url}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
        <button class="btn btn-secondary" onclick="refreshOrder('${d.siparis_no}')">↻ Canlı Yenile</button>
      </div>
      <div class="card-title mt-8">Durum Geçmişi</div>
      <pre class="log-box">${gecmisTxt}</pre>
    `;
  } catch (err) {
    $("modalBody").innerHTML = `<div class="muted-sm">Hata: ${err.message}</div>`;
  }
};

window.refreshOrder = async function (no) {
  writeLog(`#${no} canlı yenileniyor...`);
  try {
    await apiReq(`/api/orders/${no}/refresh`, "POST");
    writeLog(`#${no} güncellendi.`);
    openOrderModal(no);
  } catch (err) {
    writeLog("Yenileme hatası: " + err.message);
  }
};

async function loadReport() {
  $("reportCard").innerHTML = `<div class="muted-sm">Rapor yükleniyor...</div>`;
  try {
    const r = await apiReq(`/api/reports/${currentReportPeriod}`);
    setOnline(true);
    const f = r.finans || {};
    const c = f.sayac || {};
    $("reportCard").innerHTML = `
      <div class="card-title">${r.baslik} Özeti</div>
      <div class="meta-line">Toplam: ${c.toplam ?? 0} | Teslim: ${c["Teslim Edildi"] ?? 0} | Kargoda: ${(c.Kargoda ?? 0) + (c.Dagitimda ?? 0)} | İade: ${c.Iade ?? 0} | İptal: ${c.Iptal ?? 0}</div>
      <div class="meta-line">Ciro: ${fmtMoney(f.toplam_odeme)} | Ürün Mal.: ${fmtMoney(f.toplam_urun_maliyeti)} | Kargo: ${fmtMoney(f.toplam_kargo_maliyeti)}</div>
      <div class="meta-line">Reklam: ${fmtMoney(f.reklam_gideri)} | İade Zararı: -${fmtMoney(f.iade_zarari).replace(" ₺", "")} ₺</div>
      <div class="hero-kar">Net Kâr: ${fmtMoney(f.net_kar)}</div>
    `;

    const seri = r.seri || [];
    const maxVal = Math.max(1, ...seri.map((x) => Number(x.siparis || 0)));
    $("chartBars").innerHTML = seri.map((x) => {
      const h = Math.max(4, Math.round((Number(x.siparis || 0) / maxVal) * 80));
      return `<div class="bar-col"><div class="bar-fill" style="height:${h}px" title="${x.tarih}: ${x.siparis} sipariş"></div><span class="bar-lbl">${x.etiket}</span></div>`;
    }).join("");
  } catch (err) {
    setOnline(false);
    writeLog("Rapor hatası: " + err.message);
  }
}

async function loadHealth() {
  try {
    const s = await apiReq("/api/scan/status");
    setOnline(true);
    $("healthBox").textContent = JSON.stringify(s, null, 2);
  } catch (err) {
    setOnline(false);
    $("healthBox").textContent = "Hata: " + err.message;
  }
}

// Olay Bağlantıları
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

$("topRefreshBtn").addEventListener("click", () => switchTab(currentTab));
$("btnYenile").addEventListener("click", loadDashboard);

$("btnTara").addEventListener("click", async () => {
  try {
    const r = await apiReq("/api/scan/start", "POST", {});
    writeLog(r.mesaj || "Tarama başlatıldı.");
    setTimeout(loadDashboard, 1200);
  } catch (err) {
    writeLog("Tarama başlatma hatası: " + err.message);
  }
});

$("btnDurdur").addEventListener("click", async () => {
  try {
    const r = await apiReq("/api/scan/stop", "POST", {});
    writeLog(r.mesaj || "Durdurma isteği gönderildi.");
    setTimeout(loadDashboard, 1000);
  } catch (err) {
    writeLog("Durdurma hatası: " + err.message);
  }
});

document.querySelectorAll("[data-open-queue]").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentQueue = btn.dataset.openQueue;
    document.querySelectorAll("#queueChips .filter-chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.q === currentQueue);
    });
    switchTab("queues");
  });
});

$("btnGoOrders").addEventListener("click", () => switchTab("orders"));
$("btnGoReports").addEventListener("click", () => switchTab("reports"));

$("btnExcelDownload").addEventListener("click", () => {
  const key = encodeURIComponent(getCleanKey());
  const url = `${getCleanUrl()}/api/excel?key=${key}`;
  window.open(url, "_blank");
  writeLog("Excel indirme bağlantısı açıldı.");
});

document.querySelectorAll("#queueChips .filter-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    currentQueue = chip.dataset.q;
    document.querySelectorAll("#queueChips .filter-chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    loadQueue();
  });
});
$("showDoneToggle").addEventListener("change", loadQueue);

$("orderSearchBtn").addEventListener("click", loadOrders);
$("orderSearchInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") loadOrders();
});
document.querySelectorAll("#orderStatusChips .filter-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    currentOrderStatus = chip.dataset.durum;
    document.querySelectorAll("#orderStatusChips .filter-chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    loadOrders();
  });
});

document.querySelectorAll("#reportSegs .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentReportPeriod = btn.dataset.donem;
    document.querySelectorAll("#reportSegs .seg-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loadReport();
  });
});

$("saveBtn").addEventListener("click", () => {
  const k = getCleanKey();
  $("apiKeyInput").value = k;
  localStorage.setItem(STORAGE_URL, getCleanUrl());
  localStorage.setItem(STORAGE_KEY, k);
  writeLog("Ayarlar kaydedildi.");
  loadDashboard();
});
$("toggleKeyBtn").addEventListener("click", () => {
  $("apiKeyInput").type = $("apiKeyInput").type === "password" ? "text" : "password";
});
$("pingBtn").addEventListener("click", async () => {
  try {
    const r = await apiReq("/api/ping");
    setOnline(true);
    writeLog("Ping OK: " + JSON.stringify(r));
  } catch (err) {
    setOnline(false);
    writeLog("Ping hata: " + err.message);
  }
});
$("btnHealth").addEventListener("click", loadHealth);
$("btnBackup").addEventListener("click", async () => {
  try {
    const r = await apiReq("/api/backup", "POST", {});
    writeLog("Yedek: " + JSON.stringify(r));
  } catch (err) {
    writeLog("Yedek hata: " + err.message);
  }
});
$("clearLogBtn").addEventListener("click", () => { $("logBox").textContent = ""; });
$("closeModalBtn").addEventListener("click", () => $("orderModal").classList.add("hidden"));

// Başlangıç
$("baseUrlInput").value = localStorage.getItem(STORAGE_URL) || DEFAULT_URL;
$("apiKeyInput").value = localStorage.getItem(STORAGE_KEY) || "";
loadDashboard();
    
