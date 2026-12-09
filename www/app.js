window.addEventListener("error", function (ev) {
  try {
    var box = document.getElementById("logBox");
    if (box) {
      box.textContent = "[HATA] " + (ev.message || "bilinmeyen") + "\n" + box.textContent;
    }
  } catch (_) {}
});

var DEFAULT_URL = "http://100.88.159.32:8787";
var EMBEDDED_API_KEY = "vlna5nzN5gbrzqOcIkRgZpFta33ymfxi";
var STORAGE_URL = "titan_panel_url";
var STORAGE_KEY = "titan_panel_api_key";

function $(id) {
  return document.getElementById(id);
}

var currentTab = "panel";
var currentQueue = "yola";
var currentOrderStatus = "";
var currentReportPeriod = "bugun";
var dashboardCache = null;
var recognition = null;
var isListening = false;

function writeLog(msg) {
  var el = $("logBox");
  if (!el) return;
  var t = new Date().toLocaleTimeString("tr-TR");
  el.textContent = "[" + t + "] " + msg + "\n" + el.textContent;
}

function setOnline(ok) {
  var b = $("statusBadge");
  if (!b) return;
  b.textContent = ok ? "BAĞLI" : "BAĞLANTI YOK";
  b.className = "badge " + (ok ? "online" : "offline");
}

function getCleanUrl() {
  var inp = $("baseUrlInput");
  var raw = inp && inp.value ? inp.value : localStorage.getItem(STORAGE_URL) || DEFAULT_URL;
  return String(raw).trim().replace(/\/+$/, "");
}

function getCleanKey() {
  var inp = $("apiKeyInput");
  var raw =
    inp && inp.value
      ? inp.value
      : localStorage.getItem(STORAGE_KEY) || EMBEDDED_API_KEY || "";
  return String(raw).replace(/[^\x20-\x7E]/g, "").trim();
}

function apiReq(path, method, body) {
  if (!method) method = "GET";
  var headers = { "Content-Type": "application/json" };
  var key = getCleanKey();
  if (key) headers["X-API-Key"] = key;

  var opts = { method: method, headers: headers };
  if (body) opts.body = JSON.stringify(body);

  return fetch(getCleanUrl() + path, opts).then(function (res) {
    return res.text().then(function (txt) {
      var parsed = txt;
      try {
        parsed = JSON.parse(txt);
      } catch (_) {}
      if (!res.ok) {
        throw new Error(
          "HTTP " + res.status + ": " + (typeof parsed === "string" ? parsed : JSON.stringify(parsed))
        );
      }
      return parsed;
    });
  });
}

function fmtMoney(n) {
  var num = Number(n || 0);
  return num.toFixed(2) + " ₺";
}

function switchTab(tabName) {
  if (!tabName) return;
  currentTab = tabName;

  var views = document.querySelectorAll(".tab-view");
  for (var i = 0; i < views.length; i++) {
    views[i].classList.remove("active");
    views[i].style.display = "none";
  }

  var navs = document.querySelectorAll(".nav-item");
  for (var j = 0; j < navs.length; j++) {
    navs[j].classList.remove("active");
  }

  var targetView = $("tab-" + tabName);
  var targetNav = document.querySelector('.nav-item[data-tab="' + tabName + '"]');
  if (targetView) {
    targetView.classList.add("active");
    targetView.style.display = "block";
  }
  if (targetNav) targetNav.classList.add("active");

  try {
    window.scrollTo(0, 0);
  } catch (_) {}

  if (tabName === "panel") loadDashboard();
  else if (tabName === "queues") loadQueue();
  else if (tabName === "orders") loadOrders();
  else if (tabName === "reports") loadReport();
  else if (tabName === "settings") {
    if ($("baseUrlInput") && !$("baseUrlInput").value) {
      $("baseUrlInput").value = localStorage.getItem(STORAGE_URL) || DEFAULT_URL;
    }
    if ($("apiKeyInput") && !$("apiKeyInput").value) {
      $("apiKeyInput").value = localStorage.getItem(STORAGE_KEY) || EMBEDDED_API_KEY || "";
    }
    loadHealth();
  }
}

window.switchTab = switchTab;

function loadDashboard() {
  apiReq("/api/dashboard")
    .then(function (d) {
      dashboardCache = d;
      setOnline(true);

      var running = !!(d.saglik && d.saglik.tarama_calisiyor);
      var chip = $("scanChip");
      if (chip) {
        chip.textContent = running ? "TARAMA SÜRÜYOR" : "BOŞTA";
        chip.className = "chip" + (running ? " running" : "");
      }

      if ($("dashBugunSiparis")) {
        $("dashBugunSiparis").textContent = d.bugun && d.bugun.sayac ? d.bugun.sayac.toplam : 0;
      }
      var kar = Number(d.bugun && d.bugun.net_kar ? d.bugun.net_kar : 0);
      if ($("dashBugunKar")) {
        $("dashBugunKar").textContent = fmtMoney(kar);
        $("dashBugunKar").style.color = kar >= 0 ? "#34d399" : "#f87171";
      }

      var seri = d.seri || [];
      var sparkChars = "▁▂▃▄▅▆▇█";
      var maxS = 0;
      for (var i = 0; i < seri.length; i++) {
        var v = Number(seri[i].siparis || 0);
        if (v > maxS) maxS = v;
      }
      var last7 = seri.slice(-7);
      var sum7 = 0;
      var sp = "";
      for (var k = 0; k < last7.length; k++) {
        var sv = Number(last7[k].siparis || 0);
        sum7 += sv;
        if (maxS > 0) {
          var idx = Math.min(7, Math.round((sv / maxS) * 7));
          sp += sparkChars.charAt(idx);
        } else {
          sp += "▁";
        }
      }
      if ($("dashSpark")) $("dashSpark").textContent = sp || "▁▁▁▁▁▁▁";
      if ($("dashHaftaTop")) $("dashHaftaTop").textContent = String(sum7);

      if ($("dashHedefTarih")) $("dashHedefTarih").textContent = d.hedef_tarih || "02.09.2026";
      var s = d.sayilar || {};
      if ($("stToplam")) $("stToplam").textContent = s.toplam != null ? s.toplam : 0;
      if ($("stTeslim")) $("stTeslim").textContent = s.teslim != null ? s.teslim : 0;
      if ($("stIptal")) $("stIptal").textContent = s.iptal != null ? s.iptal : 0;
      if ($("stIade")) $("stIade").textContent = s.iade != null ? s.iade : 0;

      var q = d.kuyruk || {};
      if ($("qYola")) $("qYola").textContent = q.yola != null ? q.yola : 0;
      if ($("qSorunlu")) $("qSorunlu").textContent = q.sorunlu != null ? q.sorunlu : 0;
      if ($("qKoy")) $("qKoy").textContent = q.koy != null ? q.koy : 0;
      if ($("qRisk")) $("qRisk").textContent = q.iade_risk != null ? q.iade_risk : 0;
      if ($("qTeslim")) $("qTeslim").textContent = q.teslim != null ? q.teslim : 0;
      if ($("qIade")) $("qIade").textContent = q.iade != null ? q.iade : "—";

      if ($("dashLastScan")) {
        $("dashLastScan").textContent =
          "▶ Son tarama: " + (d.saglik && d.saglik.son_basarili_tarama ? d.saglik.son_basarili_tarama : "-");
      }

      apiReq("/api/settings")
        .then(function (st) {
          var gunler = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
          if ($("dashSchedule")) {
            $("dashSchedule").textContent =
              "▶ Sabah: " +
              (st.sabah_saat || "-") +
              " | Excel: " +
              gunler[(st.excel_gun != null ? st.excel_gun : 6) % 7] +
              " " +
              (st.excel_saat || "") +
              " | Yedek: " +
              (d.saglik && d.saglik.yedek_son_zaman ? d.saglik.yedek_son_zaman : "-");
          }
        })
        .catch(function () {});
    })
    .catch(function (err) {
      setOnline(false);
      writeLog("Panel hatası: " + err.message);
    });
}

function speakText(text) {
  if (!("speechSynthesis" in window) || !text) return;
  window.speechSynthesis.cancel();
  var utter = new SpeechSynthesisUtterance(text);
  utter.lang = "tr-TR";
  utter.rate = 1.03;
  utter.onstart = function () {
    if ($("voiceStatusText")) $("voiceStatusText").textContent = "KONUŞUYOR";
  };
  utter.onend = function () {
    if ($("voiceStatusText")) $("voiceStatusText").textContent = isListening ? "DİNLİYOR" : "HAZIR";
  };
  utter.onerror = function () {
    if ($("voiceStatusText")) $("voiceStatusText").textContent = "HAZIR";
  };
  window.speechSynthesis.speak(utter);
}

function stopSpeaking() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if ($("voiceStatusText")) $("voiceStatusText").textContent = isListening ? "DİNLİYOR" : "HAZIR";
}

function buildSummarySpeech() {
  var d = dashboardCache;
  if (!d) return "Henüz canlı panel verisi çekilmedi kral. Ayarlardan API anahtarını kontrol et.";
  var siparis = d.bugun && d.bugun.sayac ? d.bugun.sayac.toplam : 0;
  var kar = Number(d.bugun && d.bugun.net_kar ? d.bugun.net_kar : 0).toFixed(0);
  var sorunlu = d.kuyruk && d.kuyruk.sorunlu != null ? d.kuyruk.sorunlu : 0;
  var yola = d.kuyruk && d.kuyruk.yola != null ? d.kuyruk.yola : 0;
  var risk = d.kuyruk && d.kuyruk.iade_risk != null ? d.kuyruk.iade_risk : 0;
  return (
    "Bugün " +
    siparis +
    " sipariş var, net kâr " +
    kar +
    " lira. Yola çıkan " +
    yola +
    ", sorunlu " +
    sorunlu +
    ", iade riski " +
    risk +
    " kayıt bekliyor."
  );
}

function handleVoiceCommand(rawCmd) {
  var text = String(rawCmd || "").trim();
  if (!text) return;
  var low = text.toLowerCase();
  if ($("voiceReplyBox")) $("voiceReplyBox").textContent = 'Sen: "' + text + '" — İşleniyor...';
  writeLog("Sesli/AI komut: " + text);

  apiReq("/api/ai/voice", "POST", { komut: text })
    .then(function (aiRes) {
      var reply = aiRes && (aiRes.cevap || aiRes.reply || aiRes.mesaj);
      if (reply) {
        if ($("voiceReplyBox")) $("voiceReplyBox").textContent = reply;
        speakText(reply);
        if (aiRes.refresh) loadDashboard();
        return;
      }
      throw new Error("no_ai_reply");
    })
    .catch(function () {
      var reply = "";
      var p = Promise.resolve();

      if (low.indexOf("tara") !== -1 && (low.indexOf("başlat") !== -1 || low.indexOf("çalıştır") !== -1 || low.indexOf("run") !== -1)) {
        p = apiReq("/api/scan/start", "POST", {}).then(function (r) {
          reply = (r && r.mesaj) || "Tarama başlatıldı kral.";
          setTimeout(loadDashboard, 1200);
        });
      } else if (low.indexOf("durdur") !== -1 || low.indexOf("beklet") !== -1) {
        p = apiReq("/api/scan/stop", "POST", {}).then(function (r) {
          reply = (r && r.mesaj) || "Tarama durduruldu kral.";
          setTimeout(loadDashboard, 1000);
        });
      } else if (low.indexOf("yenile") !== -1 || low.indexOf("güncelle") !== -1) {
        loadDashboard();
        reply = "Panel verileri güncellendi.";
      } else if (low.indexOf("yedek") !== -1) {
        p = apiReq("/api/backup", "POST", {}).then(function () {
          reply = "Veritabanı yedeği alındı kral.";
        });
      } else if (low.indexOf("sorunlu") !== -1) {
        currentQueue = "sorunlu";
        switchTab("queues");
        reply = "Sorunlu siparişler kuyruğu açıldı.";
      } else if (low.indexOf("yola") !== -1) {
        currentQueue = "yola";
        switchTab("queues");
        reply = "Yola çıkan siparişler açıldı.";
      } else if (low.indexOf("risk") !== -1) {
        currentQueue = "iade_risk";
        switchTab("queues");
        reply = "İade riski kuyruğu açıldı.";
      } else if (low.indexOf("rapor") !== -1) {
        switchTab("reports");
        reply = "Raporlar sekmesi açıldı.";
      } else if (low.indexOf("sipariş") !== -1) {
        switchTab("orders");
        reply = "Siparişler ekranı açıldı.";
      } else {
        reply = buildSummarySpeech();
      }

      p.catch(function (err) {
        reply = "Bağlantı veya yetki hatası oluştu kral.";
        writeLog("Komut hatası: " + err.message);
      }).then(function () {
        if ($("voiceReplyBox")) $("voiceReplyBox").textContent = reply;
        speakText(reply);
      });
    });
}

function startVoiceRecognition() {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    var msg = "Bu WebView ses tanımayı desteklemiyor; alttaki kutudan komut yazabilirsin.";
    if ($("voiceReplyBox")) $("voiceReplyBox").textContent = msg;
    writeLog(msg);
    return;
  }

  if (isListening && recognition) {
    recognition.stop();
    return;
  }

  recognition = new SR();
  recognition.lang = "tr-TR";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = function () {
    isListening = true;
    if ($("voiceStatusText")) {
      $("voiceStatusText").textContent = "DİNLİYOR";
      $("voiceStatusText").classList.add("listening");
    }
    if ($("btnVoiceListen")) $("btnVoiceListen").textContent = "⏹ BİTİR";
  };

  recognition.onresult = function (event) {
    var transcript = event.results[0][0].transcript;
    if ($("voiceCmdInput")) $("voiceCmdInput").value = transcript;
    handleVoiceCommand(transcript);
  };

  recognition.onerror = function (e) {
    writeLog("Mikrofon hatası: " + (e.error || "bilinmeyen"));
    if ($("voiceReplyBox")) {
      $("voiceReplyBox").textContent = "Mikrofon izni veya ses algılanamadı; alttan yazabilirsin.";
    }
  };

  recognition.onend = function () {
    isListening = false;
    if ($("voiceStatusText")) {
      $("voiceStatusText").textContent = "HAZIR";
      $("voiceStatusText").classList.remove("listening");
    }
    if ($("btnVoiceListen")) $("btnVoiceListen").textContent = "🎙️ DİNLE";
  };

  recognition.start();
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      function () {
        writeLog("Hazır mesaj panoya kopyalandı.");
      },
      function () {
        fallbackCopy(text);
      }
    );
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  var ta = document.createElement("textarea");
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
  writeLog("Hazır mesaj kopyalandı.");
}

function loadQueue() {
  var showDone = $("showDoneToggle") ? $("showDoneToggle").checked : false;
  if ($("queueSummary")) $("queueSummary").textContent = "Yükleniyor...";
  if ($("queueList")) $("queueList").innerHTML = "";
  apiReq("/api/queue/" + currentQueue)
    .then(function (data) {
      setOnline(true);
      var rawList = data.liste || [];
      var items = [];
      for (var i = 0; i < rawList.length; i++) {
        if (showDone || !rawList[i].yapildi) items.push(rawList[i]);
      }
      if ($("queueSummary")) {
        $("queueSummary").textContent =
          "Bekleyen: " + data.bekleyen + " / Toplam: " + data.toplam + " (Gösterilen: " + items.length + ")";
      }
      if (!items.length) {
        if ($("queueList")) {
          $("queueList").innerHTML =
            '<div class="card"><div class="muted-sm">Bu kategoride gösterilecek kayıt yok.</div></div>';
        }
        return;
      }
      if ($("queueList")) {
        var html = "";
        for (var j = 0; j < items.length; j++) {
          var it = items[j];
          var canMark = currentQueue === "yola" || currentQueue === "sorunlu" || currentQueue === "teslim";
          var markBtn = canMark
            ? it.yapildi
              ? '<button class="btn btn-ghost" onclick="queueAction(\'' +
                currentQueue +
                "','" +
                it.siparis_no +
                "','undo')\">↩ Geri Al</button>"
              : '<button class="btn btn-ok" onclick="queueAction(\'' +
                currentQueue +
                "','" +
                it.siparis_no +
                "','mark')\">✓ İşaretle</button>"
            : "";
          var waBtn = it.whatsapp_url
            ? '<a class="btn btn-primary" href="' + it.whatsapp_url + '" target="_blank" rel="noopener">WhatsApp</a>'
            : "";
          html +=
            '<div class="item-card ' +
            (it.yapildi ? "done" : "") +
            '">' +
            '<div class="item-head" onclick="openOrderModal(\'' +
            it.siparis_no +
            "')\">" +
            "<div>" +
            '<div class="item-title">#' +
            it.siparis_no +
            " · " +
            (it.alici || "") +
            "</div>" +
            '<div class="item-sub">' +
            (it.telefon || "-") +
            " · KP: " +
            (it.takip || "Yok") +
            " · " +
            (it.bekleme_gun || 0) +
            "g</div>" +
            "</div>" +
            '<span class="chip">' +
            (it.durum || "") +
            "</span>" +
            "</div>" +
            '<div class="msg-preview">' +
            (it.mesaj || "") +
            "</div>" +
            '<div class="row">' +
            '<button class="btn btn-secondary" onclick="copyText(' +
            JSON.stringify(it.mesaj || "") +
            ')">Kopyala</button>' +
            waBtn +
            markBtn +
            "</div>" +
            "</div>";
        }
        $("queueList").innerHTML = html;
      }
    })
    .catch(function (err) {
      setOnline(false);
      if ($("queueSummary")) $("queueSummary").textContent = "Hata oluştu";
      writeLog("Kuyruk hatası: " + err.message);
    });
}

window.queueAction = function (tip, no, islem) {
  apiReq("/api/queue/" + tip + "/" + no + "/" + islem, "POST")
    .then(function () {
      writeLog("#" + no + " (" + tip + ") -> " + islem);
      loadQueue();
      loadDashboard();
    })
    .catch(function (err) {
      writeLog("İşlem hatası: " + err.message);
    });
};

function loadOrders() {
  var q = encodeURIComponent($("orderSearchInput") ? $("orderSearchInput").value.trim() : "");
  var durum = encodeURIComponent(currentOrderStatus);
  if ($("ordersList")) {
    $("ordersList").innerHTML = '<div class="card"><div class="muted-sm">Siparişler yükleniyor...</div></div>';
  }
  apiReq("/api/orders?q=" + q + "&durum=" + durum + "&limit=50")
    .then(function (data) {
      setOnline(true);
      var list = data.liste || [];
      if (!list.length) {
        if ($("ordersList")) {
          $("ordersList").innerHTML = '<div class="card"><div class="muted-sm">Kayıt bulunamadı.</div></div>';
        }
        return;
      }
      if ($("ordersList")) {
        var html = "";
        for (var i = 0; i < list.length; i++) {
          var o = list[i];
          html +=
            '<div class="item-card" onclick="openOrderModal(\'' +
            o.siparis_no +
            "')\">" +
            '<div class="item-head">' +
            "<div>" +
            '<div class="item-title">#' +
            o.siparis_no +
            " · " +
            (o.alici || "") +
            "</div>" +
            '<div class="item-sub">' +
            (o.tarih || "-") +
            " · " +
            (o.telefon || "-") +
            " · KP: " +
            (o.takip || "Yok") +
            "</div>" +
            "</div>" +
            '<span class="chip">' +
            (o.durum || "") +
            "</span>" +
            "</div>" +
            '<div class="item-sub">Ödeme: ' +
            fmtMoney(o.odeme) +
            " | Kâr: " +
            fmtMoney(o.kar) +
            "</div>" +
            "</div>";
        }
        $("ordersList").innerHTML = html;
      }
    })
    .catch(function (err) {
      setOnline(false);
      writeLog("Sipariş listesi hatası: " + err.message);
    });
}

window.openOrderModal = function (no) {
  if ($("modalTitle")) $("modalTitle").textContent = "Sipariş #" + no;
  if ($("modalBody")) $("modalBody").innerHTML = '<div class="muted-sm">Detay yükleniyor...</div>';
  if ($("orderModal")) $("orderModal").classList.remove("hidden");

  apiReq("/api/orders/" + no)
    .then(function (d) {
      var riskTxt = d.risk && d.risk.length ? "🚨 Risk: " + d.risk.join(", ") : "✅ Geçmiş temiz";
      var gecmisArr = [];
      for (var i = 0; i < (d.gecmis || []).length; i++) {
        var g = d.gecmis[i];
        gecmisArr.push("• " + g.degisiklik_tarihi + ": " + g.onceki_durum + " → " + g.yeni_durum);
      }
      var gecmisTxt = gecmisArr.length ? gecmisArr.join("\n") : "Kayıt yok";
      if ($("modalBody")) {
        $("modalBody").innerHTML =
          "<div><strong>Alıcı:</strong> " +
          (d.alici || "") +
          " (" +
          (d.telefon || "-") +
          ")</div>" +
          "<div><strong>Ürün:</strong> " +
          (d.urun || "-") +
          "</div>" +
          "<div><strong>Durum:</strong> " +
          (d.durum || "") +
          " (" +
          (d.guncel_durum || "") +
          " / " +
          (d.kargo_durumu || "") +
          ")</div>" +
         
