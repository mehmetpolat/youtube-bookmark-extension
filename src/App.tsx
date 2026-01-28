import { useEffect, useState } from 'react'
import './App.css'

interface Bookmark {
  url: string
  title: string
  timestamp: number
  addedAt: number
}

// New format: { [videoId]: Bookmark }
type BookmarksMap = Record<string, Bookmark>

// For display with videoId included
interface BookmarkWithId extends Bookmark {
  videoId: string
}

function formatTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function formatDate(timestamp: number): string {
  const now = new Date()
  const date = new Date(timestamp)
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays === 0) {
    return 'Today'
  } else if (diffDays === 1) {
    return 'Yesterday'
  } else if (diffDays < 7) {
    return `${diffDays} days ago`
  } else if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7)
    return `${weeks} week${weeks > 1 ? 's' : ''} ago`
  } else {
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }
}

function getThumbnailUrl(videoId: string): string {
  return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`
}

function App() {
  const [bookmarksMap, setBookmarksMap] = useState<BookmarksMap>({})
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')

  const loadBookmarks = () => {
    chrome.storage.local.get(['bookmarks'], (result) => {
      let bookmarks: BookmarksMap = (result.bookmarks as BookmarksMap) || {}

      // Convert old format (array) to new format if needed
      if (Array.isArray(result.bookmarks)) {
        const converted: BookmarksMap = {}
        result.bookmarks.forEach((b: Bookmark & { videoId?: string }) => {
          if (b.videoId) {
            converted[b.videoId] = {
              url: b.url,
              title: b.title,
              timestamp: b.timestamp,
              addedAt: b.addedAt,
            }
          }
        })
        bookmarks = converted
        chrome.storage.local.set({ bookmarks })
      }

      setBookmarksMap(bookmarks)
      setLoading(false)
    })
  }

  useEffect(() => {
    loadBookmarks()
  }, [])

  // Convert object to array and sort by date (newest first)
  const bookmarksList: BookmarkWithId[] = Object.entries(bookmarksMap)
    .map(([videoId, bookmark]) => ({ ...bookmark, videoId }))
    .sort((a, b) => b.addedAt - a.addedAt)
    .filter((bookmark) =>
      bookmark.title.toLowerCase().includes(searchQuery.toLowerCase())
    )

  const deleteBookmark = (e: React.MouseEvent, videoId: string) => {
    e.stopPropagation()
    const newBookmarks = { ...bookmarksMap }
    delete newBookmarks[videoId]
    chrome.storage.local.set({ bookmarks: newBookmarks }, () => {
      setBookmarksMap(newBookmarks)
    })
  }

  const openBookmark = (bookmark: BookmarkWithId) => {
    const url = new URL(bookmark.url)
    if (bookmark.timestamp > 0) {
      url.searchParams.set('t', Math.floor(bookmark.timestamp).toString())
    }
    window.open(url.toString(), '_self')
  }

  const clearAllBookmarks = () => {
    if (confirm('Are you sure you want to delete all bookmarks?')) {
      chrome.storage.local.set({ bookmarks: {} }, () => {
        setBookmarksMap({})
      })
    }
  }

  const totalBookmarks = Object.keys(bookmarksMap).length

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner"></div>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <div className="logo">
            <svg viewBox="0 0 24 24" fill="currentColor" className="logo-icon">
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
            <h1>YouTube Bookmarks</h1>
          </div>
          {totalBookmarks > 0 && (
            <span className="bookmark-count">{totalBookmarks} videos</span>
          )}
        </div>
        <div className="header-right">
          {totalBookmarks > 0 && (
            <>
              <div className="search-container">
                <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" />
                  <path d="M21 21l-4.35-4.35" />
                </svg>
                <input
                  type="text"
                  placeholder="Search bookmarks..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="search-input"
                />
              </div>
              <button className="clear-btn" onClick={clearAllBookmarks}>
                Clear All
              </button>
            </>
          )}
        </div>
      </header>

      <main className="main">
        {totalBookmarks === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <h2>No bookmarks yet</h2>
            <p>Watch a video on YouTube and click the "Add to Bookmark" button to save it here.</p>
          </div>
        ) : bookmarksList.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
            </div>
            <h2>No results found</h2>
            <p>Try a different search term.</p>
          </div>
        ) : (
          <div className="bookmarks-grid">
            {bookmarksList.map((bookmark) => (
              <article
                key={bookmark.videoId}
                className="bookmark-card"
                onClick={() => openBookmark(bookmark)}
              >
                <div className="card-thumbnail">
                  <img
                    src={getThumbnailUrl(bookmark.videoId)}
                    alt={bookmark.title}
                    loading="lazy"
                  />
                  <span className="timestamp-badge">{formatTime(bookmark.timestamp)}</span>
                  <div className="card-overlay">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </div>
                </div>
                <div className="card-content">
                  <h3 className="card-title">{bookmark.title}</h3>
                  <span className="card-date">{formatDate(bookmark.addedAt)}</span>
                </div>
                <button
                  className="delete-btn"
                  onClick={(e) => deleteBookmark(e, bookmark.videoId)}
                  title="Delete bookmark"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                  </svg>
                </button>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

export default App
