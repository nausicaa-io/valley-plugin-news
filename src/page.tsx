/**
 * `news.page` (main workspace): the sidebar's articles with room to read, one per row like ETH News' overview:
 * source and category, the title, the teaser and the date, with the article's picture beside it when the feed has
 * one. It follows the sidebar's feed selection, has its own search, and its tab is titled after that selection.
 */
import type { MainWorkspaceViewProps, ValleyPluginApi } from '@valley/plugin-sdk'
import { newsStore, selectionLabel, useNews, type NewsArticle } from './store'
import { useAutoRefresh, matching } from './panel'
import { createNewsViews, type NewsContext, type Translate } from './views'

export const PAGE_CSS = `
.news-page { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--background-color, transparent); }
.news-page-bar { display: flex; align-items: center; gap: 8px; flex: none; height: var(--app-bar-height, 38px); box-sizing: border-box; padding: 0 calc(var(--plugin-actions-offset, 36px) + 6px) 0 calc(var(--plugin-navigation-offset, 60px) + 6px); border-bottom: 1px solid var(--border-light); }
.news-page-bar h1 { flex: 1; min-width: 0; margin: 0; color: var(--title-color); font-size: var(--normal-font-size, 1rem); font-weight: 600; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-page-bar .news-page-side { display: flex; justify-content: flex-end; width: 28px; flex: none; }
.news-page-body { flex: 1; min-height: 0; overflow-y: auto; container-type: inline-size; }
.news-page-inner { max-width: 920px; margin: 0 auto; padding: 8px 24px 32px; box-sizing: border-box; }
.news-page-search { display: flex; padding: 12px 0; }
.news-page-search .search-field { flex: 1; width: auto; }
.news-page-search .search-field-icon { display: flex; color: var(--search-field-placeholder, var(--text-secondary)); }
.news-card { display: grid; grid-template-columns: minmax(0, 1fr) 176px; gap: 20px; width: 100%; box-sizing: border-box; margin: 0; padding: 18px 0; border: 0; border-top: 1px solid var(--border-light); background: transparent; color: var(--text-color); font: inherit; text-align: left; cursor: pointer; }
.news-card.no-image { grid-template-columns: minmax(0, 1fr); }
.news-card:hover h3 { color: var(--accent-color); }
.news-card:focus-visible { outline: 2px solid var(--accent-color); outline-offset: 2px; }
.news-card-text { display: grid; align-content: start; gap: 6px; min-width: 0; }
.news-card h3 { margin: 0; color: var(--title-color); font-size: 1.12rem; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; transition: color 120ms ease-out; }
.news-card p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; margin: 0; color: var(--text-color); line-height: 1.5; }
.news-card-meta { color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-card-image { width: 176px; aspect-ratio: 16 / 10; border-radius: 4px; overflow: hidden; background: var(--hover-bg); }
.news-card-image img { display: block; width: 100%; height: 100%; object-fit: cover; }
.news-page-empty { padding: 60px 20px; color: var(--text-secondary); text-align: center; }
@container (max-width: 560px) {
  .news-page-inner { padding: 4px 12px 24px; }
  .news-card { grid-template-columns: minmax(0, 1fr) 96px; gap: 12px; padding: 14px 0; }
  .news-card-image { width: 96px; aspect-ratio: 1; }
  .news-card h3 { font-size: 1rem; }
}
@media (prefers-reduced-motion: reduce) { .news-card h3 { transition: none; } }
`

export function openNewsPage(api: ValleyPluginApi, t: Translate, newTab: boolean): void {
  const store = newsStore(api)
  api.workspace.openMainTab({ title: pageTitle(store.feeds(), store.selection(), t), newTab })
}
function pageTitle(feeds: ReturnType<ReturnType<typeof newsStore>['feeds']>, selection: readonly string[], t: Translate): string {
  return selection.length ? selection.map(key => selectionLabel(feeds, key, t('panel.ungrouped'))).join(', ') : t('manifest.name')
}

export function registerNewsPage(api: ValleyPluginApi, context: NewsContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon, when, fullDate, kicker, openArticle, articleMenu } = createNewsViews(api, context)

  /** The picture, asked of the backend once the card is near the screen (the sandbox shows no remote images). */
  function Picture({ url }: { url: string }): Node | null {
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
    return h('div', { ref, className: 'news-card-image', 'aria-hidden': true }, source ? h('img', { src: source, alt: '', draggable: false }) : null)
  }

  const Card = React.memo(function Card({ article }: { article: NewsArticle }): Node {
    const store = newsStore(api)
    const meta = [when(article.date), article.author].filter(Boolean).join(' · ')
    return h('button', {
      type: 'button', className: `news-card${article.image ? '' : ' no-image'}`, role: 'listitem', title: article.link || undefined,
      onClick: (event: MouseEvent) => openArticle(article, api.ui.hasModKey(event)),
      onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openArticle(article, true) } },
      onContextMenu: (event: MouseEvent) => { event.preventDefault(); void articleMenu(article, event, key => store.select([key])) }
    },
    h('span', { className: 'news-card-text' },
      h('span', { className: 'news-kicker' }, kicker(article)),
      h('h3', null, article.title),
      article.summary ? h('p', null, article.summary) : null,
      meta ? h('span', { className: 'news-card-meta', title: fullDate(article.date) || undefined }, meta) : null),
    article.image ? h(Picture, { url: article.image }) : null)
  })

  function Page({ instanceId }: MainWorkspaceViewProps): Node {
    const store = useNews(api)
    const ref = React.useRef<HTMLDivElement>(null)
    useAutoRefresh(api, ref)
    const [query, setQuery] = React.useState('')
    const [shown, setShown] = React.useState(100)
    const feeds = store.feeds(), selection = store.selection()
    const title = pageTitle(feeds, selection, t)
    React.useEffect(() => { api.workspace.setMainTabTitle(title, instanceId) }, [title, instanceId])
    React.useEffect(() => setShown(100), [query, selection])
    const articles = matching(store.articles(selection), query.trim())
    const busy = store.busy()
    return h('div', { ref, className: 'news-page' },
      h('div', { className: 'news-page-bar' },
        h('h1', null, title),
        h('div', { className: 'news-page-side' },
          h('button', { type: 'button', className: 'panel-tool-btn', title: t('panel.refresh'), 'aria-label': t('panel.refresh'), onClick: () => void store.refresh(true) }, h(Icon, { name: 'refresh', size: 14, spin: busy })))),
      h('div', { className: 'news-page-body' },
        h('div', { className: 'news-page-inner' },
          h('div', { className: 'news-page-search' },
            h('label', { className: 'search-field' },
              h('span', { className: 'search-field-icon', 'aria-hidden': true }, h(Icon, { name: 'search', size: 14 })),
              h('input', { className: 'search-field-input', type: 'text', value: query, placeholder: t('panel.search'), 'aria-label': t('panel.search'), spellCheck: false, onChange: (event: Event) => setQuery((event.target as HTMLInputElement).value) }))),
          articles.length
            ? h('div', { role: 'list', 'aria-label': t('panel.articles') }, articles.slice(0, shown).map(article => h(Card, { key: article.key, article })),
              articles.length > shown ? h('div', { className: 'news-page-empty' }, h('button', { type: 'button', className: 'news-button', onClick: () => setShown(value => value + 100) }, t('panel.more').replace('{count}', String(articles.length - shown)))) : null)
            : h('div', { className: 'news-page-empty', role: 'status' }, busy ? t('page.loading') : query.trim() ? t('panel.noMatch').replace('{value}', query.trim()) : t('panel.empty')))))
  }

  api.registerView('news.page', Page)
}
