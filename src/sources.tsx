/**
 * The News page's Sources editor, shown while the sidebar's Feeds view edits its sources (its settings button, or a
 * folder's or feed's menu): the sidebar lists the folders and feeds, the page edits the one chosen there. A feed has
 * two 38px bars above its scroller, like the sidebar's (its name with raw data, refresh, remove and switch; its address and state), then
 * the feed form, whose test previews the read articles. The bar's Raw data button swaps the form for a third bar (Raw data,
 * format, size, lines, copy) and under it the feed's answer as it came, indented and tinted, edge to edge.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import type { Feed } from './feeds'
import { useNews, type NewsStore } from './store'
import { RULES_SEGMENT } from './reference'
import { createNewsViews, type NewsContext } from './views'

export const SOURCES_CSS = `
.news-sources-page { display: flex; flex-direction: column; height: 100%; }
.news-sources-head { flex: none; background: var(--background-color, var(--surface-color)); }
.news-sources-body { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow-y: auto; }
.news-sources-bar { display: flex; align-items: center; gap: 10px; height: var(--app-bar-height, 38px); box-sizing: border-box; padding: 0 24px; border-bottom: 1px solid var(--border-light); }
.news-sources-bar.sub { color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-sources-tools .panel-tool-btn.active { background: var(--hover-bg); color: var(--title-color); }
.news-sources-bar h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; color: var(--title-color); font-size: var(--normal-font-size, 1rem); font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.news-sources-tools { display: flex; align-items: center; gap: 2px; flex: none; }
.news-sources-tools > :last-child:not(.panel-tool-btn) { margin-left: 8px; }
.news-sources-tools .panel-tool-btn.danger:hover { color: var(--tint-red-text, #d33); }
.news-sources-url { flex: 1; min-width: 0; overflow: hidden; font-family: var(--font-monospace, ui-monospace, monospace); text-overflow: ellipsis; white-space: nowrap; }
.news-sources-state { display: flex; align-items: center; gap: 6px; flex: none; margin: 0; white-space: nowrap; }
.news-sources-state::before { content: ''; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--tint-green-text, #3a3); }
.news-sources-state.off::before, .news-sources-state.loading::before { background: var(--border-color, var(--border-light)); }
.news-sources-state.error { color: var(--tint-red-text, #d33); }
.news-sources-state.error::before { background: currentColor; }
.news-sources { display: flex; flex-direction: column; gap: 22px; width: 100%; max-width: 900px; margin: 0 auto; padding: 18px 24px 40px; box-sizing: border-box; }
.news-sources .news-form { padding: 0; border-bottom: 0; }
.news-sources .news-form textarea { min-height: 180px; }
.news-sources-empty { display: grid; justify-items: center; gap: 12px; margin: auto 0; padding: 48px 24px; color: var(--text-secondary); text-align: center; }
.news-sources-empty p { margin: 0; }
.news-sources-empty .news-form-actions { justify-content: center; }
`

export function createSources(api: ValleyPluginApi, context: NewsContext) {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon, FeedForm, RawPreview, problem, short } = createNewsViews(api, context)

  const tool = (label: string, icon: Parameters<typeof Icon>[0]['name'], onClick: () => void, extra: Record<string, unknown> = {}) =>
    h('button', { type: 'button', className: 'panel-tool-btn', title: label, 'aria-label': label, onClick, ...extra }, h(Icon, { name: icon, size: 14 }))

  function FeedEditor({ store, feed, onReference }: { store: NewsStore; feed: Feed; onReference: () => void }): Node {
    const { Toggle } = api.ui.settings
    const [version, setVersion] = React.useState(0)
    const [raw, setRaw] = React.useState(false)
    const state = store.state(feed.id), result = state.result
    const kind = !feed.enabled ? 'off' : state.status === 'error' ? 'error' : state.status === 'ok' ? '' : 'loading'
    const line = !feed.enabled ? t('panel.disabled')
      : state.status === 'error' ? problem(state.error)
        : state.status === 'loading' || state.status === 'idle' ? t('form.testing')
          : [t('settings.articles').replace('{count}', String(result?.articles.length ?? 0)), result ? t(`format.${result.format}`) : '', result ? t('sources.read').replace('{value}', short(result.fetchedAt)) : ''].filter(Boolean).join(' · ')
    const remove = async () => {
      const answer = await api.ui.confirm({ title: t('confirm.removeTitle').replace('{value}', feed.name), message: t('confirm.removeMessage'), actions: [{ label: t('form.cancel'), value: 'cancel', variant: 'ghost' }, { label: t('menu.remove'), value: 'remove', variant: 'danger' }] })
      if (answer === 'remove') { await store.remove(feed.id); store.openSources({ feed: '', group: '' }) }
    }
    return h('div', { className: 'news-sources-page', role: 'region', 'aria-label': feed.name },
      h('div', { className: 'news-sources-head' },
        h('div', { className: 'news-sources-bar title' },
          h('h2', null, feed.name),
          h('div', { className: 'news-sources-tools' },
            tool(t('raw.title'), 'code', () => setRaw(value => !value), { className: `panel-tool-btn${raw ? ' active' : ''}`, 'aria-pressed': raw }),
            tool(t('menu.refreshFeed'), 'refresh', () => void store.reload(feed.id), { disabled: !feed.enabled }),
            tool(t('menu.remove'), 'trash', () => void remove(), { className: 'panel-tool-btn danger' }),
            h(Toggle, { checked: feed.enabled, label: t('settings.enabled').replace('{value}', feed.name), onChange: (value: boolean) => void store.update(feed.id, { enabled: value }) }))),
        h('div', { className: 'news-sources-bar sub' },
          h('span', { className: 'news-sources-url', title: feed.url }, feed.url),
          h('p', { className: `news-sources-state ${kind}`, role: 'status' }, line))),
      h('div', { className: 'news-sources-body' }, raw
        ? h(RawPreview, { key: `${feed.url}:${version}`, url: feed.url })
        : h('div', { className: 'news-sources' },
          h(FeedForm, { key: `${feed.id}:${version}`, feed, full: true, onReference, onDone: () => setVersion(value => value + 1) }))))
  }

  /** What the page shows while the sidebar edits: the chosen feed, a new feed or a hint. */
  function Sources({ instanceId }: { instanceId?: string }): Node {
    const store = useNews(api)
    const sources = store.sources() ?? { feed: '', group: '' }
    const feed = store.feeds().find(entry => entry.id === sources.feed)
    const reference = () => api.workspace.showProperties(instanceId, { segmentId: RULES_SEGMENT })
    if (sources.feed === 'new') return h('div', { className: 'news-sources-page', role: 'region', 'aria-label': t('form.addTitle') },
      h('div', { className: 'news-sources-head' },
        h('div', { className: 'news-sources-bar title' }, h('h2', null, sources.group ? t('sources.addTo').replace('{value}', sources.group) : t('panel.addFeed')))),
      h('div', { className: 'news-sources-body' }, h('div', { className: 'news-sources' },
        h(FeedForm, { key: `new:${sources.group}`, group: sources.group, full: true, onReference: reference, onDone: (id?: string) => store.openSources({ ...sources, feed: id ?? '' }) }))))
    if (feed) return h(FeedEditor, { key: feed.id, store, feed, onReference: reference })
    return h('div', { className: 'news-sources-page' },
      h('div', { className: 'news-sources-empty' },
        h(Icon, { name: 'settings', size: 28 }),
        h('p', null, t('sources.choose')),
        h('div', { className: 'news-form-actions' },
          h('button', { type: 'button', className: 'news-button primary', onClick: () => store.openSources({ ...sources, feed: 'new', group: '' }) }, t('panel.addFeed')))))
  }

  return { Sources }
}
