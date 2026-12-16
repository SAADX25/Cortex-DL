// Local media catalog with drag-drop import, availability checks, pagination, and cover editing
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUpDown,
  Captions,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  FolderOpen,
  ImagePlus,
  Library,
  Loader2,
  Music2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useLang } from '../stores/useSettingsStore'
import { useUIStore } from '../stores/useUIStore'
import { useMediaLibraryStore } from '../stores/useMediaLibraryStore'
import { openSubtitleStudio } from '../stores/useSubtitleStudioStore'
import {
  canEmbedLibraryArtwork,
  canEditLibraryArtwork,
  type LibraryMediaItem,
} from '../../../Shared/mediaLibrary'
import { translations, type Translations } from '../translations'
import './MediaLibrary.css'
import LibraryThumbnail from './LibraryThumbnail'
import ArtworkProgress from './ArtworkProgress'

type LibraryCopy = Translations['library']

function formatSize(bytes: number): string {
  if (!bytes) return '0 B'
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3)
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${['B', 'KB', 'MB', 'GB'][index]}`
}

function LibraryCoverSaved({ item, t }: { item: LibraryMediaItem; t: LibraryCopy }) {
  const embedded = useMediaLibraryStore(state => !!state.artworkInfo[item.id])
  return item.artworkEmbedded ||
    (!item.artwork && canEmbedLibraryArtwork(item.filePath) && embedded) ? (
    <div className="library-cover-saved">
      <CheckCircle2 size={13} />
      {t.coverSaved}
    </div>
  ) : null
}

function LibraryCoverActions({
  item,
  t,
  busy,
}: {
  item: LibraryMediaItem
  t: LibraryCopy
  busy: boolean
}) {
  const embedded = useMediaLibraryStore(state => !!state.artworkInfo[item.id])
  const selectArtwork = useMediaLibraryStore(state => state.selectArtwork),
    removeArtwork = useMediaLibraryStore(state => state.removeArtwork)
  const embedArtwork = useMediaLibraryStore(state => state.embedArtwork)
  const hasCover = !!item.artwork || (canEmbedLibraryArtwork(item.filePath) && embedded)
  return (
    <div className="library-cover-actions">
      <button
        className="library-cover-button"
        disabled={busy}
        onClick={() => void selectArtwork(item.id)}
        title={canEmbedLibraryArtwork(item.filePath) ? t.coverHint : t.libraryCoverHint}
        aria-label={`${hasCover ? t.changeCover : t.addCover}: ${item.name}`}
      >
        <ImagePlus size={16} />
        {hasCover ? t.changeCover : t.addCover}
      </button>
      {item.artwork && !item.artworkEmbedded && canEmbedLibraryArtwork(item.filePath) && (
        <button
          className="library-cover-button library-cover-embed"
          disabled={busy || item.availability !== 'available'}
          onClick={() => void embedArtwork(item.id)}
        >
          <CheckCircle2 size={15} />
          {t.embedCover}
        </button>
      )}
      {hasCover && (
        <button
          className="library-icon-button library-cover-remove"
          disabled={busy}
          onClick={() => void removeArtwork(item.id)}
          title={canEmbedLibraryArtwork(item.filePath) ? t.removeCover : t.removeLibraryCover}
          aria-label={`${canEmbedLibraryArtwork(item.filePath) ? t.removeCover : t.removeLibraryCover}: ${item.name}`}
        >
          <X size={15} />
        </button>
      )}
    </div>
  )
}

export default function MediaLibrary() {
  const lang = useLang(),
    t = translations[lang].library,
    d = translations[lang].downloads
  const activeTab = useUIStore(state => state.activeTab)
  const playerOpen = useUIStore(state => !!state.mediaPlayerFile && !state.mediaPlayerFloating)
  const items = useMediaLibraryStore(state => state.items),
    busy = useMediaLibraryStore(state => state.busy)
  const loaded = useMediaLibraryStore(state => state.loaded),
    loading = useMediaLibraryStore(state => state.loading)
  const error = useMediaLibraryStore(state => state.error),
    imported = useMediaLibraryStore(state => state.imported)
  const refresh = useMediaLibraryStore(state => state.refresh),
    importFiles = useMediaLibraryStore(state => state.importFiles)
  const checkFiles = useMediaLibraryStore(state => state.checkFiles),
    refreshVersion = useMediaLibraryStore(state => state.refreshVersion)
  const play = useMediaLibraryStore(state => state.play),
    remove = useMediaLibraryStore(state => state.remove)
  const relocate = useMediaLibraryStore(state => state.relocate),
    dismissNotice = useMediaLibraryStore(state => state.dismissNotice)
  const importCount = useMediaLibraryStore(state => state.importCount)
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState<'all' | 'video' | 'audio'>('all')
  const [sort, setSort] = useState<'newest' | 'name' | 'played'>('newest'),
    [dragging, setDragging] = useState(false)
  const [dropError, setDropError] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('cortexdl_library_page_size'))
      return [2, 4, 8, 12].includes(saved) ? saved : 2
    } catch {
      return 2
    }
  })
  const depth = useRef(0),
    search = useRef<HTMLInputElement>(null),
    toolbar = useRef<HTMLDivElement>(null),
    list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    try {
      localStorage.setItem('cortexdl_library_page_size', String(pageSize))
    } catch (error) {
      console.warn('[Library page size]', error)
    }
  }, [pageSize])

  useEffect(() => {
    if (activeTab !== 'library') return
    const alreadyLoaded = useMediaLibraryStore.getState().loaded
    void refresh({ revalidateArtwork: !alreadyLoaded })
    let lastFocusRefresh = Date.now()
    const focus = () => {
      if (document.hidden) return
      const now = Date.now()
      if (now - lastFocusRefresh < 3000) return
      lastFocusRefresh = now
      void refresh({ revalidateArtwork: false })
    }
    window.addEventListener('focus', focus)
    document.addEventListener('visibilitychange', focus)
    return () => {
      window.removeEventListener('focus', focus)
      document.removeEventListener('visibilitychange', focus)
    }
  }, [activeTab, refresh])
  useEffect(() => {
    depth.current = 0
    setDragging(false)
    if (activeTab !== 'library' || playerOpen) return
    const keys = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && ['f', 'k'].includes(event.key.toLowerCase())) {
        event.preventDefault()
        search.current?.focus()
      } else if (event.key === 'Escape' && document.activeElement === search.current) {
        setQuery('')
        setPage(1)
        search.current?.blur()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [activeTab, playerOpen])

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(lang)
    return items
      .filter(
        item =>
          (filter === 'all' || item.kind === filter) &&
          (!needle || `${item.name} ${item.filePath}`.toLocaleLowerCase(lang).includes(needle)),
      )
      .sort((a, b) =>
        sort === 'name'
          ? a.name.localeCompare(b.name, lang, { numeric: true })
          : sort === 'played'
            ? (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0) || b.addedAt - a.addedAt
            : b.addedAt - a.addedAt,
      )
  }, [items, query, filter, sort, lang])
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize)),
    currentPage = Math.min(page, pageCount)
  const start = (currentPage - 1) * pageSize,
    pageItems = visible.slice(start, start + pageSize)
  const pageIds = JSON.stringify(pageItems.map(item => item.id))
  useEffect(() => {
    if (activeTab === 'library' && !busy && !loading)
      void checkFiles(JSON.parse(pageIds) as string[])
  }, [activeTab, busy, loading, pageIds, refreshVersion, checkFiles])
  useEffect(() => {
    setPage(previous => Math.min(previous, pageCount))
  }, [pageCount])
  const changePage = (next: number) => {
    setPage(Math.max(1, Math.min(next, pageCount)))
    const controls = toolbar.current,
      content = controls?.closest('.main-content')
    if (controls && content && list.current)
      content.scrollTo({
        top:
          content.scrollTop +
          list.current.getBoundingClientRect().top -
          content.getBoundingClientRect().top -
          controls.offsetHeight,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      })
  }
  const pagination = (
    <nav className="library-pagination bottom" aria-label={t.pages}>
      <label className="library-page-size">
        {t.perPage}
        <span className="library-select-wrap is-compact">
          <select
            value={pageSize}
            disabled={busy}
            onChange={event => {
              setPageSize(Number(event.target.value))
              setPage(1)
            }}
          >
            {[2, 4, 8, 12].map(count => (
              <option value={count} key={count}>
                {count}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="library-select-chevron" aria-hidden="true" />
        </span>
      </label>
      <span className="library-page-range">
        <b dir="ltr">
          {start + 1}–{Math.min(start + pageSize, visible.length)}
        </b>{' '}
        {t.of} {visible.length}
      </span>
      <div className="library-page-buttons">
        <button
          className="library-page-previous"
          disabled={busy || currentPage === 1}
          onClick={() => changePage(currentPage - 1)}
        >
          {lang === 'ar' ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          {t.previous}
        </button>
        <span className="library-page-number" aria-live="polite">
          {t.page} <b>{currentPage}</b> {t.of} {pageCount}
        </span>
        <button
          className="library-page-next"
          disabled={busy || currentPage === pageCount}
          onClick={() => changePage(currentPage + 1)}
        >
          {t.next}
          {lang === 'ar' ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
        </button>
      </div>
    </nav>
  )
  const counts = {
    all: items.length,
    video: items.filter(item => item.kind === 'video').length,
    audio: items.filter(item => item.kind === 'audio').length,
  }
  const reset = () => {
    setQuery('')
    setFilter('all')
    setPage(1)
  }
  const requestRemove = (item: LibraryMediaItem) => {
    useUIStore.getState().setModalConfig({
      isOpen: true,
      title: t.removeTitle,
      message: `${item.name}\n${t.removeText}`,
      confirmText: t.remove,
      cancelText: t.cancel,
      type: 'warning',
      onConfirm: () => {
        useUIStore.getState().closeModal()
        void remove(item.id)
      },
      onCancel: () => useUIStore.getState().closeModal(),
    })
  }
  const drop = (event: React.DragEvent) => {
    event.preventDefault()
    depth.current = 0
    setDragging(false)
    setDropError('')
    if (busy) return
    const files = Array.from(event.dataTransfer.files)
    if (!files.length) return
    if (files.length > 10000) {
      setDropError(t.tooMany)
      return
    }
    try {
      const paths = window.cortexDl.getDroppedMediaPaths(files)
      if (!paths.length) {
        setDropError(t.error)
        return
      }
      void importFiles(paths)
    } catch {
      setDropError(t.error)
    }
  }
  const errorText = error?.includes('MEDIA_LIBRARY_ARTWORK_RECOVERY:')
    ? `${t.coverRecoveryError} ${error.split('MEDIA_LIBRARY_ARTWORK_RECOVERY:')[1]?.trim()}`
    : error?.includes('MEDIA_LIBRARY_ARTWORK_FILE_CHANGED')
      ? t.coverChangedError
      : error?.includes('MEDIA_LIBRARY_ARTWORK_PLAYING')
        ? t.coverPlayingError
        : error?.includes('MEDIA_LIBRARY_ARTWORK_WRITE_FAILED')
          ? t.coverWriteError
          : error?.includes('MEDIA_LIBRARY_ARTWORK_INVALID')
            ? t.coverError
            : error?.includes('MEDIA_LIBRARY_READ_FAILED') ||
                error?.includes('MEDIA_LIBRARY_INVALID')
              ? t.loadError
              : error?.includes('MEDIA_LIBRARY_MISSING') ||
                  error?.includes('MEDIA_LIBRARY_UNREADABLE')
                ? t.missingError
                : error?.includes('MEDIA_LIBRARY_DUPLICATE')
                  ? t.duplicateError
                  : error?.includes('MEDIA_LIBRARY_FULL')
                    ? t.fullError
                    : t.error
  const notices = imported
    ? [
        [imported.added, t.added],
        [imported.duplicates, t.duplicates],
        [imported.rejected.length, t.rejected],
      ]
        .filter(([count]) => count)
        .map(([count, label]) => `${count} ${label}`)
        .join(' · ')
    : ''

  return (
    <section
      className={`tab-content media-library ${dragging ? 'is-dragging' : ''}`}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      aria-labelledby="library-title"
      onDragEnter={event => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        depth.current++
        setDragging(true)
      }}
      onDragOver={event => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault()
          event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
        }
      }}
      onDragLeave={event => {
        event.preventDefault()
        depth.current = Math.max(0, depth.current - 1)
        if (!depth.current) setDragging(false)
      }}
      onDrop={drop}
    >
      <header className="library-header">
        <div className="library-heading">
          <span className="library-title-emblem" aria-hidden="true">
            <Library size={18} />
          </span>
          <h2 id="library-title">{t.title}</h2>
          <span className="library-count">{items.length}</span>
        </div>
      </header>

      {(error || dropError) && (
        <div className="library-notice is-error" role="alert">
          <AlertCircle size={18} />
          <span>{dropError || errorText}</span>
          <button
            disabled={busy}
            onClick={() => {
              setDropError('')
              void refresh()
            }}
          >
            {t.retry}
          </button>
          <button
            className="library-icon-button"
            aria-label={t.dismiss}
            onClick={() => {
              setDropError('')
              dismissNotice()
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {notices && (
        <div
          className={`library-notice ${imported?.rejected.length ? 'is-warning' : ''}`}
          role="status"
        >
          <CheckCircle2 size={18} />
          <span>{notices}</span>
          <button className="library-icon-button" aria-label={t.dismiss} onClick={dismissNotice}>
            <X size={16} />
          </button>
        </div>
      )}
      {importCount !== null && (
        <div className="library-notice" role="status">
          <Loader2 size={16} className="spin" />
          <span>
            {importCount
              ? `${t.adding} ${importCount.toLocaleString(lang)} ${t.files}`
              : t.addingMedia}
          </span>
        </div>
      )}

      {!loaded && loading ? (
        <div className="library-loading" role="status">
          <Loader2 className="spin" size={24} />
          {t.loading}
        </div>
      ) : (
        <>
          {!items.length && (
            <div className="library-drop">
              <div className="library-drop-art" aria-hidden="true">
                <Film size={32} />
                <Music2 size={27} />
              </div>
              <div className="library-drop-copy">
                <h3>{t.dropTitle}</h3>
                <p>{t.dropText}</p>
                <small>{t.local}</small>
              </div>
              <button
                className="library-add"
                disabled={busy || (!loaded && (loading || !!error))}
                onClick={() => void importFiles()}
              >
                <FolderOpen size={18} />
                {t.add}
              </button>
              <span className="library-formats" dir="auto">
                {t.formats}
              </span>
            </div>
          )}
          {!!items.length && (
            <>
              <div className="library-controls" ref={toolbar}>
                <div className="library-toolbar">
                  <div className="library-search">
                    <Search size={18} />
                    <input
                      ref={search}
                      type="search"
                      value={query}
                      placeholder={t.search}
                      aria-label={t.searchLabel}
                      onChange={event => {
                        setQuery(event.target.value)
                        setPage(1)
                      }}
                    />
                    {query && (
                      <button
                        className="library-icon-button"
                        onClick={() => {
                          setQuery('')
                          setPage(1)
                        }}
                        aria-label={t.reset}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                  <span className="library-select-wrap library-sort-wrap">
                    <ArrowUpDown size={14} className="library-sort-icon" aria-hidden="true" />
                    <select
                      value={sort}
                      aria-label={t.sort}
                      onChange={event => {
                        setSort(event.target.value as typeof sort)
                        setPage(1)
                      }}
                    >
                      <option value="newest">{t.newest}</option>
                      <option value="name">{t.name}</option>
                      <option value="played">{t.played}</option>
                    </select>
                    <ChevronDown size={15} className="library-select-chevron" aria-hidden="true" />
                  </span>
                  <button
                    className="library-add library-add-icon"
                    disabled={busy || (!loaded && (loading || !!error))}
                    onClick={() => {
                      setDropError('')
                      void importFiles()
                    }}
                    title={t.add}
                    aria-label={t.add}
                  >
                    {busy ? (
                      <Loader2 size={17} className="spin" />
                    ) : (
                      <Plus size={19} strokeWidth={2.4} />
                    )}
                  </button>
                </div>
                <div className="library-filters" role="group" aria-label={t.title}>
                  {(['all', 'video', 'audio'] as const).map(kind => (
                    <button
                      key={kind}
                      aria-pressed={filter === kind}
                      className={`is-kind-${kind} ${filter === kind ? 'active' : ''}`}
                      onClick={() => {
                        setFilter(kind)
                        setPage(1)
                      }}
                    >
                      {kind === 'all' ? (
                        <Library size={15} />
                      ) : kind === 'video' ? (
                        <Film size={15} />
                      ) : (
                        <Music2 size={15} />
                      )}
                      {t[kind]}
                      <span>{counts[kind]}</span>
                    </button>
                  ))}
                </div>
              </div>
              {visible.length ? (
                <>
                  <div className="library-list" ref={list}>
                    {pageItems.map(item => (
                      <article
                        key={item.id}
                        className={`library-card ${item.kind} ${item.availability !== 'available' ? 'is-unavailable' : ''}`}
                      >
                        <LibraryThumbnail
                          item={item}
                          active={activeTab === 'library'}
                          disabled={busy}
                          playLabel={t.play}
                          onPlay={
                            item.availability === 'available' ? () => void play(item.id) : undefined
                          }
                        />
                        <div className="library-card-body">
                          <div className="library-card-details">
                            <div className="library-card-header">
                              <h3 title={item.name} dir="auto">
                                {item.name.replace(/\.[^.]+$/, '')}
                              </h3>
                              <span className="library-format">
                                {item.name.split('.').pop()?.toUpperCase()}
                              </span>
                            </div>
                            <p className="library-file-path" title={item.filePath} dir="auto">
                              {item.filePath}
                            </p>
                            <div className="library-card-meta">
                              <span className="library-size-pill" dir="ltr">
                                {formatSize(item.size)}
                              </span>
                              <LibraryCoverSaved item={item} t={t} />
                            </div>
                            {item.availability !== 'available' && (
                              <div className="library-unavailable">
                                <AlertCircle size={14} />
                                {item.availability === 'missing' ? t.missing : t.unreadable}
                              </div>
                            )}
                            <ArtworkProgress itemId={item.id} />
                          </div>
                          <div className="library-card-actions">
                            {item.availability !== 'available' && (
                              <button
                                className="library-play library-locate"
                                disabled={busy}
                                onClick={() => void relocate(item.id)}
                                aria-label={`${t.locate}: ${item.name}`}
                              >
                                <FolderOpen size={15} />
                                {t.locate}
                              </button>
                            )}
                            <button
                              className="library-icon-button library-folder"
                              disabled={busy || item.availability !== 'available'}
                              title={t.folder}
                              aria-label={`${t.folder}: ${item.name}`}
                              onClick={() =>
                                void window.cortexDl
                                  .openFolder(item.filePath)
                                  .catch(() => setDropError(t.error))
                              }
                            >
                              <FolderOpen size={17} />
                            </button>
                            <button
                              type="button"
                              className="library-subtitles-button"
                              disabled={busy || item.availability !== 'available'}
                              title={d.generateSubtitlesTitle}
                              aria-label={`${d.subtitles}: ${item.name}`}
                              onClick={() => openSubtitleStudio(item.filePath)}
                            >
                              <Captions size={15} />
                              {d.subtitles}
                            </button>
                            {canEditLibraryArtwork(item) && (
                              <LibraryCoverActions item={item} t={t} busy={busy} />
                            )}
                            <button
                              className="library-icon-button library-remove"
                              disabled={busy}
                              title={t.remove}
                              aria-label={`${t.remove}: ${item.name}`}
                              onClick={() => requestRemove(item)}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                  {pagination}
                </>
              ) : (
                <div className="library-no-results">
                  <Search size={30} />
                  <h3>{t.nothing}</h3>
                  <p>{t.nothingText}</p>
                  <button onClick={reset}>{t.reset}</button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {dragging && (
        <div className="library-drag-overlay" aria-hidden="true">
          <div className="library-drag-card">
            <span className="library-drag-icon">
              <Upload size={30} />
            </span>
            <strong>{t.dropActive}</strong>
            <span>{t.formats}</span>
          </div>
        </div>
      )}
    </section>
  )
}
