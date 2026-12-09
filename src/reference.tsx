/**
 * The parsing rules reference: News's segment in Properties, beside Info, on News tabs while the Feeds view edits the
 * sources (provided only then); the feed form's book button opens it. Every key with what it does, the path syntax
 * with an example each, and a whole set of rules to copy.
 */
import { METADATA_PANEL_SEGMENT_V1, type ValleyPluginApi } from '@valley/plugin-sdk'
import { prettyRaw } from './raw'
import { newsStore } from './store'
import { createNewsViews, iconSrc, RULES_EXAMPLE, type NewsContext } from './views'

export const REFERENCE_CSS = `
.news-reference { box-sizing: border-box; padding: 4px 14px 28px; color: var(--text-color); font-size: var(--small-font-size); line-height: 1.5; }
.news-reference h2 { margin: 10px 0 4px; color: var(--title-color); font-size: var(--normal-font-size, 1rem); font-weight: 600; }
.news-reference h3 { margin: 18px 0 6px; color: var(--text-secondary); font-size: var(--smaller-font-size); font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }
.news-reference > p { margin: 0; color: var(--text-secondary); }
.news-reference-list { display: grid; margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--border-light); }
.news-reference-list li { display: grid; grid-template-columns: minmax(84px, max-content) 1fr; gap: 10px; align-items: baseline; padding: 6px 0; border-bottom: 1px solid var(--border-light); }
.news-reference code { justify-self: start; padding: 1px 6px; border-radius: var(--radius-sm, 4px); background: var(--hover-bg); color: var(--accent-color); font-family: var(--font-monospace, ui-monospace, monospace); font-size: var(--smaller-font-size); white-space: nowrap; }
.news-reference-list span { color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-reference-example { position: relative; }
.news-reference-example .news-raw-code { padding-right: 32px; }
.news-reference-example .panel-tool-btn { position: absolute; top: 6px; right: 6px; }
`

export const RULES_SEGMENT = 'news.rules'

const KEYS = ['format', 'items', 'title', 'link', 'date', 'summary', 'image', 'author', 'category', 'id', 'linkBase', 'ignoreCategories', 'limit']
const PATHS: [string, string][] = [
  ['channel.item', 'reference.step'],
  ['media[0]', 'reference.index'],
  ['link[rel=alternate]', 'reference.match'],
  ['enclosure[type^=image]', 'reference.prefix'],
  ['enclosure@url', 'reference.attribute'],
  ['url | shareURL', 'reference.or']
]

export function registerNewsReference(api: ValleyPluginApi, context: NewsContext): () => void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon } = createNewsViews(api, context)
  const example = prettyRaw(RULES_EXAMPLE, 'json')

  function Reference(): Node {
    return h('div', { className: 'news-reference', role: 'region', 'aria-label': t('reference.open') },
      h('h2', null, t('settings.rules.title')),
      h('p', null, t('settings.rules.intro')),
      h('h3', null, t('reference.keys')),
      h('ul', { className: 'news-reference-list' }, KEYS.map(key => h('li', { key }, h('code', null, key), h('span', null, t(`rules.${key}`))))),
      h('h3', null, t('reference.paths')),
      h('p', { className: 'news-form-note' }, t('reference.pathsIntro')),
      h('ul', { className: 'news-reference-list' }, PATHS.map(([path, key]) => h('li', { key: path }, h('code', null, path), h('span', null, t(key))))),
      h('h3', null, t('reference.example')),
      h('div', { className: 'news-reference-example' },
        h('pre', { className: 'news-raw-code' }, example.map((line, index) => h('div', { key: index }, line.map((token, at) => token.kind === 'text' ? token.text : h('span', { key: at, className: token.kind }, token.text))))),
        h('button', { type: 'button', className: 'panel-tool-btn', title: t('raw.copy'), 'aria-label': t('raw.copy'), onClick: () => void api.ui.writeClipboardText(RULES_EXAMPLE).catch(() => {}) }, h(Icon, { name: 'copy', size: 14 }))))
  }

  const store = newsStore(api)
  let off: (() => void) | null = null
  const follow = () => {
    if (store.sources() && !off) off = api.interop.extensions.provide(METADATA_PANEL_SEGMENT_V1, { id: RULES_SEGMENT, label: 'Parsing rules', labelKey: 'settings.rules.title', icon: iconSrc('book'), pluginTabs: true, render: () => h(Reference) })
    else if (!store.sources() && off) { off(); off = null }
  }
  const offStore = store.subscribe(follow)
  follow()
  return () => { offStore(); off?.(); off = null }
}
