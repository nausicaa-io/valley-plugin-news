/**
 * `news.page` (main workspace): the sidebar's articles with room to read, as a list or a newspaper grid (the bar's
 * toggle, kept in `pageLayout`). The list sets one article per row like ETH News' overview: source, the title, the
 * teaser and the date, with the article's picture beside it when the feed has one. The grid sets them like a front
 * page (`frontPage`): the newest pictured article leads with the next four headlines in a column beside it, then
 * "Latest" lays the other pictured articles out as even cards, then "More headlines" sets the articles without a
 * picture in newspaper columns. Cards name their
 * source above the title and carry the article's categories as tags; a tag filters the page by it. The bar stays at
 * the top (37px + its line); its search is one icon like Cinema's and Music's that turns the title into the field (⌘F
 * too) and closes as ×; then the list/grid toggle and Refresh. While the sidebar edits its sources (the Feeds view's
 * settings button, or a folder's or feed's menu) the page shows the Sources editor (`sources.tsx`). It follows the sidebar's feed selection, publishes its footer details, and its tab is titled
 * after that selection.
 */
import type { MainWorkspaceViewProps, ValleyPluginApi } from '@valley/plugin-sdk'
import { newsStore, selectionLabel, useNews, type NewsArticle } from './store'
import { useAutoRefresh, matching } from './panel'
import { createNewsViews, type NewsContext, type Translate } from './views'
import { publishPageDetails } from './details'
import { createSources } from './sources'

export const PAGE_CSS = `
.news-page { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--background-color, transparent); }
.news-page-bar { display: grid; grid-template-columns: 1fr minmax(0, max-content) 1fr; align-items: center; gap: 8px; flex: none; height: var(--app-bar-height, 38px); box-sizing: border-box; padding: 0 calc(var(--plugin-actions-offset, 36px) + 6px) 0 calc(var(--plugin-navigation-offset, 60px) + 6px); border-bottom: 1px solid var(--border-light); }
.news-page-bar-search, .news-page-bar-search:is(:hover, :focus-within) { grid-column: 1 / 3; display: flex; align-items: center; gap: 6px; width: auto; min-width: 0; overflow: hidden; height: var(--search-field-height, 26px); box-sizing: border-box; border: none; border-radius: 0; outline: none; background: transparent; box-shadow: none; }
.news-page-bar-search .search-field-icon { display: flex; color: var(--search-field-placeholder, var(--text-secondary)); }
.news-page-bar-search .search-field-input { flex: 1 0 80px; min-width: 80px; }
.news-search-more { flex: none; color: var(--accent-color); font-size: var(--smaller-font-size); font-weight: 600; font-variant-numeric: tabular-nums; }
.news-search-tag { display: inline-flex; align-items: center; gap: 4px; flex: 0 1 auto; min-width: 0; max-width: 180px; height: 20px; padding: 0 4px 0 8px; border: 0; border-radius: 10px; background: var(--accent-tint-bg); color: var(--accent-color); font: inherit; font-size: var(--smaller-font-size); font-weight: 600; cursor: pointer; }
.news-search-tag span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-page-bar h1 { grid-column: 2; min-width: 0; margin: 0; color: var(--title-color); font-size: var(--normal-font-size, 1rem); font-weight: 600; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-page-bar .news-page-side { grid-column: 3; display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
.news-layout-toggle { display: flex; align-items: center; gap: 2px; }
.news-bar-sep { flex: none; width: 1px; height: 18px; margin: 0 5px; background: var(--border-light); }
.news-layout-toggle .panel-tool-btn.active { background: var(--hover-bg); color: var(--title-color); }
.news-page-body { flex: 1; min-height: 0; overflow-y: auto; container-type: inline-size; }
.news-page-inner { max-width: 920px; margin: 0 auto; padding: 4px 24px 32px; box-sizing: border-box; }
.news-page-inner.grid { max-width: 1240px; }
.news-front { display: grid; gap: 34px; padding: 22px 0 8px; }
.news-top { display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(0, 1fr); gap: 32px; padding-bottom: 32px; border-bottom: 1px solid var(--border-light); }
.news-top-main { display: flex; flex-direction: column; gap: 28px; min-width: 0; }
.news-top-subs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; padding-top: 24px; border-top: 1px solid var(--border-light); }
.news-top-side { display: flex; flex-direction: column; min-width: 0; }
.news-section-label { display: flex; align-items: center; gap: 12px; margin: 0 0 16px; color: var(--text-secondary); font-size: var(--smaller-font-size); font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.news-section-label::after { content: ''; flex: 1; height: 1px; background: var(--border-light); }
.news-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 30px 24px; }
.news-briefs { column-width: 250px; column-gap: 32px; column-rule: 1px solid var(--border-light); }
.news-tile { display: flex; flex-direction: column; gap: 12px; min-width: 0; color: var(--text-color); text-align: left; cursor: pointer; }
.news-tile:focus-visible { outline: 2px solid var(--accent-color); outline-offset: 4px; border-radius: 4px; }
.news-tile:hover h3 { color: var(--accent-color); }
.news-tile-text { display: grid; align-content: start; gap: 6px; min-width: 0; }
.news-tile h3 { margin: 0; color: var(--title-color); font-size: 1rem; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; transition: color 120ms ease-out; }
.news-tile p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; margin: 0; color: var(--text-secondary); font-size: var(--small-font-size); line-height: 1.45; }
.news-tile-image { width: 100%; aspect-ratio: 3 / 2; border-radius: 4px; overflow: hidden; background: var(--hover-bg); }
.news-tile-image img { display: block; width: 100%; height: 100%; object-fit: cover; }
.news-tile.lead { gap: 16px; }
.news-tile.lead .news-tile-image { aspect-ratio: 16 / 9; }
.news-tile.lead h3 { font-size: 1.75rem; line-height: 1.18; letter-spacing: -0.01em; }
.news-tile.lead p { -webkit-line-clamp: 4; color: var(--text-color); font-size: var(--normal-font-size, 1rem); line-height: 1.55; }
.news-tile.side { padding: 16px 0; border-top: 1px solid var(--border-light); }
.news-tile.side:first-child { padding-top: 0; border-top: 0; }
.news-tile.side h3 { font-size: 1.05rem; }
.news-tile.side p { -webkit-line-clamp: 2; }
.news-tile.card h3 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
.news-tile.brief { break-inside: avoid; padding: 14px 0; border-top: 1px solid var(--border-light); }
.news-tile.brief p { -webkit-line-clamp: 2; }
.news-tags { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
.news-tag { max-width: 100%; height: 20px; padding: 0 8px; border: 0; border-radius: 10px; background: var(--hover-bg); color: var(--text-secondary); font: inherit; font-size: var(--smaller-font-size); line-height: 20px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.news-tag:hover { background: var(--accent-tint-bg); color: var(--accent-color); }
.news-tag.active { background: var(--accent-tint-bg); color: var(--accent-color); font-weight: 600; }
.news-card { display: grid; grid-template-columns: minmax(0, 1fr) 176px; gap: 20px; width: 100%; box-sizing: border-box; margin: 0; padding: 18px 0; border-top: 1px solid var(--border-light); color: var(--text-color); text-align: left; cursor: pointer; }
.news-card.no-image { grid-template-columns: minmax(0, 1fr); }
.news-card:first-child { border-top: 0; }
.news-card:hover h3 { color: var(--accent-color); }
.news-card:focus-visible { outline: 2px solid var(--accent-color); outline-offset: 2px; }
.news-card-text { display: grid; align-content: start; gap: 6px; min-width: 0; }
.news-card h3 { margin: 0; color: var(--title-color); font-size: 1.12rem; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; transition: color 120ms ease-out; }
.news-card p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; margin: 0; color: var(--text-color); line-height: 1.5; }
.news-card-meta { color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-card-image { width: 176px; aspect-ratio: 16 / 10; border-radius: 4px; overflow: hidden; background: var(--hover-bg); }
.news-card-image img { display: block; width: 100%; height: 100%; object-fit: cover; }
.news-page-empty { padding: 60px 20px; color: var(--text-secondary); text-align: center; }
@container (max-width: 760px) {
  .news-top { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .news-tile.lead .news-tile-image { aspect-ratio: 21 / 9; }
  .news-tile.lead h3 { font-size: 1.5rem; }
  .news-top-side { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 0 24px; }
  .news-tile.side, .news-tile.side:first-child { padding: 14px 0; border-top: 1px solid var(--border-light); }
}
@container (max-width: 470px) {
  .news-front { gap: 26px; padding-top: 14px; }
  .news-top-subs { grid-template-columns: minmax(0, 1fr); gap: 0; padding-top: 0; }
  .news-tile.lead h3 { font-size: 1.3rem; }
  .news-cards { grid-template-columns: minmax(0, 1fr); gap: 0; }
  .news-tile.card { display: grid; grid-template-columns: minmax(0, 1fr) 96px; gap: 12px; align-items: start; padding: 14px 0; border-top: 1px solid var(--border-light); }
  .news-tile.card .news-tile-image { order: 2; aspect-ratio: 1; }
}
@container (max-width: 560px) {
  .news-page-inner { padding: 4px 12px 24px; }
  .news-card { grid-template-columns: minmax(0, 1fr) 96px; gap: 12px; padding: 14px 0; }
  .news-card-image { width: 96px; aspect-ratio: 1; }
  .news-card h3 { font-size: 1rem; }
}
@media (prefers-reduced-motion: reduce) { .news-card h3, .news-tile h3 { transition: none; } }
`

export function openNewsPage(api: ValleyPluginApi, t: Translate, newTab: boolean): void {
  const store = newsStore(api)
  api.workspace.openMainTab({ title: pageTitle(store.feeds(), store.selection(), t), newTab })
}
export type PageLayout = 'list' | 'grid'
type TileSize = 'lead' | 'side' | 'card' | 'brief'

/**
 * How the grid sets the articles, newest first: the first pictured article leads (the first article without any
 * picture), the next four headlines stand beside it, two more sit under the lead, the other pictured articles are
 * cards and the rest briefs.
 */
export function frontPage<T extends { image: string }>(articles: readonly T[]): { lead: T | null; side: T[]; subs: T[]; cards: T[]; briefs: T[] } {
  const leadIndex = Math.max(0, articles.findIndex(article => article.image))
  const lead = articles[leadIndex] ?? null
  const rest = articles.filter((_, index) => index !== leadIndex)
  const side = rest.slice(0, 4), after = rest.slice(4)
  // Two more stories fill the lead's column under it, so it ends level with the headlines beside it: pictured ones first.
  const subs = [...after.filter(article => article.image), ...after.filter(article => !article.image)].slice(0, 2)
  const left = after.filter(article => !subs.includes(article))
  return { lead, side, subs, cards: left.filter(article => article.image), briefs: left.filter(article => !article.image) }
}

function pageTitle(feeds: ReturnType<ReturnType<typeof newsStore>['feeds']>, selection: readonly string[], t: Translate): string {
  return selection.length ? selection.map(key => selectionLabel(feeds, key, t('panel.ungrouped'))).join(', ') : t('manifest.name')
}

export function registerNewsPage(api: ValleyPluginApi, context: NewsContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon, when, fullDate, openArticle, articleMenu } = createNewsViews(api, context)

  /** The picture, asked of the backend once the card is near the screen (the sandbox shows no remote images). */
  function Picture({ url, className = 'news-card-image' }: { url: string; className?: string }): Node | null {
    const ref = React.useRef<HTMLDivElement>(null)
    const [source, setSource] = React.useState<string | null>(null)
    const [failed, setFailed] = React.useState(false)
    React.useEffect(() => {
      const element = ref.current, view = element?.ownerDocument.defaultView
      if (!element) return
      let alive = true
      const load = () => { api.backend.call<string>('image', { url }).then(uri => { if (alive) setSource(uri) }, () => { if (alive) setFailed(true) }) }
      if (!view || typeof view.IntersectionObserver !== 'function') { load(); return () => { alive = false } }
      const observer = new view.IntersectionObserver(entries => { if (entries[entries.length - 1]?.isIntersecting) { observer.disconnect(); load() } }, { rootMargin: '400px' })
      observer.observe(element)
      return () => { alive = false; observer.disconnect() }
    }, [url])
    if (failed) return null
    return h('div', { ref, className, 'aria-hidden': true }, source ? h('img', { src: source, alt: '', draggable: false }) : null)
  }

  /** What a card or tile does on click, middle click, Enter and right click. */
  const itemProps = (article: NewsArticle, className: string) => {
    const store = newsStore(api)
    return {
      className, role: 'listitem', tabIndex: 0,
      onClick: (event: MouseEvent) => openArticle(article, api.ui.hasModKey(event)),
      onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openArticle(article, true) } },
      onKeyDown: (event: KeyboardEvent) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); openArticle(article, api.ui.hasModKey(event)) } },
      onContextMenu: (event: MouseEvent) => { event.preventDefault(); void articleMenu(article, event, key => store.select([key])) }
    }
  }

  /** The article's categories; a click filters the page by one (again: shows everything). */
  function Tags({ article, active, onTag }: { article: NewsArticle; active: readonly string[]; onTag: (tag: string) => void }): Node | null {
    if (!article.categories.length) return null
    return h('span', { className: 'news-tags' }, article.categories.map(tag => h('button', {
      key: tag, type: 'button', className: `news-tag${active.includes(tag) ? ' active' : ''}`, 'aria-pressed': active.includes(tag), 'aria-label': t('page.tag').replace('{value}', tag),
      onClick: (event: MouseEvent) => { event.stopPropagation(); onTag(tag) },
      onKeyDown: (event: KeyboardEvent) => event.stopPropagation()
    }, tag)))
  }

  const Card = React.memo(function Card({ article, tag, onTag }: { article: NewsArticle; tag: readonly string[]; onTag: (tag: string) => void }): Node {
    const meta = [when(article.date), article.author].filter(Boolean).join(' · ')
    return h('div', itemProps(article, `news-card${article.image ? '' : ' no-image'}`),
      h('span', { className: 'news-card-text' },
        h('span', { className: 'news-kicker' }, article.feedName),
        h('h3', null, article.title),
        article.summary ? h('p', null, article.summary) : null,
        h(Tags, { article, active: tag, onTag }),
        meta ? h('span', { className: 'news-card-meta', title: fullDate(article.date) || undefined }, meta) : null),
      article.image ? h(Picture, { url: article.image }) : null)
  })

  const Tile = React.memo(function Tile({ article, size, tag, onTag }: { article: NewsArticle; size: TileSize; tag: readonly string[]; onTag: (tag: string) => void }): Node {
    const meta = [when(article.date), article.author].filter(Boolean).join(' · ')
    return h('div', itemProps(article, `news-tile ${size}`),
        article.image && (size === 'lead' || size === 'card') ? h(Picture, { url: article.image, className: 'news-tile-image' }) : null,
      h('span', { className: 'news-tile-text' },
        h('span', { className: 'news-kicker' }, article.feedName),
        h('h3', null, article.title),
        article.summary ? h('p', null, article.summary) : null,
        h(Tags, { article, active: tag, onTag }),
        meta ? h('span', { className: 'news-card-meta', title: fullDate(article.date) || undefined }, meta) : null))
  })

  function Front({ articles, tag, onTag }: { articles: NewsArticle[]; tag: readonly string[]; onTag: (tag: string) => void }): Node {
    const { lead, side, subs, cards, briefs } = frontPage(articles)
    const tile = (article: NewsArticle, size: TileSize) => h(Tile, { key: article.key, article, size, tag, onTag })
    return h('div', { className: 'news-front', role: 'list', 'aria-label': t('panel.articles') },
      lead ? h('section', { className: 'news-top', role: 'presentation' },
        h('div', { className: 'news-top-main', role: 'presentation' }, tile(lead, 'lead'), subs.length ? h('div', { className: 'news-top-subs', role: 'presentation' }, subs.map(article => tile(article, 'card'))) : null),
        side.length ? h('div', { className: 'news-top-side', role: 'presentation' }, side.map(article => tile(article, 'side'))) : null) : null,
      cards.length ? h('section', { role: 'presentation' }, h('h2', { className: 'news-section-label' }, t('page.latest')), h('div', { className: 'news-cards', role: 'presentation' }, cards.map(article => tile(article, 'card')))) : null,
      briefs.length ? h('section', { role: 'presentation' }, h('h2', { className: 'news-section-label' }, t('page.more')), h('div', { className: 'news-briefs', role: 'presentation' }, briefs.map(article => tile(article, 'brief')))) : null)
  }

  const { Sources } = createSources(api, context)

  function Page({ instanceId }: MainWorkspaceViewProps): Node {
    const store = useNews(api)
    const ref = React.useRef<HTMLDivElement>(null)
    const input = React.useRef<HTMLInputElement>(null)
    useAutoRefresh(api, ref)
    const [query, setQuery] = React.useState('')
    const [open, setOpen] = React.useState(false)
    const [shown, setShown] = React.useState(100)
    const [layout, setLayout] = React.useState<PageLayout>(api.settings.get().pageLayout === 'grid' ? 'grid' : 'list')
    const sources = store.sources()
    const choose = (next: PageLayout) => { setLayout(next); if (sources) store.openSources(null); void api.settings.set('pageLayout', next).catch(() => {}) }
    const feeds = store.feeds(), selection = store.selection()
    const title = pageTitle(feeds, selection, t)
    // The tags are the store's, shared with the sidebar: choosing one there or here filters both.
    const tag = store.tags()
    const searching = open || Boolean(query) || tag.length > 0
    const onTag = React.useCallback((next: string) => { const current = store.tags(); store.setTags(current.includes(next) ? current.filter(entry => entry !== next) : [...current, next]) }, [store])
    const close = () => { setQuery(''); store.setTags([]); setOpen(false) }
    React.useEffect(() => { api.workspace.setMainTabTitle(title, instanceId) }, [title, instanceId])
    React.useEffect(() => setShown(100), [query, tag, selection])
    React.useEffect(() => { if (open) input.current?.focus() }, [open])
    React.useEffect(() => {
      const doc = ref.current?.ownerDocument
      if (!doc) return
      const onKey = (event: KeyboardEvent) => {
        if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'f') { event.preventDefault(); setOpen(true); input.current?.focus() }
      }
      doc.addEventListener('keydown', onKey)
      return () => doc.removeEventListener('keydown', onKey)
    }, [])
    const all = store.articles(selection)
    const tagged = React.useMemo(() => tag.length ? all.filter(article => article.categories.some(category => tag.includes(category))) : all, [all, tag])
    const articles = React.useMemo(() => matching(tagged, query.trim()), [tagged, query])
    React.useEffect(() => { publishPageDetails(instanceId, { articles, layout, query, tags: tag }) }, [instanceId, articles, layout, query, tag])
    React.useEffect(() => () => publishPageDetails(instanceId, null), [instanceId])
    const busy = store.busy()
    const empty = busy ? t('page.loading') : query.trim() ? t('panel.noMatch').replace('{value}', query.trim()) : tag.length ? t('panel.noMatch').replace('{value}', tag.map(entry => `#${entry}`).join(' ')) : t('panel.empty')
    return h('div', { ref, className: 'news-page' },
      h('div', { className: `news-page-bar${searching ? ' searching' : ''}` },
        searching
          ? h('label', { className: 'search-field news-page-bar-search' },
            h('span', { className: 'search-field-icon', 'aria-hidden': true }, h(Icon, { name: 'search', size: 14 })),
            // Two chips at most, the rest as +N: the field keeps its room and never runs under the bar's buttons.
            ...tag.slice(0, 2).map(entry => h('button', { key: entry, type: 'button', className: 'news-search-tag', title: t('panel.clear'), 'aria-label': `${t('page.tag').replace('{value}', entry)}: ${t('panel.clear')}`, onClick: () => { onTag(entry); input.current?.focus() } },
              h('span', null, `#${entry}`), h(Icon, { name: 'close', size: 10 }))),
            tag.length > 2 ? h('span', { className: 'news-search-more', 'aria-label': tag.slice(2).map(entry => `#${entry}`).join(' ') }, `+${tag.length - 2}`) : null,
            h('input', {
              ref: input, className: 'search-field-input', type: 'text', value: query, placeholder: t('panel.search'), 'aria-label': t('panel.search'), spellCheck: false, autoComplete: 'off',
              onChange: (event: Event) => setQuery((event.target as HTMLInputElement).value),
              onBlur: () => { if (!query && !tag.length) setOpen(false) },
              onKeyDown: (event: KeyboardEvent) => {
                if (event.key === 'Escape') { event.preventDefault(); close() }
                else if (event.key === 'Backspace' && !query && tag.length) store.setTags(tag.slice(0, -1))
              }
            }))
          : h('h1', null, sources ? t('page.sources') : title),
        h('div', { className: 'news-page-side' },
          // One button in one place, as Cinema's: the search glyph opens the field, the same button closes it as ×.
          searching
            ? h('button', { type: 'button', className: 'panel-tool-btn news-search-btn', title: t('panel.clear'), 'aria-label': t('panel.clear'), onMouseDown: (event: MouseEvent) => event.preventDefault(), onClick: close }, h(Icon, { name: 'close', size: 14 }))
            : h('button', { type: 'button', className: 'panel-tool-btn news-search-btn', title: t('panel.search'), 'aria-label': t('panel.search'), onClick: () => { setOpen(true); if (sources) store.openSources(null) } }, h(Icon, { name: 'search', size: 14 })),
          h('span', { className: 'news-bar-sep', 'aria-hidden': true }),
          h('div', { className: 'news-layout-toggle', role: 'group', 'aria-label': t('page.layout') },
            ...(['list', 'grid'] as const).map(value => h('button', {
              key: value, type: 'button', className: `panel-tool-btn${layout === value ? ' active' : ''}`, 'aria-pressed': layout === value,
              title: t(value === 'list' ? 'page.layoutList' : 'page.layoutGrid'), 'aria-label': t(value === 'list' ? 'page.layoutList' : 'page.layoutGrid'), onClick: () => choose(value)
            }, h(Icon, { name: value, size: 14 })))),
          h('span', { className: 'news-bar-sep', 'aria-hidden': true }),
          h('button', { type: 'button', className: 'panel-tool-btn', title: t('panel.refresh'), 'aria-label': t('panel.refresh'), onClick: () => void store.refresh(true) }, h(Icon, { name: 'refresh', size: 14, spin: busy })))),
      h('div', { className: 'news-page-body' }, sources ? h(Sources, { instanceId }) :
        h('div', { className: `news-page-inner${layout === 'grid' ? ' grid' : ''}` },
          articles.length
            ? h('div', null,
              layout === 'grid'
                ? h(Front, { articles: articles.slice(0, shown), tag, onTag })
                : h('div', { role: 'list', 'aria-label': t('panel.articles') }, articles.slice(0, shown).map(article => h(Card, { key: article.key, article, tag, onTag }))),
              articles.length > shown ? h('div', { className: 'news-page-empty' }, h('button', { type: 'button', className: 'news-button', onClick: () => setShown(value => value + 100) }, t('panel.more').replace('{count}', String(articles.length - shown)))) : null)
            : h('div', { className: 'news-page-empty', role: 'status' }, empty))))
  }

  api.registerView('news.page', Page)
}
