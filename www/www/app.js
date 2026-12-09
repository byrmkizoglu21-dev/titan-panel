const DEFAULT_URL = "http://100.88.159.32:8787";
const STORAGE_URL = "titan_panel_url";
const STORAGE_KEY = "titan_panel_api_key";

const baseUrlInput = document.getElementById("baseUrlInput");
const apiKeyInput = document.getElementById("apiKeyInput");
const statusBadge = document.getElementById("statusBadge");
const logBox = document.getElementById("logBox");

function writeLog(msg) {
  const time = new Date().toLocaleTimeString("tr-TR");
  logBox.textContent = `[${time}] ${msg}\n` + logBox.textContent;
}

function setOnline(ok) {
  statusBadge.textContent = ok ? "Bağlı" : "Bağlantı yok";
  statusBadge.className = "badge " + (ok ? "online" : "offline");
}

function getCleanUrl() {
  return (baseUrlInput.value || DEFAULT_URL).trim().replace(/\/+$/, "");
}

function getCleanKey() {
  return (apiKeyInput.value || "").replace(/[^\x20-\x7E]/g, "").trim();
}

function getHeaders() {
  const key = getCleanKey();
  const headers = { "Content-Type": "application/json" };
  if (key) {
    headers["X-API-Key"] = key;
  }
  return headers;
}

async function apiRequest(path, method = "GET", body = null) {
  const url = `${getCleanUrl()}${path}`;
  const opts = { method, headers: getHeaders() };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(url, opts);
  const text = await res.text();
  let parsed = text;
  try {
    parsed = JSON.parse(text);
  } catch (_) {}

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`);
  }
  return parsed;
}

function loadSettings() {
  baseUrlInput.value = localStorage.getItem(STORAGE_URL) || DEFAULT_URL;
  const savedKey = localStorage.getItem(STORAGE_KEY) || "";
  apiKeyInput.value = savedKey;
}

document.getElementById("saveBtn").addEventListener("click", () => {
  const cleanKey = getCleanKey();
  apiKeyInput.value = cleanKey;
  localStorage.setItem(STORAGE_URL, getCleanUrl());
  localStorage.setItem(STORAGE_KEY, cleanKey);
  writeLog(`Ayarlar kaydedildi -> ${getCleanUrl()}`);
});

document.getElementById("toggleKeyBtn").addEventListener("click", () => {
  apiKeyInput.type = apiKeyInput.type === "password" ? "text" : "password";
});

document.getElementById("pingBtn").addEventListener("click", async () => {
  try {
    writeLog("Ping gönderiliyor...");
    const data = await apiRequest("/api/ping");
    setOnline(true);
    writeLog("Ping başarılı: " + JSON.stringify(data));
  } catch (err) {
    setOnline(false);
    writeLog("Ping hatası: " + err.message);
  }
});

document.getElementById("statusBtn").addEventListener("click", async () => {
  try {
    writeLog("Durum alınıyor...");
    const data = await apiRequest("/api/scan/status");
    setOnline(true);
    writeLog("Durum: " + JSON.stringify(data));
  } catch (err) {
    writeLog("Durum hatası: " + err.message);
  }
});

document.getElementById("runBtn").addEventListener("click", async () => {
  try {
    writeLog("Tarama başlatılıyor...");
    const data = await apiRequest("/api/scan/start", "POST", {});
    setOnline(true);
    writeLog("Yanıt: " + JSON.stringify(data));
  } catch (err) {
    writeLog("Komut hatası: " + err.message);
  }
});

document.getElementById("clearLogBtn").addEventListener("click", () => {
  logBox.textContent = "";
});

loadSettings();
                          
