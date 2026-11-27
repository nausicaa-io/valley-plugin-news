/**
 * `news.settings`: the feeds and how they are read. Each feed is a row (switch, name, group and address, its state)
 * that opens into the feed form with its parsing rules; Add feed opens an empty one. Reading holds the sidebar's
 * summaries and the refresh interval; Restore default feeds adds back the defaults that were removed.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { hostOf, type Feed } from './feeds'
import { useNews } from './store'
import { createNewsViews, type NewsContext } from './views'

export const SETTINGS_CSS = `
.news-settings-feeds { display: grid; border: 1px solid var(--border-light); border-radius: var(--shell-control-radius, 6px); overflow: hidden; }
.news-settings-feed { border-top: 1px solid var(--border-light); }
.news-settings-feed:first-child { border-top: 0; }
.news-settings-head { display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content max-content max-content; align-items: center; gap: 10px; min-height: 44px; padding: 0 8px 0 12px; }
.news-settings-name { display: grid; gap: 1px; min-width: 0; }
.news-settings-name b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--title-color); font-weight: 600; }
.news-settings-name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-secondary); font-size: var(--smaller-font-size); }
.news-settings-state { color: var(--text-secondary); font-size: var(--smaller-font-size); white-space: nowrap; }
.news-settings-state.error { color: var(--tint-red-text, #d33); max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
.news-settings-state.rules { color: var(--accent-color); }
.news-settings-icon { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: var(--shell-control-radius, 6px); background: transparent; color: var(--text-secondary); cursor: pointer; }
.news-settings-icon:hover { background: var(--hover-bg); color: var(--text-color); }
.news-settings-icon.open .news-icon { transform: rotate(90deg); }
.news-settings-feed .news-form { border-top: 1px solid var(--border-light); border-bottom: 0; background: color-mix(in srgb, var(--title-color) 2%, transparent); }
.news-settings-add { margin-top: 8px; border: 1px solid var(--border-light); border-radius: var(--shell-control-radius, 6px); overflow: hidden; }
.news-settings-add .news-form { border-bottom: 0; }
.news-settings-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.news-settings-note { margin: 8px 0 0; color: var(--text-secondary); font-size: var(--small-font-size); }
.news-settings-help { margin: 0; color: var(--text-secondary); font-size: var(--small-font-size); line-height: 1.5; }
.news-settings-help code { font-family: var(--font-monospace, ui-monospace, monospace); font-size: 0.92em; }
.news-settings-help dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 14px; margin: 8px 0 0; }
.news-settings-help dt { color: var(--text-color); font-family: var(--font-monospace, ui-monospace, monospace); font-size: var(--smaller-font-size); }
.news-settings-help dd { margin: 0; }
`

const REFRESH = [5, 10, 15, 30, 60, 180, 720]
const RULE_HELP = ['format', 'items', 'title', 'link', 'date', 'summary', 'image', 'author', 'category', 'id', 'linkBase', 'ignoreCategories', 'limit']

export function registerNewsSettings(api: ValleyPluginApi, context: NewsContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon, FeedForm, problem } = createNewsViews(api, context)

  function FeedRow({ feed }: { feed: Feed }): Node {
    const store = useNews(api)
    const { Toggle } = api.ui.settings
    const [open, setOpen] = React.useState(false)
    const state = store.state(feed.id)
    const status = !feed.enabled ? h('span', { className: 'news-settings-state' }, t('panel.disabled'))
      : state.status === 'error' ? h('span', { className: 'news-settings-state error', title: problem(state.error) }, problem(state.error))
        : state.status === 'loading' || state.status === 'idle' ? h('span', { className: 'news-settings-state' }, t('form.testing'))
          : h('span', { className: 'news-settings-state' }, t('settings.articles').replace('{count}', String(state.result?.articles.length ?? 0)))
    const remove = async () => {
      const answer = await api.ui.confirm({ title: t('confirm.removeTitle').replace('{value}', feed.name), message: t('confirm.removeMessage'), actions: [{ label: t('form.cancel'), value: 'cancel', variant: 'ghost' }, { label: t('menu.remove'), value: 'remove', variant: 'danger' }] })
      if (answer === 'remove') await store.remove(feed.id)
    }
    return h('div', { className: 'news-settings-feed' },
      h('div', { className: 'news-settings-head' },
        h(Toggle, { checked: feed.enabled, label: t('settings.enabled').replace('{value}', feed.name), onChange: (value: boolean) => void store.update(feed.id, { enabled: value }) }),
        h('span', { className: 'news-settings-name' },
          h('b', null, feed.name),
          h('span', { title: feed.url }, [feed.group, hostOf(feed.url)].filter(Boolean).join(' · '))),
        feed.parser.trim() ? h('span', { className: 'news-settings-state rules', title: t('settings.hasRules') }, t('settings.rulesBadge')) : h('span'),
        status,
        h('span', { style: { display: 'flex', gap: 2 } },
          h('button', { type: 'button', className: `news-settings-icon${open ? ' open' : ''}`, title: t('menu.edit'), 'aria-label': t('menu.edit'), 'aria-expanded': open, onClick: () => setOpen(value => !value) }, h(Icon, { name: 'chevron', size: 14 })),
          h('button', { type: 'button', className: 'news-settings-icon', title: t('menu.remove'), 'aria-label': `${t('menu.remove')} ${feed.name}`, onClick: () => void remove() }, h(Icon, { name: 'close', size: 14 })))),
      open ? h(FeedForm, { feed, onDone: () => setOpen(false) }) : null)
  }

  function Settings(): Node {
    const store = useNews(api)
    const { Section, Row, Toggle, SelectField } = api.ui.settings
    const [adding, setAdding] = React.useState(false)
    const [note, setNote] = React.useState('')
    React.useEffect(() => { void store.refresh() }, [])
    const feeds = store.feeds()
    const minutes = Number(api.settings.get().refreshMinutes) || 15
    const restore = async () => {
      const added = await store.restoreDefaults()
      setNote(added ? t('settings.restored').replace('{count}', String(added)) : t('settings.nothingToRestore'))
    }
    return h(React.Fragment, null,
      h(Section, { title: t('settings.feeds.title') },
        h('p', { className: 'news-settings-help' }, t('settings.feeds.intro')),
        h('div', { style: { marginTop: 10 } },
          feeds.length ? h('div', { className: 'news-settings-feeds', role: 'list' }, feeds.map(feed => h(FeedRow, { key: feed.id, feed }))) : h('p', { className: 'news-settings-note' }, t('panel.noFeeds')),
          adding ? h('div', { className: 'news-settings-add' }, h(FeedForm, { onDone: () => setAdding(false) })) : null,
          h('div', { className: 'news-settings-actions' },
            adding ? null : h('button', { type: 'button', className: 'news-button primary', onClick: () => setAdding(true) }, t('panel.addFeed')),
            h('button', { type: 'button', className: 'news-button', onClick: () => void restore() }, t('settings.restore')),
            h('button', { type: 'button', className: 'news-button', onClick: () => void store.refresh(true) }, t('panel.refresh'))),
          note ? h('p', { className: 'news-settings-note', role: 'status' }, note) : null)),
      h(Section, { title: t('settings.reading') },
        h(Row, { title: t('settings.summaries.title'), description: t('settings.summaries.description') },
          h(Toggle, { checked: api.settings.get().showSummaries !== false, onChange: (value: boolean) => void api.settings.set('showSummaries', value) })),
        h(Row, { title: t('settings.refresh.title'), description: t('settings.refresh.description') },
          h(SelectField, {
            value: String(minutes), ariaLabel: t('settings.refresh.title'),
            options: [...new Set([...REFRESH, minutes])].sort((a, b) => a - b).map(value => ({ value: String(value), label: t('settings.minutes').replace('{count}', String(value)) })),
            onChange: (value: string) => void api.settings.set('refreshMinutes', Number(value))
          }))),
      h(Section, { title: t('settings.rules.title') },
        h('div', { className: 'news-settings-help' },
          h('p', { style: { margin: 0 } }, t('settings.rules.intro')),
          h('dl', null, ...RULE_HELP.flatMap(key => [h('dt', { key: `${key}-t` }, key), h('dd', { key: `${key}-d` }, t(`rules.${key}`))])),
          h('p', { style: { margin: '10px 0 0' } }, t('settings.rules.paths')))))
  }

  api.registerView('news.settings', Settings)
}
