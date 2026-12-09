/**
 * The footer details and Properties Info of a News page (`WORKSPACE_DETAILS_V1`, 9 Dec): what the page shows (the
 * selection, its articles, the new ones, the sources and their tags), the feeds behind it (switched on, unreachable,
 * last read) and the page's own state (layout, search, tag). Each detail carries its icon, drawn before the value.
 */
import { WORKSPACE_DETAILS_V1, type UiVisual, type ValleyPluginApi, type WorkspaceDetailItem, type WorkspaceDetailsContext, type WorkspaceDetailsSnapshot } from '@valley/plugin-sdk'
import { newsStore, selectionLabel, type NewsArticle } from './store'
import { iconSrc, type IconName, type Translate } from './views'

/** What one open News page shows, published by the page for its tab. */
export interface PageDetails { articles: NewsArticle[]; layout: 'list' | 'grid'; query: string; tags: readonly string[] }

const pages = new Map<string, PageDetails>()
const listeners = new Set<() => void>()
const emit = () => { for (const listener of [...listeners]) listener() }

/** The page publishes what it shows; `null` when it closes. */
export function publishPageDetails(instanceId: string | undefined, details: PageDetails | null): void {
  const id = instanceId ?? ''
  if (details) pages.set(id, details); else if (!pages.delete(id)) return
  emit()
}

/** Articles of the last two hours count as new, as the sidebar marks them. */
const NEW_MS = 2 * 3_600_000

const DETAILS: Record<string, { label: string; icon: IconName }> = {
  selection: { label: 'Showing', icon: 'home' },
  articles: { label: 'Articles', icon: 'newspaper' },
  fresh: { label: 'New (2 h)', icon: 'spark' },
  newest: { label: 'Newest', icon: 'clock' },
  sources: { label: 'Sources', icon: 'globe' },
  topTags: { label: 'Top tags', icon: 'tag' },
  tags: { label: 'Tags', icon: 'tag' },
  feeds: { label: 'Feeds on', icon: 'rss' },
  failing: { label: 'Unreachable', icon: 'alert' },
  updated: { label: 'Updated', icon: 'refresh' },
  layout: { label: 'Layout', icon: 'grid' },
  search: { label: 'Search', icon: 'search' }
}

/** The tags of these articles, most frequent first. */
export function tagCounts(articles: readonly NewsArticle[]): [string, number][] {
  const counts = new Map<string, number>()
  for (const article of articles) for (const tag of article.categories) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

export function registerNewsDetails(api: ValleyPluginApi, t: Translate): () => void {
  const visual = (name: IconName): UiVisual => ({ kind: 'icon', src: iconSrc(name) }) as UiVisual
  const items: WorkspaceDetailItem[] = Object.entries(DETAILS).map(([id, { label }]) => ({ id, label, labelKey: `details.${id}`, kind: 'text' }))
  const time = (date: number) => {
    try { return new Intl.DateTimeFormat(api.ui.language(), { hour: '2-digit', minute: '2-digit' }).format(date) } catch { return new Date(date).toLocaleTimeString() }
  }
  const snapshot = (context: WorkspaceDetailsContext): WorkspaceDetailsSnapshot => {
    const page = pages.get(context?.instanceId ?? '') ?? (pages.size === 1 ? [...pages.values()][0] : undefined)
    if (!page) return { items: {} }
    const store = newsStore(api)
    const values: WorkspaceDetailsSnapshot['items'] = {}
    const add = (id: string, text: string | null | undefined, icon = DETAILS[id].icon) => { if (text) values[id] = { text, visual: visual(icon) } }
    const feeds = store.feeds(), enabled = feeds.filter(feed => feed.enabled), selection = store.selection()
    const { articles } = page
    const now = Date.now()
    add('selection', selection.length ? selection.map(key => selectionLabel(feeds, key, t('panel.ungrouped'))).join(', ') : t('panel.home'), selection.length ? (selection.some(key => key.startsWith('group:')) ? 'folder' : 'rss') : 'home')
    add('articles', String(articles.length))
    add('fresh', String(articles.filter(article => article.date !== null && now - article.date < NEW_MS).length))
    const newest = articles.find(article => article.date !== null)
    if (newest?.date) add('newest', time(newest.date))
    add('sources', String(new Set(articles.map(article => article.feedId)).size))
    const tags = tagCounts(articles)
    add('topTags', tags.slice(0, 3).map(([tag]) => tag).join(', '))
    add('tags', tags.length ? String(tags.length) : '')
    add('feeds', `${enabled.length} / ${feeds.length}`)
    const failing = enabled.filter(feed => store.state(feed.id).status === 'error')
    add('failing', failing.length ? failing.map(feed => feed.name).join(', ') : '')
    const read = Math.max(0, ...enabled.map(feed => store.state(feed.id).result?.fetchedAt ?? 0))
    if (read) add('updated', time(read))
    add('layout', t(page.layout === 'grid' ? 'page.layoutGrid' : 'page.layoutList'), page.layout)
    add('search', [...page.tags.map(tag => `#${tag}`), page.query.trim()].filter(Boolean).join(' '))
    return { items: values }
  }
  return api.interop.extensions.provide(WORKSPACE_DETAILS_V1, {
    id: 'news.details', label: 'News', labelKey: 'manifest.name', pluginViews: true, items,
    defaultItems: ['articles', 'fresh', 'updated'], getSnapshot: snapshot,
    subscribe: listener => {
      listeners.add(listener)
      const offStore = newsStore(api).subscribe(listener)
      return () => { listeners.delete(listener); offStore() }
    }
  })
}
