/*
 * Türkçeye Suikast — arka plan (service worker).
 * - Her sekmedeki işaretli kelime sayısını (tüm çerçevelerin toplamı) simgenin rozetinde gösterir.
 * - Eklenti kapalıyken ya da site kapatılmışken simgeyi soluklaştırır.
 * - Kurulumda/güncellemede açık sekmelere içerik betiğini yükler; ilk kurulumda tanıtım sayfasını açar.
 * Hiçbir veri dışarı gönderilmez.
 */
"use strict";

const BADGE_COLOR = "#c1100f";
const CONTENT_FILES = ["data/dictionary.js", "content/matcher.js", "content/content.js"];
const CONTENT_CSS = ["content/content.css"];
const ICONS_ON = { 16: "icons/icon16.png", 32: "icons/icon32.png", 48: "icons/icon48.png" };
const ICONS_OFF = { 16: "icons/off16.png", 32: "icons/off32.png", 48: "icons/off48.png" };

/** tabId -> { doc: üst çerçeve documentId, frames: Map(frameId -> { count, active }) } */
const tabs = new Map();

function badgeText(count) {
  if (!count) return "";
  return count > 999 ? "999+" : String(count);
}

async function render(tabId) {
  const record = tabs.get(tabId);
  let count = 0;
  let active = true;
  if (record) {
    for (const [frameId, info] of record.frames) {
      count += info.count;
      if (frameId === 0) active = info.active;
    }
  }
  try {
    await chrome.action.setBadgeText({ tabId, text: active ? badgeText(count) : "" });
    await chrome.action.setIcon({ tabId, path: active ? ICONS_ON : ICONS_OFF });
  } catch (error) {
    // Sekme kapanmış olabilir.
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (!message || message.type !== "count" || !sender.tab || sender.tab.id == null) return;
  const tabId = sender.tab.id;
  const frameId = sender.frameId || 0;
  let record = tabs.get(tabId);
  // Üst çerçevede yeni bir belge açıldıysa önceki sayfanın çerçevelerini unut.
  if (!record || (frameId === 0 && sender.documentId && record.doc && record.doc !== sender.documentId)) {
    record = { doc: null, frames: new Map() };
    tabs.set(tabId, record);
  }
  if (frameId === 0 && sender.documentId) record.doc = sender.documentId;
  record.frames.set(frameId, { count: Math.max(0, Number(message.count) || 0), active: message.active !== false });
  render(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // İçerik betiğinin çalışmadığı sayfalara (chrome://, mağaza) geçişte eski rozet kalmasın.
  if (changeInfo.status !== "loading") return;
  const url = changeInfo.url || (tab && tab.url) || "";
  if (!/^https?:/i.test(url)) {
    tabs.delete(tabId);
    render(tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabs.delete(tabId);
});

async function injectIntoOpenTabs() {
  let list = [];
  try {
    list = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
  } catch (error) {
    return;
  }
  await Promise.all(
    list
      .filter((tab) => tab.id != null && !tab.discarded)
      .map(async (tab) => {
        const target = { tabId: tab.id, allFrames: true };
        try {
          await chrome.scripting.insertCSS({ target, files: CONTENT_CSS });
          await chrome.scripting.executeScript({ target, files: CONTENT_FILES });
        } catch (error) {
          // Chrome Web Store, PDF görüntüleyici gibi betik yüklenemeyen sayfalar: sessizce geç.
        }
      })
  );
}

chrome.runtime.onInstalled.addListener(async (details) => {
  try {
    await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
    if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: "#ffffff" });
  } catch (error) {
    /* eski sürümler */
  }
  if (details.reason === "install") {
    const defaults = await chrome.storage.local.get(["enabled", "hover"]);
    const missing = {};
    if (defaults.enabled === undefined) missing.enabled = true;
    if (defaults.hover === undefined) missing.hover = true;
    if (Object.keys(missing).length) await chrome.storage.local.set(missing);
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome/welcome.html") });
  }
  if (details.reason === "install" || details.reason === "update") await injectIntoOpenTabs();
});

chrome.runtime.onStartup.addListener(async () => {
  try {
    await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
    if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: "#ffffff" });
    const { enabled } = await chrome.storage.local.get("enabled");
    await chrome.action.setIcon({ path: enabled === false ? ICONS_OFF : ICONS_ON });
  } catch (error) {
    /* yok say */
  }
});

// Genel aç/kapat değişince tüm sekmelerin simgesi güncellensin (içerik betikleri de yeni sayıyı yollar).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.enabled) return;
  const on = changes.enabled.newValue !== false;
  chrome.action.setIcon({ path: on ? ICONS_ON : ICONS_OFF }).catch(() => {});
});
