import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { byDate, feedId, savedFeeds, type Article, type Feed, type FeedResult } from './feeds'

export interface FeedState {
  status: 'idle' | 'loading' | 'ok' | 'error'
  /** The articles of the last successful read, kept while a refresh runs or fails. */
  result: (FeedResult & { fetchedAt: number }) | null
  /** `key` or `key:value` from the backend. */
  error: string
  /** The URL and rules the state belongs to; a changed feed is read again. */
  source: string
}
export interface NewsArticle extends Article { feedId: string; feedName: string; key: string }

/**
 * What the sidebar lists: everything (`[]`), or feeds and groups as `feed:<id>` / `group:<name>` keys. Shift- or
 * ⌘-click adds or removes one key; a plain click shows only that one.
 */
export type Selection = readonly string[]

/** What the page's Sources editor shows: a feed (`feed` its id), a new feed for `group` (`feed` is `'new'`) or nothing chosen (`''`). */
export interface SourcesState { feed: string; group: string }

export interface NewsStore {
  feeds(): Feed[]
  state(id: string): FeedState
  /** The articles of the selected (or every enabled) feed, newest first. */
  articles(selection: Selection): NewsArticle[]
  /** Reads every enabled feed that is not fresh; `force` reads them again. */
  refresh(force?: boolean): Promise<void>
  /** Reads one feed again. */
  reload(id: string): Promise<void>
  busy(): boolean
  selection(): Selection
  select(selection: Selection): void
  /** The tags chosen in the sidebar or on the page: an article shows when it has any of them. Reset by `select`. */
  tags(): readonly string[]
  setTags(tags: readonly string[]): void
  subscribe(listener: () => void): () => void
  /** Saves the feeds in this order. */
  save(feeds: Feed[]): Promise<void>
  add(feed: Omit<Feed, 'id'>): Promise<Feed>
  update(id: string, patch: Partial<Omit<Feed, 'id'>>): Promise<void>
  remove(id: string): Promise<void>
  /** Every folder in its order: the saved `folders` (kept when empty) and then the groups of feeds that are not in it. */
  folders(): string[]
  addFolder(name: string): Promise<void>
  /** Renames a folder and moves its feeds along. */
  renameFolder(from: string, to: string): Promise<void>
  /** Removes a folder; its feeds stay, ungrouped. */
  removeFolder(name: string): Promise<void>
  saveFolders(folders: string[]): Promise<void>
  /** The page's Sources editor: open on a feed, a new feed or nothing (`null`: closed). Shared so the sidebar can open it. */
  sources(): SourcesState | null
  openSources(next: SourcesState | null): void
}

/** A folder name as it is saved: trimmed, at most 80 characters. */
export const folderName = (value: string): string => value.trim().slice(0, 80)


const IDLE: FeedState = Object.freeze({ status: 'idle', result: null, error: '', source: '' }) as FeedState
const FRESH_MS = 10 * 60_000
const sourceOf = (feed: Feed) => `${feed.url}\n${feed.parser}`
const same = (left: NewsArticle, right: Article) => left.title === right.title && left.link === right.link && left.date === right.date && left.summary === right.summary
  && left.image === right.image && left.author === right.author && left.categories.length === right.categories.length && left.categories.every((entry, index) => entry === right.categories[index])

export function newsStore(api: ValleyPluginApi): NewsStore {
  return api.runtime.getOrCreate('news.store', () => {
    const states = new Map<string, FeedState>()
    const listeners = new Set<() => void>()
    let selection: Selection = []
    let tags: readonly string[] = []
    let sources: SourcesState | null = null
    let cache: { raw: unknown; feeds: Feed[] } | null = null
    // One feed's articles as the views get them, rebuilt only when its result or name changes. An article read again
    // unchanged keeps its object, so memoized rows and cards skip it.
    const wrapped = new Map<string, { result: FeedResult; name: string; value: NewsArticle[] }>()
    let merged: { version: number; selection: Selection; parts: NewsArticle[][]; value: NewsArticle[] } | null = null
    let version = 0
    const articlesOf = (feed: Feed, result: FeedResult): NewsArticle[] => {
      const before = wrapped.get(feed.id)
      if (before && before.result === result && before.name === feed.name) return before.value
      const old = before?.name === feed.name ? new Map(before.value.map(article => [article.key, article])) : null
      const value = result.articles.map(article => {
        const key = `${feed.id}\n${article.id}`, kept = old?.get(key)
        return kept && same(kept, article) ? kept : { ...article, feedId: feed.id, feedName: feed.name, key }
      })
      wrapped.set(feed.id, { result, name: feed.name, value })
      return value
    }
    let running = 0
    const emit = () => { version++; for (const listener of [...listeners]) listener() }
    const feeds = () => {
      const raw = api.settings.get().feeds
      if (!cache || cache.raw !== raw) cache = { raw, feeds: savedFeeds(raw) }
      return cache.feeds
    }
    const set = (id: string, state: FeedState) => { states.set(id, state); emit() }

    const read = async (feed: Feed, force: boolean) => {
      const source = sourceOf(feed), before = states.get(feed.id)
      const kept = before?.source === source ? before.result : null
      set(feed.id, { status: 'loading', result: kept, error: '', source })
      running++
      try {
        const result = await api.backend.call<FeedResult & { fetchedAt: number }>('feed', { url: feed.url, parser: feed.parser, force })
        running--
        if (states.get(feed.id)?.source === source) set(feed.id, { status: 'ok', result, error: '', source }); else emit()
      } catch (error) {
        running--
        if (states.get(feed.id)?.source === source) set(feed.id, { status: 'error', result: kept, error: error instanceof Error ? error.message : 'feed.unreachable', source }); else emit()
      }
    }

    const store: NewsStore = {
      feeds,
      state: id => states.get(id) ?? IDLE,
      articles: wanted => {
        if (merged && merged.version === version && merged.selection === wanted) return merged.value
        const list = feeds().filter(feed => feed.enabled)
        const picked = wanted.length ? list.filter(feed => wanted.includes(`feed:${feed.id}`) || wanted.includes(`group:${feed.group}`)) : list
        const parts: NewsArticle[][] = []
        for (const feed of picked) {
          const state = states.get(feed.id)
          if (state?.source === sourceOf(feed) && state.result) parts.push(articlesOf(feed, state.result))
        }
        // A change that leaves every part as it was (a feed starting to load, a tag chosen) keeps the merged list.
        if (merged && merged.selection.length === wanted.length && merged.selection.every((key, index) => key === wanted[index]) && merged.parts.length === parts.length && merged.parts.every((part, index) => part === parts[index])) {
          merged.version = version
          return merged.value
        }
        const value = parts.flat().sort(byDate)
        merged = { version, selection: wanted, parts, value }
        return value
      },
      refresh: async (force = false) => {
        const now = Date.now()
        await Promise.all(feeds().filter(feed => feed.enabled).filter(feed => {
          if (force) return true
          const state = states.get(feed.id)
          if (!state || state.source !== sourceOf(feed)) return true
          if (state.status === 'loading') return false
          return state.status === 'error' || !state.result || now - state.result.fetchedAt >= FRESH_MS
        }).map(feed => read(feed, force)))
      },
      reload: async id => { const feed = feeds().find(entry => entry.id === id); if (feed) await read(feed, true) },
      busy: () => running > 0,
      selection: () => selection,
      select: next => {
        const known = new Set([...feeds().flatMap(feed => [`feed:${feed.id}`, `group:${feed.group}`]), ...store.folders().map(group => `group:${group}`)])
        selection = Object.freeze(next.filter(key => known.has(key)))
        tags = []
        emit()
      },
      tags: () => tags,
      setTags: next => { tags = Object.freeze([...new Set(next)]); emit() },
      subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener) } },
      save: async next => { await api.settings.set('feeds', next.map(feed => ({ ...feed }))); emit() },
      add: async entry => {
        const list = feeds()
        const feed: Feed = { ...entry, id: feedId(entry.name, list.map(other => other.id)) }
        await store.save([...list, feed])
        void read(feed, true)
        return feed
      },
      update: async (id, patch) => {
        const next = feeds().map(feed => feed.id === id ? { ...feed, ...patch } : feed)
        await store.save(next)
        const feed = next.find(entry => entry.id === id)
        if (feed?.enabled && states.get(id)?.source !== sourceOf(feed)) void read(feed, true)
      },
      remove: async id => {
        await store.save(feeds().filter(feed => feed.id !== id))
        states.delete(id)
        wrapped.delete(id)
        if (selection.includes(`feed:${id}`)) selection = selection.filter(key => key !== `feed:${id}`)
        emit()
      },
      folders: () => {
        const saved = api.settings.get().folders
        const list = Array.isArray(saved) ? saved.filter((entry): entry is string => typeof entry === 'string').map(folderName).filter(Boolean) : []
        return [...new Set([...list, ...feeds().map(feed => feed.group).filter(Boolean)])]
      },
      saveFolders: async next => { await api.settings.set('folders', [...new Set(next.map(folderName).filter(Boolean))]); emit() },
      addFolder: async name => { const value = folderName(name); if (value) await store.saveFolders([...store.folders(), value]) },
      renameFolder: async (from, to) => {
        const value = folderName(to)
        if (!value || value === from) return
        const order = store.folders()
        await store.save(feeds().map(feed => feed.group === from ? { ...feed, group: value } : feed))
        await store.saveFolders(order.includes(value) ? order.filter(entry => entry !== from) : order.map(entry => entry === from ? value : entry))
        selection = selection.map(key => key === `group:${from}` ? `group:${value}` : key)
        emit()
      },
      removeFolder: async name => {
        const order = store.folders()
        await store.save(feeds().map(feed => feed.group === name ? { ...feed, group: '' } : feed))
        await store.saveFolders(order.filter(entry => entry !== name))
        selection = selection.filter(key => key !== `group:${name}`)
        emit()
      },
      sources: () => sources,
      openSources: next => {
        sources = next ? Object.freeze({ ...next }) : null
        emit()
      }
    }
    let folders = api.settings.get().folders
    api.settings.subscribe(() => {
      const value = api.settings.get()
      if ((cache && cache.raw !== value.feeds) || folders !== value.folders) { folders = value.folders; emit() }
    })
    return store
  })
}

/** The store's version for React: draws again on every change. */
export function useNews(api: ValleyPluginApi): NewsStore {
  const store = newsStore(api)
  const [, setTick] = api.React.useState(0)
  api.React.useEffect(() => store.subscribe(() => setTick(tick => tick + 1)), [store])
  return store
}

/**
 * Groups in the folders' order (`order`, empty folders included), then the other groups in the order their first feed
 * appears; feeds without a group come last under ''.
 */
export function grouped(feeds: Feed[], order: readonly string[] = []): { group: string; feeds: Feed[] }[] {
  const groups = new Map<string, Feed[]>(order.filter(Boolean).map(group => [group, []]))
  for (const feed of feeds) { const list = groups.get(feed.group) ?? []; list.push(feed); groups.set(feed.group, list) }
  const result = [...groups].map(([group, list]) => ({ group, feeds: list }))
  return [...result.filter(entry => entry.group), ...result.filter(entry => !entry.group)]
}

/** The key's label: a group's name or a feed's name. */
export function selectionLabel(feeds: Feed[], key: string, ungrouped: string): string {
  if (key.startsWith('group:')) return key.slice(6) || ungrouped
  return feeds.find(feed => `feed:${feed.id}` === key)?.name ?? key
}
