// Extension ikonuna tıklandığında yeni sekmede aç
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
});
