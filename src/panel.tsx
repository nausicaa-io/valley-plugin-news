/**
 * `news.panel` (left sidebar, its Icon Rail entry), set like Poly's ETH News list (Email's message list): each
 * article is its title with the date at the right (accent while new), two lines of summary, then the source and its
 * categories as chips; full-width rows with a hairline between them. Under the header, a search field
 * filters the articles and its + opens the feed form in place. Between the search and the list, the Feeds section
 * (folds from its title) lists All news, each group and its feeds with their article counts; a click shows one,
 * Shift- or ⌘-click adds or removes it. A click on an article opens it in the browser (Surfing when it is the
 * browser), ⌘-click in a new tab.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import type { Feed } from './feeds'
import { grouped, newsStore, selectionLabel, useNews, type NewsArticle, type Selection } from './store'
import { createNewsViews, type NewsContext } from './views'
import { openNewsPage } from './page'

export const PANEL_CSS = `
.news-panel { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }
.news-panel-actions { display: flex; align-items: center; gap: 2px; margin-left: auto; }
.news-panel-search { border-bottom: 1px solid var(--border-light); }
.news-panel-search .search-field { flex: 1 1 auto; width: auto; }
.news-panel-search .search-field-icon { display: flex; color: var(--search-field-placeholder, var(--text-secondary)); }
.news-panel-search .search-field-action { display: grid; place-items: center; flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--text-secondary); cursor: pointer; }
.news-panel-search .search-field-action:hover { background: var(--hover-bg); color: var(--text-color); }
.news-panel-search .panel-tool-btn.active { color: var(--accent-color); }
.news-feeds { flex: none; border-bottom: 1px solid var(--border-light); }
.news-feeds-title { display: flex; align-items: center; gap: 6px; width: 100%; box-sizing: border-box; height: 30px; padding: 0 8px 0 6px; border: 0; background: transparent; color: var(--text-secondary); font: inherit; font-size: var(--smaller-font-size); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; cursor: pointer; text-align: left; }
.news-feeds-title:hover { color: var(--text-color); }
.news-feeds-title .news-chevron { transition: transform 120ms ease-out; }
.news-feeds-title.open .news-chevron { transform: rotate(90deg); }
.news-feeds-title .news-feeds-active { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--accent-color); text-transform: none; letter-spacing: 0; font-weight: 500; }
.news-feeds-clear { display: grid; place-items: center; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--text-secondary); cursor: pointer; }
.news-feeds-clear:hover { background: var(--hover-bg); color: var(--text-color); }
.news-feeds-list { max-height: 42vh; overflow-y: auto; padding: 0 6px 6px; }
.news-feed-row { display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; gap: 8px; width: 100%; box-sizing: border-box; height: 26px; margin: 0; padding: 0 8px; border: 0; border-radius: var(--shell-control-radius, 6px); background: transparent; color: var(--text-color); font: inherit; font-size: var(--small-font-size); text-align: left; cursor: pointer; }
.news-feed-row:hover { background: var(--hover-bg); }
.news-feed-row.active { background: var(--accent-tint-bg); color: var(--accent-color); }
.news-feed-row.group { font-weight: 600; color: var(--title-color); }
.news-feed-row.group.active { color: var(--accent-color); }
.news-feed-row.feed { padding-left: 22px; }
.news-feed-row.disabled { color: var(--text-secondary); }
.news-feed-row > span:first-child { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-feed-row > span:first-child > span { overflow: hidden; text-overflow: ellipsis; }
.news-feed-count { color: var(--text-secondary); font-size: var(--smaller-font-size); font-variant-numeric: tabular-nums; }
.news-feed-row.active .news-feed-count { color: inherit; }
.news-feed-error { color: var(--tint-red-text, #d33); }
.news-list { flex: 1; min-height: 0; overflow-y: auto; }
.news-row { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: 2px 8px; width: 100%; box-sizing: border-box; margin: 0; padding: 9px 12px 10px; border: 0; border-bottom: 1px solid var(--border-light); border-radius: 0; background: transparent; color: var(--text-color); font: inherit; text-align: left; cursor: pointer; transition: background-color 120ms ease-out; }
.news-row:hover { background: color-mix(in srgb, var(--title-color) 5%, transparent); }
.news-row:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
@media (prefers-reduced-motion: reduce) { .news-row, .news-feeds-title .news-chevron { transition: none; } }
.news-row-title { grid-column: 1; min-width: 0; color: var(--title-color); font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.news-row-date { grid-column: 2; grid-row: 1; color: var(--text-tertiary, var(--text-secondary)); font-size: var(--smaller-font-size); font-variant-numeric: tabular-nums; white-space: nowrap; }
.news-row-date.new { color: var(--accent-color); font-weight: 600; }
.news-row-summary { grid-column: 1 / -1; min-width: 0; color: var(--text-secondary); font-size: var(--small-font-size); line-height: 1.35; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
/* The source and the categories as Contacts' 6px chips under the title and summary; chips that do not fit wrap onto a hidden line. */
.news-tags-line { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; height: 18px; margin-top: 3px; overflow: hidden; }
.news-chip { box-sizing: border-box; height: 18px; max-width: 100%; padding: 0 7px; border-radius: 6px; background: var(--hover-bg); color: var(--text-secondary); font-size: var(--smaller-font-size); line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-chip.source { background: var(--accent-tint-bg); color: var(--accent-color); font-weight: 600; }
.news-kicker { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--accent-color); font-size: var(--smaller-font-size); font-weight: 600; letter-spacing: 0.02em; }
.news-note { display: grid; gap: 8px; padding: 12px; color: var(--text-secondary); font-size: var(--small-font-size); line-height: 1.4; }
.news-note.error { color: var(--tint-red-text, #d33); }
.news-skeleton { display: block; height: 0.85em; border-radius: 6px; background: linear-gradient(90deg, var(--hover-bg) 25%, var(--border-light) 50%, var(--hover-bg) 75%); background-size: 200% 100%; animation: news-shimmer 1.2s ease-in-out infinite; }
@keyframes news-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .news-skeleton { animation: none; } }
`

const PAGE_SIZE = 150
/** Articles of the last two hours count as new: their date is drawn in the accent colour, like Poly's ETH News list. */
const NEW_MS = 2 * 3_600_000

/** The key a click picks: alone, or (Shift/⌘) added to or taken from the selection. */
export function pick(selection: Selection, key: string, add: boolean): string[] {
  if (!add) return selection.length === 1 && selection[0] === key ? [] : [key]
  return selection.includes(key) ? selection.filter(entry => entry !== key) : [...selection, key]
}

/** Articles whose title, summary, source, author or category holds every word of the query. */
export function matching(articles: NewsArticle[], query: string): NewsArticle[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return articles
  return articles.filter(article => {
    const text = `${article.title} ${article.summary} ${article.feedName} ${article.author} ${article.categories.join(' ')}`.toLowerCase()
    return words.every(word => text.includes(word))
  })
}

/** Refreshes while a News view is shown: on mount, every `refreshMinutes`, and when the window becomes visible again. */
export function useAutoRefresh(api: ValleyPluginApi, ref: { current: HTMLElement | null }): void {
  const minutes = Number(api.settings.get().refreshMinutes) || 15
  api.React.useEffect(() => {
    const store = newsStore(api)
    const view = ref.current?.ownerDocument.defaultView
    void store.refresh()
    if (!view) return
    const timer = view.setInterval(() => { if (!view.document.hidden) void store.refresh() }, Math.max(5, minutes) * 60_000)
    const visible = () => { if (!view.document.hidden) void store.refresh() }
    view.document.addEventListener('visibilitychange', visible)
    return () => { view.clearInterval(timer); view.document.removeEventListener('visibilitychange', visible) }
  }, [minutes])
}

export function registerNewsPanel(api: ValleyPluginApi, context: NewsContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon, FeedForm, problem, short, fullDate, openArticle, articleMenu } = createNewsViews(api, context)

  const Row = React.memo(function Row({ article, summaries }: { article: NewsArticle; summaries: boolean }): Node {
    const store = newsStore(api)
    return h('button', {
      type: 'button', className: 'news-row', title: article.link || undefined,
      onClick: (event: MouseEvent) => openArticle(article, api.ui.hasModKey(event)),
      onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openArticle(article, true) } },
      onContextMenu: (event: MouseEvent) => { event.preventDefault(); void articleMenu(article, event, key => store.select([key])) }
    },
    h('span', { className: 'news-row-title' }, article.title),
    article.date !== null ? h('span', { className: `news-row-date${Date.now() - article.date < NEW_MS ? ' new' : ''}`, title: fullDate(article.date) || undefined }, short(article.date)) : null,
    summaries && article.summary ? h('span', { className: 'news-row-summary' }, article.summary) : null,
    h('span', { className: 'news-tags-line' },
      h('span', { className: 'news-chip source' }, article.feedName),
      ...article.categories.slice(0, 4).map(category => h('span', { key: category, className: 'news-chip' }, category))))
  })

  function FeedsSection({ feeds, selection, open, onToggle }: { feeds: Feed[]; selection: Selection; open: boolean; onToggle: () => void }): Node {
    const store = newsStore(api)
    const count = (list: Feed[]) => list.reduce((sum, feed) => sum + (feed.enabled ? store.state(feed.id).result?.articles.length ?? 0 : 0), 0)
    const choose = (key: string) => (event: MouseEvent) => store.select(key ? pick(selection, key, event.shiftKey || api.ui.hasModKey(event)) : [])
    const label = selection.length ? selection.map(key => selectionLabel(feeds, key, t('panel.ungrouped'))).join(', ') : ''
    const feedMenu = async (feed: Feed, event: MouseEvent) => {
      event.preventDefault()
      const list = store.feeds(), index = list.findIndex(entry => entry.id === feed.id)
      const choice = await api.ui.openMenu([
        { id: 'reload', label: t('menu.refreshFeed'), icon: h(Icon, { name: 'refresh', size: 14 }), enabled: feed.enabled },
        { id: 'site', label: t('menu.openSite'), icon: h(Icon, { name: 'external', size: 14 }), enabled: Boolean(store.state(feed.id).result?.link) },
        { id: 'copy', label: t('menu.copyFeed'), icon: h(Icon, { name: 'link', size: 14 }) },
        { type: 'separator' },
        { id: 'up', label: t('menu.moveUp'), icon: h(Icon, { name: 'up', size: 14 }), enabled: index > 0 },
        { id: 'down', label: t('menu.moveDown'), icon: h(Icon, { name: 'down', size: 14 }), enabled: index >= 0 && index < list.length - 1 },
        { id: 'toggle', label: feed.enabled ? t('menu.disable') : t('menu.enable'), icon: h(Icon, { name: 'off', size: 14 }) },
        { id: 'edit', label: t('menu.edit'), icon: h(Icon, { name: 'settings', size: 14 }) },
        { type: 'separator' },
        { id: 'remove', label: t('menu.remove'), icon: h(Icon, { name: 'close', size: 14 }), danger: true }
      ], { x: event.clientX, y: event.clientY })
      if (choice === 'reload') await store.reload(feed.id)
      else if (choice === 'site') { const link = store.state(feed.id).result?.link; if (link) void api.files.openExternalUrl(link) }
      else if (choice === 'copy') await api.ui.writeClipboardText(feed.url).catch(() => {})
      else if (choice === 'toggle') await store.update(feed.id, { enabled: !feed.enabled })
      else if (choice === 'edit') api.workspace.openSettings(`plugin:${api.pluginId}`)
      else if (choice === 'remove') {
        const answer = await api.ui.confirm({ title: t('confirm.removeTitle').replace('{value}', feed.name), message: t('confirm.removeMessage'), actions: [{ label: t('form.cancel'), value: 'cancel', variant: 'ghost' }, { label: t('menu.remove'), value: 'remove', variant: 'danger' }] })
        if (answer === 'remove') await store.remove(feed.id)
      } else if ((choice === 'up' || choice === 'down') && index >= 0) {
        const next = [...list], other = choice === 'up' ? index - 1 : index + 1
        ;[next[index], next[other]] = [next[other], next[index]]
        await store.save(next)
      }
    }
    const row = (key: string, name: string, total: number, className: string, extra: Partial<Record<string, unknown>> = {}, status: Node | null = null) =>
      h('button', { key, type: 'button', className: `news-feed-row ${className}${(key ? selection.includes(key) : !selection.length) ? ' active' : ''}`, onClick: choose(key), 'aria-pressed': key ? selection.includes(key) : !selection.length, ...extra },
        h('span', null, h('span', null, name), status),
        h('span', { className: 'news-feed-count' }, total ? String(total) : ''))

    return h('div', { className: 'news-feeds' },
      h('div', { style: { display: 'flex', alignItems: 'center' } },
        h('button', { type: 'button', className: `news-feeds-title${open ? ' open' : ''}`, 'aria-expanded': open, onClick: onToggle },
          h('span', { className: 'news-chevron' }, h(Icon, { name: 'chevron', size: 12 })),
          h('span', null, t('panel.feeds')),
          h('span', { className: 'news-feeds-active', title: label || undefined }, label)),
        selection.length ? h('button', { type: 'button', className: 'news-feeds-clear', title: t('panel.showAll'), 'aria-label': t('panel.showAll'), onClick: () => store.select([]) }, h(Icon, { name: 'close', size: 11 })) : null),
      open ? h('div', { className: 'news-feeds-list' },
        row('', t('panel.all'), count(feeds), 'group'),
        ...grouped(feeds).flatMap(({ group, feeds: members }) => [
          group ? row(`group:${group}`, group, count(members), 'group') : null,
          ...members.map(feed => {
            const state = store.state(feed.id)
            const failed = state.status === 'error'
            return row(`feed:${feed.id}`, feed.name, feed.enabled ? state.result?.articles.length ?? 0 : 0, `feed${feed.enabled ? '' : ' disabled'}`,
              { title: failed ? problem(state.error) : feed.enabled ? feed.url : t('panel.disabled'), onContextMenu: (event: MouseEvent) => void feedMenu(feed, event) },
              failed ? h('span', { className: 'news-feed-error', 'aria-label': problem(state.error) }, h(Icon, { name: 'alert', size: 12 })) : null)
          })
        ])) : null)
  }

  function Panel(): Node {
    const store = useNews(api)
    const ref = React.useRef<HTMLDivElement>(null)
    useAutoRefresh(api, ref)
    const [query, setQuery] = React.useState('')
    const [adding, setAdding] = React.useState(false)
    const [open, setOpen] = React.useState(api.settings.get().feedsFolded !== true)
    const [shown, setShown] = React.useState(PAGE_SIZE)
    const inputRef = React.useRef<HTMLInputElement>(null)
    const feeds = store.feeds()
    const selection = store.selection()
    React.useEffect(() => setShown(PAGE_SIZE), [query, selection])
    const articles = matching(store.articles(selection), query.trim())
    const summaries = api.settings.get().showSummaries !== false
    const enabled = feeds.filter(feed => feed.enabled)
    const loading = enabled.some(feed => { const state = store.state(feed.id); return state.status === 'loading' || state.status === 'idle' })
    const failures = enabled.filter(feed => store.state(feed.id).status === 'error')
    const toggleFeeds = () => { const next = !open; setOpen(next); void api.settings.set('feedsFolded', !next).catch(() => {}) }

    const body = (): Node => {
      if (!enabled.length) return h('div', { className: 'news-note' }, t('panel.noFeeds'))
      if (articles.length) return h(React.Fragment, null, articles.slice(0, shown).map(article => h(Row, { key: article.key, article, summaries })),
        articles.length > shown ? h('div', { className: 'news-note' }, h('button', { type: 'button', className: 'news-button', onClick: () => setShown(value => value + PAGE_SIZE) }, t('panel.more').replace('{count}', String(articles.length - shown)))) : null)
      if (loading) return h('div', { 'aria-busy': true }, [0, 1, 2, 3, 4].map(index => h('div', { key: index, className: 'news-row', style: { cursor: 'default' } },
        h('i', { className: 'news-skeleton', style: { width: '40%' } }), h('i', { className: 'news-skeleton', style: { width: '92%' } }), h('i', { className: 'news-skeleton', style: { width: '25%' } }))))
      if (query.trim()) return h('div', { className: 'news-note', role: 'status' }, t('panel.noMatch').replace('{value}', query.trim()))
      if (failures.length) return h('div', { className: 'news-note error', role: 'alert' }, failures.slice(0, 3).map(feed => h('span', { key: feed.id }, `${feed.name}: ${problem(store.state(feed.id).error)}`)))
      return h('div', { className: 'news-note' }, t('panel.empty'))
    }

    return h('div', { ref, className: 'news-panel' },
      h('div', { className: 'panel-header' },
        h('span', { className: 'panel-header-title' }, t('manifest.name')),
        h('div', { className: 'news-panel-actions' },
          h('button', { type: 'button', className: 'panel-tool-btn', title: t('panel.refresh'), 'aria-label': t('panel.refresh'), 'aria-busy': store.busy() || undefined, onClick: () => void store.refresh(true) },
            h(Icon, { name: 'refresh', size: 14, spin: store.busy() })),
          h('button', {
            type: 'button', className: 'plugin-open-page', title: t('menu.openPage'), 'aria-label': t('menu.openPage'),
            onClick: (event: MouseEvent) => openNewsPage(api, t, api.ui.hasModKey(event)),
            onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openNewsPage(api, t, true) } }
          }))),
      h('div', { className: 'search-field-row news-panel-search' },
        h('label', { className: 'search-field' },
          h('span', { className: 'search-field-icon', 'aria-hidden': true }, h(Icon, { name: 'search', size: 14 })),
          h('input', {
            ref: inputRef, className: 'search-field-input', type: 'text', value: query, placeholder: t('panel.search'), 'aria-label': t('panel.search'), spellCheck: false, autoComplete: 'off',
            onChange: (event: Event) => setQuery((event.target as HTMLInputElement).value),
            onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Escape' && query) { event.preventDefault(); setQuery('') } }
          }),
          query ? h('button', { type: 'button', className: 'search-field-action', title: t('panel.clear'), 'aria-label': t('panel.clear'), onClick: () => { setQuery(''); inputRef.current?.focus() } }, h(Icon, { name: 'close', size: 12 })) : null),
        h('button', { type: 'button', className: `panel-tool-btn${adding ? ' active' : ''}`, title: t('panel.addFeed'), 'aria-label': t('panel.addFeed'), 'aria-expanded': adding, onClick: () => setAdding(value => !value) },
          h(Icon, { name: 'plus', size: 15 }))),
      adding ? h(FeedForm, { compact: true, onDone: () => setAdding(false) }) : null,
      h(FeedsSection, { feeds, selection, open, onToggle: toggleFeeds }),
      h('div', { className: 'news-list', role: 'list', 'aria-label': t('panel.articles') }, body()))
  }

  api.registerView('news.panel', Panel)
}
