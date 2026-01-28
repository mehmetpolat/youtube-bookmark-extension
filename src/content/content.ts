// Content script that adds a bookmark button to YouTube video pages

interface Bookmark {
  url: string;
  title: string;
  timestamp: number;
  addedAt: number;
}

// Bookmarks are now stored as { [videoId]: Bookmark }
type BookmarksMap = Record<string, Bookmark>;

const BUTTON_ID = 'yt-bookmark-btn';
let isInjecting = false;
let lastVideoId = '';
let observer: MutationObserver | null = null;

// Check if extension context is still valid
function isContextValid(): boolean {
  try {
    return !!chrome.runtime?.id;
  } catch {
    return false;
  }
}

// Safe chrome.storage.local.get wrapper
function safeStorageGet(callback: (bookmarks: BookmarksMap) => void) {
  if (!isContextValid()) {
    cleanup();
    return;
  }
  try {
    chrome.storage.local.get(['bookmarks'], (result) => {
      if (chrome.runtime.lastError) {
        console.log('Storage error:', chrome.runtime.lastError);
        return;
      }
      // Convert old format (array) to new format if needed
      let bookmarks: BookmarksMap = (result.bookmarks as BookmarksMap) || {};
      if (Array.isArray(result.bookmarks)) {
        const converted: BookmarksMap = {};
        result.bookmarks.forEach((b: Bookmark & { videoId?: string }) => {
          if (b.videoId) {
            converted[b.videoId] = {
              url: b.url,
              title: b.title,
              timestamp: b.timestamp,
              addedAt: b.addedAt,
            };
          }
        });
        bookmarks = converted;
        // Save in new format
        chrome.storage.local.set({ bookmarks });
      }
      callback(bookmarks);
    });
  } catch {
    cleanup();
  }
}

// Safe chrome.storage.local.set wrapper
function safeStorageSet(bookmarks: BookmarksMap, callback?: () => void) {
  if (!isContextValid()) {
    cleanup();
    return;
  }
  try {
    chrome.storage.local.set({ bookmarks }, () => {
      if (chrome.runtime.lastError) {
        console.log('Storage error:', chrome.runtime.lastError);
        return;
      }
      callback?.();
    });
  } catch {
    cleanup();
  }
}

function removeExistingButton() {
  const existing = document.getElementById(BUTTON_ID);
  if (existing) {
    existing.remove();
  }
}

function cleanup() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  removeExistingButton();
}

function createBookmarkButton(isBookmarked: boolean): HTMLButtonElement {
  const button = document.createElement('button');
  button.id = BUTTON_ID;
  updateButtonState(button, isBookmarked);
  button.addEventListener('click', handleBookmarkClick);
  return button;
}

function updateButtonState(button: HTMLButtonElement, isBookmarked: boolean) {
  button.dataset.bookmarked = isBookmarked ? 'true' : 'false';

  if (isBookmarked) {
    button.textContent = 'Remove Bookmark';
    button.style.cssText = `
      background-color: #606060;
      color: white;
      border: none;
      padding: 10px 16px;
      font-size: 14px;
      font-weight: 500;
      border-radius: 18px;
      cursor: pointer;
      margin-right: 8px;
      font-family: "Roboto", "Arial", sans-serif;
      transition: background-color 0.2s;
    `;
    button.onmouseenter = () => { button.style.backgroundColor = '#484848'; };
    button.onmouseleave = () => { button.style.backgroundColor = '#606060'; };
  } else {
    button.textContent = 'Add to Bookmark';
    button.style.cssText = `
      background-color: #cc0000;
      color: white;
      border: none;
      padding: 10px 16px;
      font-size: 14px;
      font-weight: 500;
      border-radius: 18px;
      cursor: pointer;
      margin-right: 8px;
      font-family: "Roboto", "Arial", sans-serif;
      transition: background-color 0.2s;
    `;
    button.onmouseenter = () => { button.style.backgroundColor = '#aa0000'; };
    button.onmouseleave = () => { button.style.backgroundColor = '#cc0000'; };
  }
}

function getVideoId(): string {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('v') || '';
}

function handleBookmarkClick() {
  if (!isContextValid()) return;

  const button = document.getElementById(BUTTON_ID) as HTMLButtonElement | null;
  if (!button) return;

  const isBookmarked = button.dataset.bookmarked === 'true';
  const videoId = getVideoId();
  if (!videoId) return;

  if (isBookmarked) {
    // Remove from bookmarks
    safeStorageGet((bookmarks) => {
      delete bookmarks[videoId];
      safeStorageSet(bookmarks, () => {
        updateButtonState(button, false);
        showNotification('Bookmark removed!');
      });
    });
  } else {
    // Add to bookmarks
    const videoUrl = window.location.href;
    const videoTitle = document.querySelector('h1.ytd-video-primary-info-renderer yt-formatted-string, h1.ytd-watch-metadata yt-formatted-string')?.textContent || document.title;
    const video = document.querySelector('video') as HTMLVideoElement | null;
    const currentTime = video?.currentTime || 0;

    const bookmark: Bookmark = {
      url: videoUrl,
      title: videoTitle,
      timestamp: currentTime,
      addedAt: Date.now(),
    };

    safeStorageGet((bookmarks) => {
      bookmarks[videoId] = bookmark;
      safeStorageSet(bookmarks, () => {
        updateButtonState(button, true);
        showNotification('Bookmark added!');
      });
    });
  }
}

function showNotification(message: string) {
  const notification = document.createElement('div');
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background-color: #0f0f0f;
    color: white;
    padding: 12px 24px;
    border-radius: 8px;
    font-family: "Roboto", "Arial", sans-serif;
    font-size: 14px;
    z-index: 9999;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  `;
  document.body.appendChild(notification);
  setTimeout(() => notification.remove(), 2000);
}

function injectButton() {
  if (!isContextValid()) {
    cleanup();
    return;
  }

  if (isInjecting) return;

  const videoId = getVideoId();
  if (!videoId) return;

  // Remove old button if video changed
  if (videoId !== lastVideoId) {
    removeExistingButton();
    lastVideoId = videoId;
  }

  // If button already exists, just update its state
  const existingButton = document.getElementById(BUTTON_ID) as HTMLButtonElement | null;
  if (existingButton) {
    safeStorageGet((bookmarks) => {
      const isBookmarked = !!bookmarks[videoId]; // O(1) lookup
      updateButtonState(existingButton, isBookmarked);
    });
    return;
  }

  const actionsContainer = document.querySelector('#top-level-buttons-computed');
  if (!actionsContainer) return;

  isInjecting = true;

  safeStorageGet((bookmarks) => {
    if (document.getElementById(BUTTON_ID)) {
      isInjecting = false;
      return;
    }

    const isBookmarked = !!bookmarks[videoId]; // O(1) lookup
    const button = createBookmarkButton(isBookmarked);
    actionsContainer.insertBefore(button, actionsContainer.firstChild);
    isInjecting = false;
  });
}

// Debounce
function debounce(fn: () => void, delay: number) {
  let timeoutId: number | undefined;
  return () => {
    clearTimeout(timeoutId);
    timeoutId = window.setTimeout(fn, delay);
  };
}

const debouncedInject = debounce(injectButton, 500);

function observePageChanges() {
  if (!isContextValid()) return;

  setTimeout(injectButton, 1000);

  let lastUrl = location.href;

  observer = new MutationObserver(() => {
    if (!isContextValid()) {
      cleanup();
      return;
    }

    if (window.location.pathname !== '/watch') return;

    if (location.href !== lastUrl) {
      lastUrl = location.href;
      removeExistingButton();
      setTimeout(injectButton, 1000);
    } else {
      if (!document.getElementById(BUTTON_ID)) {
        debouncedInject();
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

// Initialize
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', observePageChanges);
} else {
  observePageChanges();
}
