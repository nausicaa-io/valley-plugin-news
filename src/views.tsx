/**
 * Pieces every News view shares: icons, dates, error text, the article menu and the feed form (sidebar and Settings).
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { hostOf, httpUrl, rulesProblem, type Feed, type FeedResult } from './feeds'
import { newsStore, type NewsArticle } from './store'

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
  off: ['M2 2l20 20', 'M8.35 2.69A10 10 0 0 1 21.3 15.65', 'M19.08 19.08A10 10 0 1 1 4.92 4.92']
} as const
export type IconName = keyof typeof ICONS

export const VIEWS_CSS = `
.news-icon { display: block; flex: none; }
.news-spin { animation: news-spin 0.9s linear infinite; }
@keyframes news-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .news-spin { animation: none; } }
.news-form { display: grid; gap: 8px; padding: 10px 12px 12px; border-bottom: 1px solid var(--border-light); }
.news-form label, .news-form-field { display: grid; gap: 3px; min-width: 0; color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-form input, .news-form textarea { width: 100%; box-sizing: border-box; min-width: 0; padding: 4px 8px; border: 1px solid var(--border-color, var(--border-light)); border-radius: var(--shell-control-radius, 6px); background: var(--background-color, transparent); color: var(--text-color); font: inherit; font-size: var(--small-font-size); outline: none; }
.news-form input { height: var(--search-field-height, 26px); }
.news-form textarea { min-height: 96px; resize: vertical; font-family: var(--font-monospace, ui-monospace, monospace); font-size: var(--smaller-font-size); line-height: 1.45; tab-size: 2; }
.news-form input:focus, .news-form textarea:focus { border-color: var(--accent-color); }
.news-form .invalid { border-color: var(--tint-red-text, #d33); }
.news-form-field .combo-field, .news-form-field .select-field { width: 100%; min-width: 0; }
.news-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.news-form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.news-form-actions .grow { flex: 1; }
.news-button { height: var(--search-field-height, 26px); padding: 0 10px; border: 1px solid var(--border-color, var(--border-light)); border-radius: var(--shell-control-radius, 6px); background: transparent; color: var(--text-color); font: inherit; font-size: var(--small-font-size); cursor: pointer; white-space: nowrap; }
.news-button:hover:not(:disabled) { background: var(--hover-bg); }
.news-button:disabled { opacity: 0.5; cursor: default; }
.news-button.primary { border-color: var(--accent-color); background: var(--accent-color); color: #fff; }
.news-button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--accent-color) 88%, #000); }
.news-form-note { margin: 0; color: var(--text-secondary); font-size: var(--smaller-font-size); line-height: 1.4; overflow-wrap: anywhere; }
.news-form-note.error { color: var(--tint-red-text, #d33); }
.news-form-note.ok { color: var(--tint-green-text, var(--text-secondary)); }
.news-form-preview { margin: 0; padding: 0 0 0 14px; color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-form-preview li { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.news-form-help summary { cursor: pointer; color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-form-help pre { margin: 6px 0 0; padding: 8px; border-radius: var(--shell-control-radius, 6px); background: var(--hover-bg); color: var(--text-color); font-size: var(--smaller-font-size); white-space: pre-wrap; overflow-wrap: anywhere; }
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

  /** "12 minutes ago" within a day, else the date with its time, in the app's language. */
  const when = (date: number | null, now = Date.now()): string => {
    if (date === null) return ''
    const language = api.ui.language()
    const age = now - date
    try {
      if (age >= 0 && age < 60_000) return t('date.now')
      if (age >= 0 && age < 86_400_000) {
        const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto' })
        return age < 3_600_000 ? relative.format(-Math.floor(age / 60_000), 'minute') : relative.format(-Math.floor(age / 3_600_000), 'hour')
      }
      const sameYear = new Date(date).getFullYear() === new Date(now).getFullYear()
      return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit' }).format(date)
    } catch { return new Date(date).toLocaleString() }
  }
  /** The list's compact date, as Email shows it: the time today, the day and month this year, else the date. */
  const short = (date: number | null, now = Date.now()): string => {
    if (date === null) return ''
    const language = api.ui.language()
    const day = new Date(date), today = new Date(now)
    try {
      if (day.toDateString() === today.toDateString()) return new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(date)
      return new Intl.DateTimeFormat(language, day.getFullYear() === today.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
    } catch { return day.toLocaleDateString() }
  }
  const fullDate = (date: number | null): string => {
    if (date === null) return ''
    try { return new Intl.DateTimeFormat(api.ui.language(), { dateStyle: 'full', timeStyle: 'short' }).format(date) } catch { return new Date(date).toString() }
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

  /**
   * A feed's address, name, group and parsing rules, with Test (reads it once and shows what was found) and Save.
   * `feed` edits an existing feed; without it the form adds one. The rules are checked while they are typed.
   */
  function FeedForm({ feed, onDone, compact = false }: { feed?: Feed; onDone: () => void; compact?: boolean }): Node {
    const store = newsStore(api)
    const [draft, setDraft] = React.useState<Draft>(() => ({ name: feed?.name ?? '', url: feed?.url ?? '', group: feed?.group ?? '', parser: feed?.parser ?? '' }))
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
        if (feed) await store.update(feed.id, value)
        else {
          // A new feed is read once first, so a wrong address or rule is reported here and not as a silent empty feed.
          const found = check.state === 'ok' ? check.result : await test()
          if (!found) return
          await store.add({ ...value, name: (draft.name.trim() || found.title || hostOf(url)).slice(0, 120), enabled: true })
        }
        onDone()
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
        found.articles.length ? h('ul', { className: 'news-form-preview' }, found.articles.slice(0, 3).map(article => h('li', { key: article.id, title: article.title }, article.title))) : null)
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
      h('label', null, t('form.rules'),
        h('textarea', { value: draft.parser, placeholder: t('form.rulesPlaceholder'), spellCheck: false, className: rules ? 'invalid' : undefined, 'aria-invalid': Boolean(rules) || undefined, onChange: change('parser'), rows: compact ? 5 : 7 })),
      rules ? h('p', { className: 'news-form-note error', role: 'alert' }, t(rules.key).replace('{value}', rules.value)) : null,
      h('details', { className: 'news-form-help' },
        h('summary', null, t('form.rulesHelp')),
        h('p', { className: 'news-form-note' }, t('form.rulesHelpText')),
        h('pre', null, RULES_EXAMPLE)),
      result(),
      h('div', { className: 'news-form-actions' },
        h('button', { type: 'button', className: 'news-button', disabled: !urlValid || Boolean(rules) || check.state === 'testing', onClick: () => void test() }, t('form.test')),
        h('span', { className: 'grow' }),
        h('button', { type: 'button', className: 'news-button', onClick: onDone }, t('form.cancel')),
        h('button', { type: 'button', className: 'news-button primary', disabled: !urlValid || Boolean(rules) || duplicate || saving || check.state === 'testing', onClick: () => void save() }, feed ? t('form.save') : t('form.add'))))
  }

  return { Icon, FeedForm, problem, when, short, fullDate, kicker, openArticle, articleMenu }
}
