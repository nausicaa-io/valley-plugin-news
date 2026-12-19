/**
 * Pieces every News view shares: icons, dates, error text, the article menu, the feed form (Sources editor and Settings)
 * and the editor's raw view of a feed's answer (its header's Raw data button).
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { hostOf, httpUrl, rulesProblem, type Feed, type FeedResult } from './feeds'
import { newsStore, type NewsArticle } from './store'
import { prettyRaw, rawKind, rawText, type RawLine } from './raw'
import type { RawAnswer } from './backend'

export type Translate = (key: string) => string
export interface NewsContext { t: Translate }

const ICONS = {
  refresh: ['M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5', 'M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16', 'M16 16h5v5'],
  plus: ['M12 5v14', 'M5 12h14'],
  close: ['M18 6 6 18', 'M6 6l12 12'],
  search: ['M21 21l-4.34-4.34', 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z'],
  chevron: ['M9 18l6-6-6-6'],
  external: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
  link: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
  alert: ['M12 9v4', 'M12 17h.01', 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z'],
  settings: ['M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  up: ['M18 15l-6-6-6 6'],
  down: ['M6 9l6 6 6-6'],
  copy: ['M8 8h12v12H8z', 'M16 8V4H4v12h4'],
  off: ['M2 2l20 20', 'M8.35 2.69A10 10 0 0 1 21.3 15.65', 'M19.08 19.08A10 10 0 1 1 4.92 4.92'],
  rss: ['M4 11a9 9 0 0 1 9 9', 'M4 4a16 16 0 0 1 16 16', 'M5 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'],
  home: ['M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8', 'M3 10a2 2 0 0 1 .71-1.53l7-6a2 2 0 0 1 2.58 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
  folder: ['M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z'],
  list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
  grid: ['M4 3h6a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M14 3h6a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M14 11h6a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z', 'M4 16h6a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z'],
  tag: ['M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z', 'M7.5 8a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z'],
  clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
  newspaper: ['M15 18h-5', 'M18 14h-8', 'M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2', 'M10 6h8v4h-8z'],
  spark: ['M12 3l1.9 5.8L20 10.7l-5 3.9 1.8 6.1L12 17.2l-4.8 3.5L9 14.6l-5-3.9 6.1-1.9z'],
  code: ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6'],
  book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
  trash: ['M3 6h18', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'],
  globe: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z']
} as const
export type IconName = keyof typeof ICONS

/** An icon as an image address, for the footer details the host draws. */
export const iconSrc = (name: IconName): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name].map(d => `<path d="${d}"/>`).join('')}</svg>`)}`

export const VIEWS_CSS = `
.news-icon { display: block; flex: none; }
.news-spin { animation: news-spin 0.9s linear infinite; }
@keyframes news-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .news-spin { animation: none; } }
.news-form { display: grid; gap: 8px; padding: 10px 12px 12px; border-bottom: 1px solid var(--border-light); }
.news-form label, .news-form-field { display: grid; gap: 3px; min-width: 0; color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-form input, .news-form textarea { width: 100%; box-sizing: border-box; min-width: 0; padding: 4px 8px; border: 1px solid var(--border-color, var(--border-light)); border-radius: var(--shell-control-radius, 6px); background: var(--background-color, transparent); color: var(--text-color); font: inherit; font-size: var(--small-font-size); outline: none; }
.news-form input { height: var(--search-field-height, 26px); }
.news-form textarea { min-height: 96px; max-height: 240px; overflow-y: auto; resize: vertical; font-family: var(--font-monospace, ui-monospace, monospace); font-size: var(--smaller-font-size); line-height: 1.45; tab-size: 2; }
.news-form input:focus, .news-form textarea:focus { border-color: var(--accent-color); }
.news-form .invalid { border-color: var(--tint-red-text, #d33); }
.news-form-field .combo-field, .news-form-field .select-field { width: 100%; min-width: 0; }
.news-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.news-form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.news-form-actions .grow { flex: 1; }
.news-button { height: var(--search-field-height, 26px); padding: 0 10px; border: 1px solid var(--border-color, var(--border-light)); border-radius: var(--shell-control-radius, 6px); background: transparent; color: var(--text-color); font: inherit; font-size: var(--small-font-size); cursor: pointer; white-space: nowrap; }
.news-button:hover:not(:disabled) { background: var(--hover-bg); }
.news-button:disabled { opacity: 0.5; cursor: default; }
.news-button.primary { border-color: var(--accent-color); background: var(--accent-color); color: var(--accent-button-text, #fff); }
.news-button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--accent-color) 88%, #000); }
.news-form-note { margin: 0; color: var(--text-secondary); font-size: var(--smaller-font-size); line-height: 1.4; overflow-wrap: anywhere; }
.news-form-note.error { color: var(--tint-red-text, #d33); }
.news-form-note.ok { color: var(--tint-green-text, var(--text-secondary)); }
.news-form-preview { margin: 0; padding: 0 0 0 14px; color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-form-preview li { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-folder-input { display: flex; align-items: center; gap: 6px; height: 26px; box-sizing: border-box; padding: 0 8px 0 22px; color: var(--text-secondary); }
.news-folder-input input { flex: 1; min-width: 0; height: var(--shell-control-mini, 20px); box-sizing: border-box; padding: 0 var(--space-1, 4px); border: var(--chrome-border-width, 1px) solid var(--accent-color); border-radius: var(--radius-sm, 4px); background: var(--surface-color-alt, var(--background-color)); color: var(--title-color); font: inherit; font-weight: 600; box-shadow: none; }
.news-folder-input input:is(:focus, :focus-visible) { outline: none; box-shadow: none; }
.news-form-preview.full { display: grid; gap: 0; padding: 0; list-style: none; border: 1px solid var(--border-light); border-radius: var(--shell-control-radius, 6px); }
.news-form-preview.full li { display: grid; gap: 2px; padding: 7px 10px; border-top: 1px solid var(--border-light); white-space: normal; }
.news-form-preview.full li:first-child { border-top: 0; }
.news-form-preview.full li > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-color); font-size: var(--small-font-size); }
.news-form-preview-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-form-rules { display: grid; gap: 3px; min-width: 0; }
.news-form-rules-head { display: flex; align-items: center; gap: 6px; min-height: 22px; color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-form-rules-head > span { flex: 1; min-width: 0; }
.news-form-rules-head .panel-tool-btn { width: 22px; height: 22px; }
.news-raw { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
.news-raw-head { display: flex; flex: none; align-items: center; gap: 8px; height: var(--app-bar-height, 38px); box-sizing: border-box; padding: 0 24px; border-bottom: 1px solid var(--border-light); background: var(--background-color, var(--surface-color)); }
.news-raw-head h3 { margin: 0; color: var(--title-color); font-size: var(--smaller-font-size); font-weight: 600; }
.news-raw-head .news-raw-meta { flex: 1; min-width: 0; overflow: hidden; color: var(--text-secondary); font-size: var(--smaller-font-size); text-overflow: ellipsis; white-space: nowrap; }
.news-raw-body { flex: 1; min-height: 0; overflow-y: auto; }
.news-raw-body > .news-form-note { padding: 0 24px; }
.news-raw-code { margin: 0; padding: 10px 0 24px; overflow-x: auto; color: var(--text-color); font-family: var(--font-monospace, ui-monospace, monospace); font-size: var(--smaller-font-size); line-height: 1.55; tab-size: 2; counter-reset: news-line; }
.news-raw-code > div { display: block; min-width: max-content; padding: 0 14px 0 0; white-space: pre; }
.news-raw-code > div::before { counter-increment: news-line; content: counter(news-line); display: inline-block; width: 4ch; margin-right: 14px; padding-right: 8px; color: var(--text-faint, var(--text-secondary)); opacity: 0.6; text-align: right; user-select: none; }
.news-raw-code .tag, .news-raw-code .key { color: var(--accent-color); }
.news-raw-code .attr { color: var(--tint-purple-text, var(--text-secondary)); }
.news-raw-code .string { color: var(--tint-green-text, var(--text-color)); }
.news-raw-code .number, .news-raw-code .literal { color: var(--tint-orange-text, var(--text-color)); }
.news-raw-code .punct { color: var(--text-secondary); }
.news-raw .news-form-actions { justify-content: center; padding-bottom: 24px; }
`

export const RULES_EXAMPLE = `{
  "format": "json",
  "items": "articles",
  "title": "headline",
  "link": "url | shareURL",
  "date": "publishedAt",
  "summary": "teaser",
  "image": "image.url",
  "category": "section",
  "ignoreCategories": ["News"]
}`

export function createNewsViews(api: ValleyPluginApi, { t }: NewsContext) {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>

  function Icon({ name, size = 15, spin = false }: { name: IconName; size?: number; spin?: boolean }): Node {
    return h('svg', { className: `news-icon${spin ? ' news-spin' : ''}`, width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
      ...ICONS[name].map((d, index) => h('path', { key: index, d })))
  }

  /** The text for a backend or rule error (`key` or `key:value`). */
  const problem = (message: string): string => {
    const at = message.indexOf(':')
    const key = at > 0 ? message.slice(0, at) : message, value = at > 0 ? message.slice(at + 1) : ''
    const text = t(key)
    return (text === key ? t('feed.unreachable') : text).replace('{value}', value)
  }

  // Formatters are costly to build and every row asks for one: one per language and options.
  const formats = new Map<string, Intl.DateTimeFormat | Intl.RelativeTimeFormat>()
  const dateFormat = (language: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
    const key = `${language}\n${JSON.stringify(options)}`
    let format = formats.get(key) as Intl.DateTimeFormat | undefined
    if (!format) { format = new Intl.DateTimeFormat(language, options); formats.set(key, format) }
    return format
  }
  const relativeFormat = (language: string): Intl.RelativeTimeFormat => {
    let format = formats.get(language) as Intl.RelativeTimeFormat | undefined
    if (!format) { format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' }); formats.set(language, format) }
    return format
  }

  /** "12 minutes ago" within a day, else the date with its time, in the app's language. */
  const when = (date: number | null, now = Date.now()): string => {
    if (date === null) return ''
    const language = api.ui.language()
    const age = now - date
    try {
      if (age >= 0 && age < 60_000) return t('date.now')
      if (age >= 0 && age < 86_400_000) {
        const relative = relativeFormat(language)
        return age < 3_600_000 ? relative.format(-Math.floor(age / 60_000), 'minute') : relative.format(-Math.floor(age / 3_600_000), 'hour')
      }
      const sameYear = new Date(date).getFullYear() === new Date(now).getFullYear()
      return dateFormat(language, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit' }).format(date)
    } catch { return new Date(date).toLocaleString() }
  }
  /** The list's compact date, as Email shows it: the time today, the day and month this year, else the date. */
  const short = (date: number | null, now = Date.now()): string => {
    if (date === null) return ''
    const language = api.ui.language()
    const day = new Date(date), today = new Date(now)
    try {
      if (day.toDateString() === today.toDateString()) return dateFormat(language, { hour: '2-digit', minute: '2-digit' }).format(date)
      return dateFormat(language, day.getFullYear() === today.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
    } catch { return day.toLocaleDateString() }
  }
  const fullDate = (date: number | null): string => {
    if (date === null) return ''
    try { return dateFormat(api.ui.language(), { dateStyle: 'full', timeStyle: 'short' }).format(date) } catch { return new Date(date).toString() }
  }

  /** The label above a title, as ETH News sets it: the source, then the first category. */
  const kicker = (article: NewsArticle): string => [article.feedName, article.categories[0]].filter(Boolean).join(' · ')

  const openArticle = (article: NewsArticle, newTab: boolean) => { if (article.link) void api.files.openExternalUrl(article.link, { newTab }) }

  const articleMenu = async (article: NewsArticle, event: MouseEvent, select: (key: string) => void) => {
    const store = newsStore(api)
    const choice = await api.ui.openMenu([
      { id: 'open', label: t('menu.open'), icon: h(Icon, { name: 'external', size: 14 }), enabled: Boolean(article.link) },
      { id: 'tab', label: t('menu.openNewTab'), icon: h(Icon, { name: 'plus', size: 14 }), enabled: Boolean(article.link) },
      { type: 'separator' },
      { id: 'copy', label: t('menu.copyLink'), icon: h(Icon, { name: 'link', size: 14 }), enabled: Boolean(article.link) },
      { id: 'markdown', label: t('menu.copyMarkdown'), icon: h(Icon, { name: 'copy', size: 14 }), enabled: Boolean(article.link) },
      { type: 'separator' },
      { id: 'only', label: t('menu.onlyFeed').replace('{value}', article.feedName), icon: h(Icon, { name: 'search', size: 14 }) },
      { id: 'reload', label: t('menu.refreshFeed'), icon: h(Icon, { name: 'refresh', size: 14 }) }
    ], { x: event.clientX, y: event.clientY })
    if (choice === 'open' || choice === 'tab') openArticle(article, choice === 'tab')
    else if (choice === 'copy') await api.ui.writeClipboardText(article.link).catch(() => {})
    else if (choice === 'markdown') await api.ui.writeClipboardText(`[${article.title.replace(/([[\]])/g, '\\$1')}](${article.link})`).catch(() => {})
    else if (choice === 'only') select(`feed:${article.feedId}`)
    else if (choice === 'reload') await store.reload(article.feedId)
  }

  type Draft = Pick<Feed, 'name' | 'url' | 'group' | 'parser'>
  type Check = { state: 'idle' } | { state: 'testing' } | { state: 'ok'; result: FeedResult } | { state: 'error'; message: string }

  const RAW_LINES = 5000
  const sizeOf = (length: number) => length < 1024 ? `${length} B` : length < 1024 * 1024 ? `${Math.round(length / 1024)} KB` : `${(length / 1024 / 1024).toFixed(1)} MB`

  /** The feed's answer as it came, indented and tinted: the first 5,000 lines, the rest on request. */
  function RawPreview({ url }: { url: string }): Node {
    type Raw = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ok'; kind: string; lines: RawLine[]; length: number; cut: boolean }
    const [raw, setRaw] = React.useState<Raw>({ status: 'loading' })
    const [all, setAll] = React.useState(false)
    React.useEffect(() => {
      let live = true
      api.backend.call<RawAnswer>('raw', { url }).then(answer => {
        if (!live) return
        const kind = rawKind(answer.body, answer.contentType)
        setRaw({ status: 'ok', kind, lines: prettyRaw(answer.body, kind), length: answer.length, cut: answer.length > answer.body.length })
      }, error => { if (live) setRaw({ status: 'error', message: problem(error instanceof Error ? error.message : '') }) })
      return () => { live = false }
    }, [url])
    const lines = raw.status === 'ok' ? (all ? raw.lines : raw.lines.slice(0, RAW_LINES)) : []
    return h('section', { className: 'news-raw', 'aria-label': t('raw.title') },
      h('div', { className: 'news-raw-head' },
        h('h3', null, t('raw.title')),
        h('span', { className: 'news-raw-meta' }, raw.status === 'ok' ? [raw.kind.toUpperCase(), sizeOf(raw.length), t('raw.lines').replace('{count}', String(raw.lines.length))].join(' · ') : ''),
        raw.status === 'ok' ? h('button', { type: 'button', className: 'panel-tool-btn', title: t('raw.copy'), 'aria-label': t('raw.copy'), onClick: () => void api.ui.writeClipboardText(rawText(raw.lines)).catch(() => {}) }, h(Icon, { name: 'copy', size: 14 })) : null),
      h('div', { className: 'news-raw-body' }, raw.status === 'loading' ? h('p', { className: 'news-form-note', role: 'status' }, t('form.testing'))
        : raw.status === 'error' ? h('p', { className: 'news-form-note error', role: 'alert' }, raw.message)
          : h(React.Fragment, null,
            h('pre', { className: 'news-raw-code' }, lines.map((line, index) => h('div', { key: index }, line.length ? line.map((token, at) => token.kind === 'text' ? token.text : h('span', { key: at, className: token.kind }, token.text)) : ' '))),
            raw.lines.length > lines.length ? h('div', { className: 'news-form-actions' }, h('button', { type: 'button', className: 'news-button', onClick: () => setAll(true) }, t('raw.more').replace('{count}', String(raw.lines.length)))) : null,
            raw.cut ? h('p', { className: 'news-form-note' }, t('raw.cut').replace('{value}', sizeOf(400_000))) : null)))
  }

  /**
   * A feed's address, name, group and parsing rules, with Test (reads it once and shows what was found) and Save.
   * `feed` edits an existing feed; without it the form adds one. The rules are checked while they are typed.
   *
   * `group` presets a new feed's folder; `full` (the Sources editor) previews more read articles with their date, category and picture.
   */
  function FeedForm({ feed, onDone, compact = false, group = '', full = false, onReference }: { feed?: Feed; onDone: (id?: string) => void; compact?: boolean; group?: string; full?: boolean; onReference?: () => void }): Node {
    const store = newsStore(api)
    const [draft, setDraft] = React.useState<Draft>(() => ({ name: feed?.name ?? '', url: feed?.url ?? '', group: feed?.group ?? group, parser: feed?.parser ?? '' }))
    const [check, setCheck] = React.useState<Check>({ state: 'idle' })
    const [saving, setSaving] = React.useState(false)
    const urlRef = React.useRef<HTMLInputElement>(null)
    React.useEffect(() => { if (!feed) urlRef.current?.focus() }, [])
    const groups = [...new Set(store.feeds().map(entry => entry.group).filter(Boolean))]
    const url = draft.url.trim()
    const urlValid = httpUrl(url)
    const rules = rulesProblem(draft.parser)
    const duplicate = !feed && store.feeds().some(entry => entry.url === url)
    const change = (key: keyof Draft) => (event: Event) => { const value = (event.target as HTMLInputElement).value; setDraft(current => ({ ...current, [key]: value })); setCheck({ state: 'idle' }) }

    const test = async (): Promise<FeedResult | null> => {
      if (!urlValid || rules) return null
      setCheck({ state: 'testing' })
      try {
        const result = await api.backend.call<FeedResult>('feed', { url, parser: draft.parser, force: true })
        setCheck({ state: 'ok', result })
        return result
      } catch (error) { setCheck({ state: 'error', message: problem(error instanceof Error ? error.message : '') }); return null }
    }
    const save = async () => {
      if (!urlValid || rules || duplicate || saving) return
      setSaving(true)
      try {
        const name = draft.name.trim() || (check.state === 'ok' ? check.result.title : '') || hostOf(url)
        const value = { name: name.slice(0, 120), url, group: draft.group.trim().slice(0, 80), parser: draft.parser.trim() ? draft.parser : '' }
        if (feed) { await store.update(feed.id, value); onDone(feed.id); return }
        {
          // A new feed is read once first, so a wrong address or rule is reported here and not as a silent empty feed.
          const found = check.state === 'ok' ? check.result : await test()
          if (!found) return
          const added = await store.add({ ...value, name: (draft.name.trim() || found.title || hostOf(url)).slice(0, 120), enabled: true })
          onDone(added.id)
        }
      } finally { setSaving(false) }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onDone() }
      // Enter in the group field commits the group there; in the other fields it saves the feed.
      else if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT' && !(event.target as HTMLElement).closest('.news-form-field')) { event.preventDefault(); void save() }
    }

    const urlNote = url && !urlValid ? t('form.badUrl') : duplicate ? t('form.duplicate') : ''
    const result = (): Node | null => {
      if (check.state === 'testing') return h('p', { className: 'news-form-note', role: 'status' }, t('form.testing'))
      if (check.state === 'error') return h('p', { className: 'news-form-note error', role: 'alert' }, check.message)
      if (check.state !== 'ok') return null
      const { result: found } = check
      return h(React.Fragment, null,
        h('p', { className: 'news-form-note ok', role: 'status' }, t('form.found').replace('{count}', String(found.articles.length)).replace('{format}', t(`format.${found.format}`)).replace('{value}', found.title || hostOf(url))),
        found.articles.length ? h('ul', { className: `news-form-preview${full ? ' full' : ''}` }, found.articles.slice(0, full ? 12 : 3).map(article => h('li', { key: article.id, title: article.title },
          full ? h(React.Fragment, null,
            h('span', null, article.title),
            h('span', { className: 'news-form-preview-meta' }, [fullDate(article.date), article.categories.join(', '), article.author, article.image ? t('sources.picture') : ''].filter(Boolean).join(' · ') || t('sources.noFields')))
            : article.title))) : null)
    }

    return h('div', { className: 'news-form', onKeyDown: onKey, role: 'group', 'aria-label': feed ? t('form.editTitle') : t('form.addTitle') },
      h('label', null, t('form.url'),
        h('input', { ref: urlRef, type: 'url', value: draft.url, placeholder: 'https://example.com/feed.xml', spellCheck: false, autoComplete: 'off', className: urlNote ? 'invalid' : undefined, 'aria-invalid': Boolean(urlNote) || undefined, onChange: change('url') })),
      urlNote ? h('p', { className: 'news-form-note error' }, urlNote) : null,
      h('div', { className: 'news-form-grid' },
        h('label', null, t('form.name'), h('input', { type: 'text', value: draft.name, maxLength: 120, placeholder: url && urlValid ? hostOf(url) : t('form.namePlaceholder'), onChange: change('name') })),
        h('div', { className: 'news-form-field' }, h('span', { 'aria-hidden': true }, t('form.group')),
          h(api.ui.ComboField, {
            value: draft.group, ariaLabel: t('form.group'), placeholder: t('form.groupPlaceholder'), customLabel: t('form.newGroup'), clearLabel: t('panel.ungrouped'),
            options: groups.map(group => ({ value: group, label: group })),
            onChange: (value: string) => { setDraft(current => ({ ...current, group: value.slice(0, 80) })); setCheck({ state: 'idle' }) }
          }))),
      h('div', { className: 'news-form-rules' },
        h('div', { className: 'news-form-rules-head' },
          h('span', { 'aria-hidden': true }, t('form.rules')),
          // The rules reference is News's segment in Properties, beside Info, while the sources are edited.
          onReference ? h('button', { type: 'button', className: 'panel-tool-btn', title: t('reference.open'), 'aria-label': t('reference.open'), onClick: onReference }, h(Icon, { name: 'book', size: 14 })) : null),
        h('textarea', { value: draft.parser, placeholder: t('form.rulesPlaceholder'), 'aria-label': t('form.rules'), spellCheck: false, className: rules ? 'invalid' : undefined, 'aria-invalid': Boolean(rules) || undefined, onChange: change('parser'), rows: compact ? 5 : 7 })),
      rules ? h('p', { className: 'news-form-note error', role: 'alert' }, t(rules.key).replace('{value}', rules.value)) : null,
      result(),
      h('div', { className: 'news-form-actions' },
        h('button', { type: 'button', className: 'news-button', disabled: !urlValid || Boolean(rules) || check.state === 'testing', onClick: () => void test() }, t('form.test')),
        h('span', { className: 'grow' }),
        h('button', { type: 'button', className: 'news-button', onClick: () => onDone() }, t('form.cancel')),
        h('button', { type: 'button', className: 'news-button primary', disabled: !urlValid || Boolean(rules) || duplicate || saving || check.state === 'testing', onClick: () => void save() }, feed ? t('form.save') : t('form.add'))))
  }

  /** A folder name being typed (Add folder, Rename): Enter or leaving keeps it, Escape drops it; `null` is dropped. */
  function FolderInput({ initial = '', onDone }: { initial?: string; onDone: (name: string | null) => void }): Node {
    const [value, setValue] = React.useState(initial)
    const done = React.useRef(false)
    const finish = (name: string | null) => { if (done.current) return; done.current = true; onDone(name && name.trim() ? name.trim().slice(0, 80) : null) }
    return h('label', { className: 'news-folder-input' },
      h(Icon, { name: 'folder', size: 13 }),
      h('input', {
        type: 'text', value, onFocus: (event: FocusEvent) => (event.target as HTMLInputElement).select(), maxLength: 80, autoFocus: true, spellCheck: false, autoComplete: 'off', placeholder: t('panel.folderName'), 'aria-label': t('panel.folderName'),
        onChange: (event: Event) => setValue((event.target as HTMLInputElement).value),
        onKeyDown: (event: KeyboardEvent) => {
          if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); finish(value) }
          else if (event.key === 'Escape') { event.preventDefault(); finish(null) }
        },
        onBlur: () => finish(value)
      }))
  }

  return { Icon, FeedForm, RawPreview, FolderInput, problem, when, short, fullDate, kicker, openArticle, articleMenu }
}
