/**
 * `news.panel` (left sidebar, its Icon Rail entry), set like the News page: each article is its source (and first
 * category) in the accent colour with the date at the right (accent while new), then the title and two lines of
 * summary; full-width rows with a hairline between them. Under the header a 37px bar names what is shown and how
 * many articles ("Financial Times · 199 articles", with the chosen tags; a click opens the feed tree), then the 37px
 * search bar, both pinned while the articles scroll, with the tag button beside the field: it swaps the articles for the
 * selection's tags as chips, the most used first with their counts (the field then searches tags); a click chooses or
 * drops a tag and stays there, the bar counting the articles of the chosen tags. The header's RSS button, between Refresh and Open page, swaps the
 * articles for the feed tree (`FeedsSection`) and back. A click on an article opens it in the browser (Surfing when it
 * is the browser), ⌘-click in a new tab.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import type { Feed } from './feeds'
import { grouped, newsStore, selectionLabel, useNews, type NewsArticle, type Selection } from './store'
import { createNewsViews, type IconName, type NewsContext } from './views'
import { openNewsPage } from './page'
import { tagCounts } from './details'

export const PANEL_CSS = `
.news-panel { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }
.news-panel-actions { display: flex; align-items: center; gap: 2px; margin-left: auto; }
.news-panel-body { position: relative; display: flex; flex-direction: column; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
/* The search bar: 37px + a 1px line, pinned to the top of the scroller once the Feeds section has scrolled away. */
.news-panel-search { position: sticky; top: var(--app-bar-height, 38px); z-index: 2; flex: none; box-sizing: border-box; height: var(--app-bar-height, 38px); border-bottom: 1px solid var(--border-light); background: var(--container-color, var(--background-color)); }
.news-panel-search.top { top: 0; z-index: 3; }
.news-panel-search .search-field { flex: 1 1 auto; width: auto; }
.news-panel-search .search-field-icon { display: flex; color: var(--search-field-placeholder, var(--text-secondary)); }
.news-panel-search .search-field-action { display: grid; place-items: center; flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--text-secondary); cursor: pointer; }
.news-panel-search .search-field-action:hover { background: var(--hover-bg); color: var(--text-color); }
.news-feeds { flex: none; padding: 6px; }
.news-panel-info { position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 4px; flex: none; box-sizing: border-box; height: var(--app-bar-height, 38px); padding: 0 8px 0 6px; border-bottom: 1px solid var(--border-light); background: var(--container-color, var(--background-color)); color: var(--text-secondary); font-size: var(--small-font-size); }
.news-panel-place { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; height: 28px; padding: 0 6px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.news-panel-place:hover { background: var(--hover-bg); }
.news-panel-place > .news-icon { flex: none; }
.news-tag-cloud { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 6px; padding: 10px 12px; }
.news-tag-chip { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; box-sizing: border-box; height: 22px; padding: 0 9px; border: 1px solid var(--border-light); border-radius: 999px; background: transparent; color: var(--text-secondary); font: inherit; font-size: var(--smaller-font-size); cursor: pointer; }
.news-tag-chip:hover { background: var(--hover-bg); color: var(--text-color); }
.news-tag-chip.active { border-color: transparent; background: var(--accent-tint-bg); color: var(--title-color); }
.news-tag-chip > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-tag-count { flex: none; font-variant-numeric: tabular-nums; opacity: 0.7; }
.news-tag-count::before { content: '·'; margin-right: 4px; }
.news-panel-info-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-panel-info-text strong { color: var(--title-color); font-weight: 600; }
.news-panel-info-text .news-info-tag { color: var(--accent-color); }
.news-info-clear { display: grid; place-items: center; flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--text-secondary); cursor: pointer; }
.news-info-clear:hover { background: var(--hover-bg); color: var(--text-color); }
.news-panel-search :is(.news-tags-toggle, .news-sources-toggle) { flex: none; }
.news-panel-search .news-tags-toggle.active { background: var(--hover-bg); color: var(--title-color); }
.news-panel-search .news-sources-toggle.active { background: var(--accent-tint-bg); color: var(--accent-color); }
.news-panel-search .news-tags-toggle.filtering { color: var(--accent-color); }
.news-tree-row { position: relative; display: flex; align-items: center; min-width: 0; }
.news-tree-row[data-reorder-active='true'] { opacity: 0.45; }
.news-tree-row[data-reorder-over='true'][data-drop-position]::before { content: ''; position: absolute; z-index: 2; left: 0; right: 0; height: var(--drop-knob, 2px); background: var(--drop-indicator-fill, var(--accent-color)); pointer-events: none; }
.news-tree-row[data-drop-position='before']::before { top: calc(var(--drop-knob, 2px) / -2); }
.news-tree-row[data-drop-position='after']::before { bottom: calc(var(--drop-knob, 2px) / -2); }
.news-tree-row > .news-feed-row { flex: 1; min-width: 0; }
.news-tree-toggle { position: absolute; left: 2px; z-index: 1; display: grid; place-items: center; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.news-tree-toggle:hover { background: var(--hover-bg); color: var(--text-color); }
.news-tree-toggle .news-icon { transition: transform 120ms ease-out; }
.news-tree-toggle.open .news-icon { transform: rotate(90deg); }
.news-tree-row.group > .news-feed-row { padding-left: 22px; }
.news-feed-row.add { color: var(--text-secondary); font-weight: 400; }
.news-feed-row.add:hover { color: var(--text-color); }
.news-feeds .news-form { margin: 4px 0 0; padding: 10px 6px 4px; border-top: 1px solid var(--border-light); border-bottom: 0; }
.news-panel-actions .panel-tool-btn.active { background: var(--hover-bg); }
.news-feed-row { display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; gap: 8px; width: 100%; box-sizing: border-box; height: 26px; margin: 0; padding: 0 8px; border: 0; border-radius: var(--shell-control-radius, 6px); background: transparent; color: var(--text-color); font: inherit; font-size: var(--small-font-size); text-align: left; cursor: pointer; }
.news-feed-row:hover { background: var(--hover-bg); }
.news-feed-row.active { background: var(--accent-tint-bg); color: var(--accent-color); }
.news-feed-row.group { font-weight: 600; color: var(--title-color); }
.news-feed-row.group.active { color: var(--accent-color); }
.news-feed-row .news-icon { color: var(--text-secondary); }
.news-feed-row.active .news-icon { color: inherit; }
.news-feed-row.feed { padding-left: 22px; }
.news-tree-row.feed.grouped > .news-feed-row { padding-left: 40px; }
.news-feed-row[draggable='true'] { cursor: pointer; }
.news-feed-row.disabled { color: var(--text-secondary); }
.news-feed-row > span:first-child { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-feed-row > span:first-child > span { overflow: hidden; text-overflow: ellipsis; }
.news-feed-count { color: var(--text-secondary); font-size: var(--smaller-font-size); font-variant-numeric: tabular-nums; }
.news-feed-row.active .news-feed-count { color: inherit; }
.news-feed-error { color: var(--tint-red-text, #d33); }
.news-list { flex: none; }
.news-row { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: 2px 8px; width: 100%; box-sizing: border-box; margin: 0; padding: 9px 12px 10px; border: 0; border-bottom: 1px solid var(--border-light); border-radius: 0; background: transparent; color: var(--text-color); font: inherit; text-align: left; cursor: pointer; transition: background-color 120ms ease-out; }
.news-row:hover { background: color-mix(in srgb, var(--title-color) 5%, transparent); }
.news-row:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
@media (prefers-reduced-motion: reduce) { .news-row, .news-tree-toggle .news-icon { transition: none; } }
.news-row-title { grid-column: 1 / -1; min-width: 0; color: var(--title-color); font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.news-row-date { grid-column: 2; grid-row: 1; color: var(--text-tertiary, var(--text-secondary)); font-size: var(--smaller-font-size); font-variant-numeric: tabular-nums; white-space: nowrap; }
.news-row-date.new { color: var(--accent-color); font-weight: 600; }
.news-row-summary { grid-column: 1 / -1; min-width: 0; color: var(--text-secondary); font-size: var(--small-font-size); line-height: 1.35; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.news-row > .news-kicker { grid-column: 1; grid-row: 1; align-self: center; }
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

/** A row of the sidebar's feed tree: a group title (`''` is Ungrouped) or a feed. */
export type TreeRow = { kind: 'group'; key: string; group: string } | { kind: 'feed'; key: string; feed: Feed }

/**
 * The feeds after a drag, from the tree's rows in their new order. A moved group title takes its whole group along
 * (feeds keep their groups, groups take the titles' order); a moved feed joins the group whose title is above it (the
 * first group when it lands above every title). Feeds of folded groups have no rows and keep their order at the end of
 * their group.
 */
export function arrange(feeds: readonly Feed[], rows: readonly TreeRow[], groupMoved: boolean): Feed[] {
  const titles = rows.filter((row): row is Extract<TreeRow, { kind: 'group' }> => row.kind === 'group').map(row => row.group)
  if (!titles.length) {
    const order = new Map(rows.map((row, index) => [row.key, index]))
    return [...feeds].sort((a, b) => (order.get(`feed:${a.id}`) ?? Infinity) - (order.get(`feed:${b.id}`) ?? Infinity))
  }
  if (groupMoved) return titles.flatMap(group => feeds.filter(feed => feed.group === group))
  const members = new Map<string, Feed[]>(titles.map(group => [group, []]))
  const placed = new Set<string>()
  let current = titles[0]
  for (const row of rows) {
    if (row.kind === 'group') { current = row.group; continue }
    const feed = feeds.find(entry => entry.id === row.feed.id)
    if (!feed) continue
    members.get(current)!.push(feed.group === current ? feed : { ...feed, group: current })
    placed.add(feed.id)
  }
  const rest = feeds.filter(feed => !placed.has(feed.id))
  return [...titles.flatMap(group => [...members.get(group)!, ...rest.filter(feed => feed.group === group)]), ...rest.filter(feed => !members.has(feed.group))]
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
  const { Icon, FolderInput, problem, short, fullDate, kicker, openArticle, articleMenu } = createNewsViews(api, context)

  const Row = React.memo(function Row({ article, summaries }: { article: NewsArticle; summaries: boolean }): Node {
    const store = newsStore(api)
    return h('button', {
      type: 'button', className: 'news-row',
      onClick: (event: MouseEvent) => openArticle(article, api.ui.hasModKey(event)),
      onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openArticle(article, true) } },
      onContextMenu: (event: MouseEvent) => { event.preventDefault(); void articleMenu(article, event, key => store.select([key])) }
    },
    h('span', { className: 'news-kicker' }, kicker(article)),
    article.date !== null ? h('span', { className: `news-row-date${Date.now() - article.date < NEW_MS ? ' new' : ''}`, title: fullDate(article.date) || undefined }, short(article.date)) : null,
    h('span', { className: 'news-row-title' }, article.title),
    summaries && article.summary ? h('span', { className: 'news-row-summary' }, article.summary) : null)
  })

  /**
   * The feed tree shown in place of the articles: Home, each group (folds from its chevron, `foldedGroups`) and its
   * feeds, then Add folder. `editing` (the search bar's settings button) makes it the source list: Home goes, a click
   * opens the feed in the page's editor instead of showing it, and Add feed joins Add folder. `query`
   * keeps the feeds whose name, address or folder holds every word (dragging pauses meanwhile). Groups and feeds drag to a new place with the SDK's reorder hook; a feed dropped under
   * another group's title or among its feeds joins that group. A plain click shows one and returns to the articles;
   * Shift- or ⌘-click adds or removes one and keeps the tree open.
   */
  function FeedsSection({ feeds, selection, onPicked, query = '', editing = false }: { feeds: Feed[]; selection: Selection; onPicked: () => void; query?: string; editing?: boolean }): Node {
    const store = newsStore(api)
    // `naming` is the folder being named: '' a new one (Add folder), else the one renamed.
    const [naming, setNaming] = React.useState<string | null>(null)
    const [folded, setFolded] = React.useState<string[]>(() => Array.isArray(api.settings.get().foldedGroups) ? api.settings.get().foldedGroups as string[] : [])
    const count = (list: Feed[]) => list.reduce((sum, feed) => sum + (feed.enabled ? store.state(feed.id).result?.articles.length ?? 0 : 0), 0)
    const choose = (key: string) => (event: MouseEvent) => {
      const add = event.shiftKey || api.ui.hasModKey(event)
      store.select(key ? pick(selection, key, add) : [])
      if (!add) onPicked()
    }
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
    const holds = (text: string) => words.every(word => text.toLocaleLowerCase().includes(word))
    const all = grouped(feeds, store.folders())
    const sections = words.length
      ? all.map(({ group, feeds: members }) => ({ group, feeds: holds(group) ? members : members.filter(feed => holds(`${feed.name} ${feed.url} ${group}`)) })).filter(section => section.feeds.length || holds(section.group))
      : all
    const headed = all.some(section => section.group)
    const rows: TreeRow[] = sections.flatMap(({ group, feeds: members }) => [
      ...(headed ? [{ kind: 'group' as const, key: `group:${group}`, group }] : []),
      ...(headed && folded.includes(group) && !words.length ? [] : members.map(feed => ({ kind: 'feed' as const, key: `feed:${feed.id}`, feed })))
    ])
    const sources = store.sources()
    const fold = (group: string) => { const next = folded.includes(group) ? folded.filter(entry => entry !== group) : [...folded, group]; setFolded(next); void api.settings.set('foldedGroups', next).catch(() => {}) }
    const reorder = api.ui.settings.useReorderDrag<TreeRow>({
      items: rows, getId: row => row.key, indicatorOnly: true,
      getLabel: row => row.kind === 'group' ? row.group || t('panel.ungrouped') : row.feed.name,
      isDisabled: row => words.length > 0 || (row.kind === 'group' && !row.group),
      onReorder: (next, move) => {
        const groupMoved = move.activeId.startsWith('group:')
        void store.save(arrange(store.feeds(), next, groupMoved)).then(() => {
          if (groupMoved) return store.saveFolders(next.flatMap(row => row.kind === 'group' && row.group ? [row.group] : []))
        })
      }
    })
    const edit = (next: { feed: string; group: string }) => { store.openSources(next); openNewsPage(api, t, false) }
    const folderMenu = async (group: string, event: MouseEvent) => {
      event.preventDefault()
      const choice = await api.ui.openMenu([
        { id: 'add', label: t('menu.addFeedHere'), icon: h(Icon, { name: 'plus', size: 14 }) },
        ...(group ? [
          { id: 'rename', label: t('menu.renameFolder'), icon: h(Icon, { name: 'settings', size: 14 }) },
          { type: 'separator' as const },
          { id: 'remove', label: t('menu.removeFolder'), icon: h(Icon, { name: 'close', size: 14 }), danger: true }
        ] : [])
      ], { x: event.clientX, y: event.clientY })
      if (choice === 'add') edit({ feed: 'new', group })
      else if (choice === 'rename') setNaming(group)
      else if (choice === 'remove') {
        const answer = await api.ui.confirm({ title: t('confirm.removeFolderTitle').replace('{value}', group), message: t('confirm.removeFolderMessage'), actions: [{ label: t('form.cancel'), value: 'cancel', variant: 'ghost' }, { label: t('menu.removeFolder'), value: 'remove', variant: 'danger' }] })
        if (answer === 'remove') await store.removeFolder(group)
      }
    }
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
      else if (choice === 'edit') edit({ feed: feed.id, group: feed.group })
      else if (choice === 'remove') {
        const answer = await api.ui.confirm({ title: t('confirm.removeTitle').replace('{value}', feed.name), message: t('confirm.removeMessage'), actions: [{ label: t('form.cancel'), value: 'cancel', variant: 'ghost' }, { label: t('menu.remove'), value: 'remove', variant: 'danger' }] })
        if (answer === 'remove') await store.remove(feed.id)
      } else if ((choice === 'up' || choice === 'down') && index >= 0) {
        const next = [...list], other = choice === 'up' ? index - 1 : index + 1
        ;[next[index], next[other]] = [next[other], next[index]]
        await store.save(next)
      }
    }
    // Showing: the key is (part of) the selection. Editing: the feed (or JSON, or a new feed) is open in the page's editor.
    const isActive = (key: string) => editing
      ? key === 'new' ? sources?.feed === 'new' : Boolean(sources) && key === `feed:${sources!.feed}`
      : key ? selection.includes(key) : !selection.length
    const onRow = (key: string) => (event: MouseEvent) => {
      if (!editing) return choose(key)(event)
      if (key === 'new') edit({ feed: 'new', group: '' })
      else if (key.startsWith('feed:')) { const feed = feeds.find(entry => `feed:${entry.id}` === key); if (feed) edit({ feed: feed.id, group: feed.group }) }
      else if (key.startsWith('group:')) fold(key.slice(6))
    }
    const button = (key: string, name: string, total: number, className: string, icon: IconName, extra: Partial<Record<string, unknown>> = {}, status: Node | null = null) =>
      h('button', { type: 'button', className: `news-feed-row ${className}${isActive(key) ? ' active' : ''}`, onClick: onRow(key), 'aria-pressed': isActive(key), ...extra },
        h('span', null, h(Icon, { name: icon, size: 13 }), h('span', null, name), status),
        h('span', { className: 'news-feed-count' }, total ? String(total) : ''))
    const draggable = (row: TreeRow) => {
      // The row's button is the grip; ⌥ with the arrows moves it from the keyboard.
      const { ref, onKeyDown, 'aria-label': _label, 'aria-keyshortcuts': _keys, className: _className, type: _type, ...handle } = reorder.getHandleProps(row)
      return { ...handle, ref, 'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown', onKeyDown: (event: KeyboardEvent) => { if (event.altKey) onKeyDown?.(event as never) } }
    }

    return h('div', { className: 'news-feeds' },
      editing ? null : button('', t('panel.home'), count(feeds), 'group', 'home'),
      ...rows.map(row => {
        if (row.kind === 'group') {
          const members = feeds.filter(feed => feed.group === row.group), open = !folded.includes(row.group), name = row.group || t('panel.ungrouped')
          if (naming === row.group && row.group) return h(FolderInput, { key: row.key, initial: row.group, onDone: (value: string | null) => { setNaming(null); if (value) void store.renameFolder(row.group, value) } })
          return h('div', { key: row.key, className: 'news-tree-row group', ...reorder.getItemProps(row), onContextMenu: (event: MouseEvent) => void folderMenu(row.group, event) },
            h('button', { type: 'button', className: `news-tree-toggle${open ? ' open' : ''}`, 'aria-expanded': open, 'aria-label': t(open ? 'panel.fold' : 'panel.unfold').replace('{value}', name), onClick: () => fold(row.group) }, h(Icon, { name: 'chevron', size: 12 })),
            button(row.key, name, count(members), 'group', 'folder', draggable(row)))
        }
        const { feed } = row, state = store.state(feed.id), failed = state.status === 'error'
        return h('div', { key: row.key, className: `news-tree-row feed${headed ? ' grouped' : ''}`, ...reorder.getItemProps(row) },
          button(row.key, feed.name, feed.enabled ? state.result?.articles.length ?? 0 : 0, `feed${feed.enabled ? '' : ' disabled'}`, 'rss',
            { ...draggable(row), title: failed ? problem(state.error) : feed.enabled ? undefined : t('panel.disabled'), onContextMenu: (event: MouseEvent) => void feedMenu(feed, event) },
            failed ? h('span', { className: 'news-feed-error', 'aria-label': problem(state.error) }, h(Icon, { name: 'alert', size: 12 })) : null))
      }),
      reorder.liveRegion,
      words.length && !rows.length ? h('div', { className: 'news-note', role: 'status' }, t('panel.noFeedMatch').replace('{value}', query.trim())) : null,
      editing ? h('button', { type: 'button', className: `news-feed-row add${isActive('new') ? ' active' : ''}`, 'aria-pressed': isActive('new'), onClick: onRow('new') }, h('span', null, h(Icon, { name: 'plus', size: 13 }), h('span', null, t('panel.addFeed'))), h('span', null)) : null,
      naming === ''
        ? h(FolderInput, { onDone: (value: string | null) => { setNaming(null); if (value) void store.addFolder(value) } })
        : h('button', { type: 'button', className: 'news-feed-row add', onClick: () => setNaming('') }, h('span', null, h(Icon, { name: 'plus', size: 13 }), h('span', null, t('panel.addFolder'))), h('span', null)))
  }

  function Panel(): Node {
    const store = useNews(api)
    const ref = React.useRef<HTMLDivElement>(null)
    useAutoRefresh(api, ref)
    const [query, setQuery] = React.useState('')
    const [open, setOpen] = React.useState(api.settings.get().feedsFolded === false)
    const [shown, setShown] = React.useState(PAGE_SIZE)
    const [tagsOpen, setTagsOpen] = React.useState(false)
    const [feedQuery, setFeedQuery] = React.useState('')
    const feedInputRef = React.useRef<HTMLInputElement>(null)
    const inputRef = React.useRef<HTMLInputElement>(null)
    const feeds = store.feeds()
    const selection = store.selection()
    const tags = store.tags(), setTags = (next: readonly string[]) => store.setTags(next)
    React.useEffect(() => setShown(PAGE_SIZE), [query, selection, tags])
    const selected = store.articles(selection)
    const tagged = tags.length ? selected.filter(article => article.categories.some(category => tags.includes(category))) : selected
    const articles = matching(tagged, tagsOpen ? '' : query.trim())
    const showTags = (next: boolean) => { setTagsOpen(next); setQuery('') }
    const chooseTag = (tag: string) => () => setTags(tags.includes(tag) ? tags.filter(entry => entry !== tag) : [...tags, tag])
    const place = selection.length ? selection.map(key => selectionLabel(feeds, key, t('panel.ungrouped'))).join(', ') : t('panel.home')
    const summaries = api.settings.get().showSummaries !== false
    const enabled = feeds.filter(feed => feed.enabled)
    const loading = enabled.some(feed => { const state = store.state(feed.id); return state.status === 'loading' || state.status === 'idle' })
    const failures = enabled.filter(feed => store.state(feed.id).status === 'error')
    const editing = store.sources() !== null
    const showFeeds = (next: boolean) => { setOpen(next); void api.settings.set('feedsFolded', !next).catch(() => {}) }

    const body = (): Node => {
      if (!enabled.length) return h('div', { className: 'news-note' }, t('panel.noFeeds'))
      if (articles.length) return h(React.Fragment, null, articles.slice(0, shown).map(article => h(Row, { key: article.key, article, summaries })),
        articles.length > shown ? h('div', { className: 'news-note' }, h('button', { type: 'button', className: 'news-button', onClick: () => setShown(value => value + PAGE_SIZE) }, t('panel.more').replace('{count}', String(articles.length - shown)))) : null)
      if (loading) return h('div', { 'aria-busy': true }, [0, 1, 2, 3, 4].map(index => h('div', { key: index, className: 'news-row', style: { cursor: 'default' } },
        h('i', { className: 'news-skeleton', style: { width: '40%' } }), h('i', { className: 'news-skeleton', style: { width: '92%' } }), h('i', { className: 'news-skeleton', style: { width: '25%' } }))))
      if (query.trim()) return h('div', { className: 'news-note', role: 'status' }, t('panel.noMatch').replace('{value}', query.trim()))
      if (failures.length && !tags.length) return h('div', { className: 'news-note error', role: 'alert' }, failures.slice(0, 3).map(feed => h('span', { key: feed.id }, `${feed.name}: ${problem(store.state(feed.id).error)}`)))
      return h('div', { className: 'news-note' }, t('panel.empty'))
    }

    // The tags of what is shown as chips, the most used first, each with its count after a dot.
    const tagList = (): Node => {
      const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
      const shownTags = tagCounts(selected).filter(([tag]) => words.every(word => tag.toLocaleLowerCase().includes(word)))
      if (!shownTags.length) return h('div', { className: 'news-note' }, words.length ? t('panel.noMatch').replace('{value}', query.trim()) : t('panel.noTags'))
      return h('div', { className: 'news-tag-cloud', role: 'group', 'aria-label': t('panel.tags') },
        shownTags.map(([tag, total]) => h('button', { key: tag, type: 'button', className: `news-tag-chip${tags.includes(tag) ? ' active' : ''}`, 'aria-pressed': tags.includes(tag), onClick: chooseTag(tag) },
          h('span', null, tag), h('span', { className: 'news-tag-count' }, String(total)))))
    }

    return h('div', { ref, className: 'news-panel' },
      h('div', { className: 'panel-header' },
        h('span', { className: 'panel-header-title' }, t('manifest.name')),
        h('div', { className: 'news-panel-actions' },
          h('button', { type: 'button', className: 'panel-tool-btn', title: t('panel.refresh'), 'aria-label': t('panel.refresh'), 'aria-busy': store.busy() || undefined, onClick: () => void store.refresh(true) },
            h(Icon, { name: 'refresh', size: 14, spin: store.busy() })),
          h('button', { type: 'button', className: `panel-tool-btn news-feeds-toggle${open ? ' active' : ''}`, title: t('panel.feeds'), 'aria-label': t('panel.feeds'), 'aria-pressed': open, onClick: () => showFeeds(!open) },
            h(Icon, { name: 'rss', size: 14 })),
          h('button', {
            type: 'button', className: 'plugin-open-page', title: t('menu.openPage'), 'aria-label': t('menu.openPage'),
            onClick: (event: MouseEvent) => openNewsPage(api, t, api.ui.hasModKey(event)),
            onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openNewsPage(api, t, true) } }
          }))),
      h('div', { className: 'news-panel-body' },
        open
          ? h(React.Fragment, null,
            h('div', { className: 'search-field-row news-panel-search top' },
              h('label', { className: 'search-field' },
                h('span', { className: 'search-field-icon', 'aria-hidden': true }, h(Icon, { name: 'search', size: 14 })),
                h('input', {
                  ref: feedInputRef, className: 'search-field-input', type: 'text', value: feedQuery, placeholder: t('panel.searchFeeds'), 'aria-label': t('panel.searchFeeds'), spellCheck: false, autoComplete: 'off',
                  onChange: (event: Event) => setFeedQuery((event.target as HTMLInputElement).value),
                  onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Escape' && feedQuery) { event.preventDefault(); setFeedQuery('') } }
                }),
                feedQuery ? h('button', { type: 'button', className: 'search-field-action', title: t('panel.clear'), 'aria-label': t('panel.clear'), onClick: () => { setFeedQuery(''); feedInputRef.current?.focus() } }, h(Icon, { name: 'close', size: 12 })) : null),
              // The settings button turns the tree into the source list; the chosen feed opens in the page's editor.
              h('button', {
                type: 'button', className: `panel-tool-btn news-sources-toggle${editing ? ' active' : ''}`, title: t('panel.editSources'), 'aria-label': t('panel.editSources'), 'aria-pressed': editing,
                onClick: () => { if (editing) store.openSources(null); else { store.openSources({ feed: '', group: '' }); openNewsPage(api, t, false) } }
              }, h(Icon, { name: 'settings', size: 14 }))),
            h(FeedsSection, { feeds, selection, query: feedQuery, editing, onPicked: () => showFeeds(false) }))
          : h(React.Fragment, null,
            h('div', { className: 'news-panel-info' },
              h('button', { type: 'button', className: 'news-panel-place', 'aria-haspopup': 'true', onClick: () => showFeeds(true) },
                h(Icon, { name: selection.length ? (selection.some(key => key.startsWith('group:')) ? 'folder' : 'rss') : 'home', size: 13 }),
                h('span', { className: 'news-panel-info-text', role: 'status' },
                  h('strong', null, place),
                  ...tags.map(tag => h('span', { key: tag, className: 'news-info-tag' }, ` · #${tag}`)),
                  ` · ${articles.length === 1 ? t('panel.oneArticle') : t('settings.articles').replace('{count}', String(articles.length))}`)),
              tags.length ? h('button', { type: 'button', className: 'news-info-clear', title: t('panel.clearTags'), 'aria-label': t('panel.clearTags'), onClick: () => setTags([]) }, h(Icon, { name: 'close', size: 12 })) : null),
            h('div', { className: 'search-field-row news-panel-search' },
              h('label', { className: 'search-field' },
                h('span', { className: 'search-field-icon', 'aria-hidden': true }, h(Icon, { name: 'search', size: 14 })),
                h('input', {
                  ref: inputRef, className: 'search-field-input', type: 'text', value: query, placeholder: t(tagsOpen ? 'panel.searchTags' : 'panel.search'), 'aria-label': t(tagsOpen ? 'panel.searchTags' : 'panel.search'), spellCheck: false, autoComplete: 'off',
                  onChange: (event: Event) => setQuery((event.target as HTMLInputElement).value),
                  onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Escape') { if (query) { event.preventDefault(); setQuery('') } else if (tagsOpen) { event.preventDefault(); showTags(false) } } }
                }),
                query ? h('button', { type: 'button', className: 'search-field-action', title: t('panel.clear'), 'aria-label': t('panel.clear'), onClick: () => { setQuery(''); inputRef.current?.focus() } }, h(Icon, { name: 'close', size: 12 })) : null),
              h('button', { type: 'button', className: `panel-tool-btn news-tags-toggle${tagsOpen ? ' active' : ''}${tags.length ? ' filtering' : ''}`, title: t('panel.tags'), 'aria-label': t('panel.tags'), 'aria-pressed': tagsOpen, onClick: () => showTags(!tagsOpen) }, h(Icon, { name: 'tag', size: 14 }))),
            tagsOpen ? tagList() : h('div', { className: 'news-list', role: 'list', 'aria-label': t('panel.articles') }, body()))))
  }

  api.registerView('news.panel', Panel)
}
