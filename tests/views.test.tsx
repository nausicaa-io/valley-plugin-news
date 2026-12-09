import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentType } from 'react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { METADATA_PANEL_SEGMENT_V1, WORKSPACE_DETAILS_V1 } from '@valley/plugin-sdk'
import { register } from '../src/index'
import { newsStore } from '../src/store'
import { DEFAULT_FEEDS, type FeedResult } from '../src/feeds'
import { pick, matching, arrange, type TreeRow } from '../src/panel'
import { frontPage } from '../src/page'
import { prettyRaw, rawKind, rawText } from '../src/raw'
import en from '../locales/en.json'
import config from '../config.json'
import de from '../locales/de.json'
import es from '../locales/es.json'
import fr from '../locales/fr.json'
import zh from '../locales/zh-CN.json'

const NOW = Date.now()
const result = (title: string, articles: { title: string; minutes: number; category?: string; image?: string }[]): FeedResult & { fetchedAt: number } => ({
  title, link: `https://${title.toLowerCase().replace(/\W+/g, '')}.example/`, format: 'rss', fetchedAt: NOW,
  articles: articles.map(article => ({ id: article.title, title: article.title, link: `https://site.example/${encodeURIComponent(article.title)}`, date: NOW - article.minutes * 60_000, summary: `About ${article.title}`, image: article.image ?? '', author: '', categories: article.category ? [article.category] : [] }))
})
const FEEDS = [
  { id: 'nzz', name: 'NZZ', url: 'https://www.nzz.ch/recent.rss', group: 'Switzerland', enabled: true, parser: '' },
  { id: 'nyt', name: 'The New York Times', url: 'https://rss.nytimes.com/HomePage.xml', group: 'International', enabled: true, parser: '' },
  { id: 'off', name: 'Quiet', url: 'https://quiet.example/rss', group: 'International', enabled: false, parser: '' }
]

function harness(settings: Record<string, unknown> = { feeds: FEEDS.map(feed => ({ ...feed })) }, answer?: (input: Record<string, unknown>) => unknown) {
  const mock = createMockValleyApi()
  const api = mock.api
  const views = new Map<string, ComponentType<Record<string, unknown>>>()
  const listeners = new Set<() => void>()
  const calls: Record<string, unknown>[] = []
  api.backend.call = vi.fn(async (name: string, input: Record<string, unknown>) => {
    calls.push({ name, ...input })
    if (name === 'raw') return { body: '<rss version="2.0"><channel><title>NZZ</title><item><title>Zürich &amp; Bern</title><enclosure url="https://img.example/a.jpg"/></item></channel></rss>', contentType: 'application/rss+xml', length: 120 }
    if (answer) return answer(input)
    if (name === 'image') return 'data:image/png;base64,AA=='
    if (String(input.url).includes('nzz')) return result('NZZ', [{ title: 'Zürich wächst', minutes: 5, category: 'Zürich' }, { title: 'Bern baut', minutes: 120 }])
    if (String(input.url).includes('nytimes')) return result('NYT', [{ title: 'World update', minutes: 30, category: 'World', image: 'https://img.example/a.jpg' }])
    throw new Error('feed.notFound')
  }) as unknown as typeof api.backend.call
  api.settings.get = () => settings
  api.settings.set = vi.fn(async (key: string, value: unknown) => { settings[key] = value; for (const listener of [...listeners]) listener(); return { ok: true } }) as unknown as typeof api.settings.set
  api.settings.subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
  api.registerView = vi.fn((key: string, view: ComponentType<Record<string, unknown>>) => { views.set(key, view) }) as unknown as typeof api.registerView
  const open = vi.fn(async () => true)
  api.files.openExternalUrl = open as unknown as typeof api.files.openExternalUrl
  api.workspace.openMainTab = vi.fn() as unknown as typeof api.workspace.openMainTab
  api.workspace.setMainTabTitle = vi.fn() as unknown as typeof api.workspace.setMainTabTitle
  api.workspace.showProperties = vi.fn() as unknown as typeof api.workspace.showProperties
  const menu = vi.fn(async (..._args: unknown[]) => null as string | null)
  api.ui.openMenu = menu as unknown as typeof api.ui.openMenu
  api.ui.writeClipboardText = vi.fn(async () => {}) as unknown as typeof api.ui.writeClipboardText
  api.ui.confirm = vi.fn(async () => 'remove') as unknown as typeof api.ui.confirm
  register(api)
  const show = (key: string, props: Record<string, unknown> = {}) => render(api.React.createElement(views.get(key)!, props))
  return { api, settings, calls, open, menu, show }
}
const settle = () => act(async () => { for (let index = 0; index < 6; index++) await new Promise(resolve => setTimeout(resolve, 0)) })

describe('sidebar', () => {
  it('lists the articles of every switched-on feed newest first, like the page: source line and date, title, summary', async () => {
    const { show, calls } = harness()
    show('news.panel')
    await settle()
    expect(calls.filter(call => call.name === 'feed').map(call => call.url)).toEqual([FEEDS[0].url, FEEDS[1].url])
    const rows = screen.getAllByRole('button').filter(button => button.classList.contains('news-row'))
    expect(rows.map(row => row.querySelector('.news-row-title')!.textContent)).toEqual(['Zürich wächst', 'World update', 'Bern baut'])
    expect(rows[0].querySelector('.news-kicker')!.textContent).toBe('NZZ · Zürich')
    expect(rows[0].querySelector('.news-chip')).toBeNull()
    expect(rows.some(row => row.hasAttribute('title'))).toBe(false)
    expect(rows[0].querySelector('.news-row-date')!.textContent).toMatch(/\d{1,2}:\d{2}|\d{1,2}\s?\w+/)
    expect(rows[0].querySelector('.news-row-date')!.classList.contains('new')).toBe(true)
    expect(rows[2].querySelector('.news-row-date')!.classList.contains('new')).toBe(false)
    expect(rows[0].querySelector('.news-row-summary')!.textContent).toBe('About Zürich wächst')
  })

  it('swaps the articles for the feed tree from the RSS button between Refresh and Open page, with no Feeds bar', async () => {
    const { show, settings } = harness()
    show('news.panel')
    await settle()
    // The bars stand above the scroller, so its scrollbar starts under them.
    const panel = document.querySelector('.news-panel')!
    const layout = () => [...panel.children].map(child => child.className)
    expect(layout()).toEqual(['panel-header', 'news-panel-info', 'search-field-row news-panel-search', 'news-panel-body'])
    expect([...document.querySelector('.news-panel-body')!.children].map(child => child.className)).toEqual(['news-list'])
    const actions = [...document.querySelectorAll('.news-panel-actions > button')]
    expect(actions.map(button => button.getAttribute('aria-label'))).toEqual(['Refresh', 'Feeds', 'Open News'])
    expect(actions[1].classList.contains('panel-tool-btn')).toBe(true)
    fireEvent.click(actions[1])
    await settle()
    expect(layout()).toEqual(['panel-header', 'search-field-row news-panel-search', 'news-panel-body'])
    const body = document.querySelector('.news-panel-body')!
    expect([...body.children].map(child => child.className)).toEqual(['news-feeds'])
    expect(actions[1].getAttribute('aria-pressed')).toBe('true')
    expect(settings.feedsFolded).toBe(false)
    expect(document.querySelector('.news-feeds-head, .news-feeds-title')).toBeNull()
    const home = within(body.querySelector('.news-feeds') as HTMLElement).getByText('Home').closest('button')!
    expect(home.getAttribute('aria-pressed')).toBe('true')
    expect(home.querySelector('.news-feed-count')!.textContent).toBe('3')
    expect([...body.querySelectorAll('.news-feed-row.feed')].some(row => row.getAttribute('title')?.startsWith('http'))).toBe(false)
    fireEvent.click(actions[1])
    await settle()
    expect(document.querySelector('.news-feeds')).toBeNull()
    expect(settings.feedsFolded).toBe(true)
  })

  it('folds a group from its chevron and moves feeds and groups by drag and drop', async () => {
    const { show, settings } = harness({ feeds: FEEDS.map(feed => ({ ...feed })), feedsFolded: false })
    show('news.panel')
    await settle()
    fireEvent.click(screen.getByLabelText('Fold International'))
    await settle()
    expect(settings.foldedGroups).toEqual(['International'])
    expect(screen.queryByText('The New York Times')).toBeNull()
    fireEvent.click(screen.getByLabelText('Unfold International'))
    await settle()
    expect(settings.foldedGroups).toEqual([])
    const nyt = screen.getByText('The New York Times').closest('button')!
    fireEvent.keyDown(nyt, { key: 'ArrowUp' })
    expect((settings.feeds as { group: string }[])[1].group).toBe('International')
    fireEvent.keyDown(nyt, { key: 'ArrowUp', altKey: true })
    await settle()
    expect((settings.feeds as { id: string; group: string }[]).map(feed => [feed.id, feed.group])).toEqual([['nzz', 'Switzerland'], ['nyt', 'Switzerland'], ['off', 'International']])
    fireEvent.keyDown(screen.getByText('International').closest('button')!, { key: 'Home', altKey: true })
    await settle()
    expect((settings.feeds as { id: string }[]).map(feed => feed.id)).toEqual(['off', 'nzz', 'nyt'])
  })

  it('opens an article in the browser, ⌘-click in a new tab', async () => {
    const { show, open } = harness()
    show('news.panel')
    await settle()
    fireEvent.click(screen.getByText('World update').closest('button')!)
    expect(open).toHaveBeenLastCalledWith('https://site.example/World%20update', { newTab: false })
    fireEvent.click(screen.getByText('Bern baut').closest('button')!, { metaKey: true })
    expect(open).toHaveBeenLastCalledWith('https://site.example/Bern%20baut', { newTab: true })
  })

  it('filters by group and feed from the feed tree: a click shows it, Shift adds one and keeps the tree open', async () => {
    const { show } = harness()
    show('news.panel')
    await settle()
    const toggle = screen.getByLabelText('Feeds')
    fireEvent.click(toggle)
    fireEvent.click(within(document.querySelector('.news-feeds') as HTMLElement).getByText('International').closest('button')!)
    await settle()
    expect(document.querySelector('.news-feeds')).toBeNull()
    expect(screen.queryByText('Zürich wächst')).toBeNull()
    expect(screen.getByText('World update')).toBeTruthy()
    fireEvent.click(toggle)
    fireEvent.click(within(document.querySelector('.news-feeds') as HTMLElement).getByText('NZZ').closest('button')!, { shiftKey: true })
    expect(document.querySelector('.news-feeds')).toBeTruthy()
    fireEvent.click(within(document.querySelector('.news-feeds') as HTMLElement).getByText('Home').closest('button')!)
    await settle()
    expect(screen.getAllByRole('button').filter(button => button.classList.contains('news-row'))).toHaveLength(3)
  })

  it('searches the articles', async () => {
    const { show } = harness()
    show('news.panel')
    await settle()
    fireEvent.change(screen.getByLabelText('Search news'), { target: { value: 'zürich' } })
    expect(screen.getAllByRole('button').filter(button => button.classList.contains('news-row'))).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Search news'), { target: { value: 'nothing here' } })
    expect(screen.getByText('No article matches “nothing here”.')).toBeTruthy()
  })

  it('names what is shown and how many in a 37px bar, and filters by the tags from the tag button beside the search', async () => {
    const { show } = harness()
    show('news.panel')
    await settle()
    const info = () => document.querySelector('.news-panel-info-text')!.textContent
    expect(info()).toBe('Home · 3 articles')
    const row = document.querySelector('.news-panel-search')!
    expect([...row.children].map(child => child.className)).toEqual(['search-field', 'panel-tool-btn news-tags-toggle'])
    fireEvent.click(screen.getByLabelText('Tags'))
    expect(screen.getByLabelText('Search tags')).toBeTruthy()
    const chips = [...document.querySelectorAll('.news-tag-cloud .news-tag-chip')]
    expect(chips.length).toBeGreaterThan(1)
    expect(chips.map(chip => chip.querySelector('.news-tag-count')!.textContent)).toEqual([...chips].map(chip => chip.querySelector('.news-tag-count')!.textContent).sort((a, b) => Number(b) - Number(a)))
    expect(chips.map(chip => chip.textContent)).toContain('Zürich1')
    fireEvent.change(screen.getByLabelText('Search tags'), { target: { value: 'zür' } })
    expect([...document.querySelectorAll('.news-tag-chip')].map(chip => chip.textContent)).toEqual(['Zürich1'])
    fireEvent.click(screen.getByText('Zürich').closest('button')!)
    await settle()
    expect(screen.getByText('Zürich').closest('button')!.getAttribute('aria-pressed')).toBe('true')
    expect(info()).toBe('Home · #Zürich · 1 article')
    fireEvent.click(document.querySelector('.news-tags-toggle')!)
    expect(screen.getAllByRole('button').filter(button => button.classList.contains('news-row'))).toHaveLength(1)
    fireEvent.click(screen.getByLabelText('Clear tags'))
    expect(info()).toBe('Home · 3 articles')
    fireEvent.click(document.querySelector('.news-panel-place')!)
    expect(document.querySelector('.news-feeds')).toBeTruthy()
    fireEvent.click(screen.getByText('NZZ').closest('button')!)
    await settle()
    expect(info()).toBe('NZZ · 2 articles')
  })

  it('shares the chosen tags with the page: a tag picked in the sidebar filters the page, and one dropped on the page clears it there', async () => {
    const { show } = harness()
    const panel = show('news.panel')
    const page = show('news.page')
    await settle()
    const cards = () => page.container.querySelectorAll('.news-card').length
    expect(cards()).toBe(3)
    fireEvent.click(panel.container.querySelector('.news-tags-toggle')!)
    fireEvent.click(within(panel.container).getByText('Zürich').closest('button')!)
    await settle()
    expect(cards()).toBe(1)
    expect(page.container.querySelector('.news-search-tag')!.textContent).toBe('#Zürich')
    expect(page.container.querySelector('.news-search-more')).toBeNull()
    fireEvent.click(page.container.querySelector('.news-search-tag')!)
    await settle()
    expect(cards()).toBe(3)
    expect(panel.container.querySelector('.news-panel-info-text')!.textContent).toBe('Home · 3 articles')
  })

  it('adds a feed with parsing rules after reading it once, and refuses rules that are not valid', async () => {
    const { show, settings, calls } = harness(undefined, input => String(input.url).includes('custom') ? result('Custom Daily', [{ title: 'Custom story', minutes: 1 }]) : result('NZZ', []))
    show('news.panel')
    const page = show('news.page')
    await settle()
    fireEvent.click(screen.getByLabelText('Feeds'))
    fireEvent.click(screen.getByLabelText('Edit sources'))
    const tree = document.querySelector('.news-feeds') as HTMLElement
    expect(within(tree).queryByText('Home')).toBeNull()
    expect(within(page.container).getByText('Choose a feed in the sidebar to edit it, or add one.')).toBeTruthy()
    expect(within(page.container).queryByText('Restore default feeds')).toBeNull()
    fireEvent.click(within(tree).getByText('Add feed'))
    fireEvent.change(screen.getByLabelText('Feed address (RSS, Atom or JSON)'), { target: { value: 'https://custom.example/api' } })
    const group = screen.getByLabelText('Folder')
    fireEvent.change(group, { target: { value: 'Mine' } })
    fireEvent.blur(group)
    const rules = screen.getByLabelText('Parsing rules (JSON, optional)')
    fireEvent.change(rules, { target: { value: '{"titel": "x"}' } })
    expect(screen.getByRole('alert').textContent).toContain('“titel” is not a rule')
    expect((screen.getByText('Add', { selector: 'button' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(rules, { target: { value: '{"items": "articles", "title": "headline"}' } })
    fireEvent.click(screen.getByText('Add', { selector: 'button' }))
    await settle()
    expect(calls.some(call => call.url === 'https://custom.example/api' && call.parser === '{"items": "articles", "title": "headline"}' && call.force === true)).toBe(true)
    expect((settings.feeds as { id: string; name: string; group: string; parser: string }[]).at(-1)).toEqual({ id: 'custom-daily', name: 'Custom Daily', url: 'https://custom.example/api', group: 'Mine', enabled: true, parser: '{"items": "articles", "title": "headline"}' })
    // The new feed opens in the page's editor and is the chosen row of the sidebar's list.
    expect(screen.getByRole('heading', { name: 'Custom Daily' })).toBeTruthy()
    expect(tree.querySelector('.news-feed-row.active')!.textContent).toContain('Custom Daily')
    fireEvent.click(screen.getByLabelText('Edit sources'))
    expect(within(page.container).getByText('Custom story')).toBeTruthy()
    expect(within(tree).getByText('Home')).toBeTruthy()
  })

  it('searches the feed tree by name, address or folder', async () => {
    const { show } = harness()
    show('news.panel')
    await settle()
    fireEvent.click(screen.getByLabelText('Feeds'))
    const tree = document.querySelector('.news-feeds') as HTMLElement
    fireEvent.change(screen.getByLabelText('Search feeds'), { target: { value: 'nytimes' } })
    expect([...tree.querySelectorAll('.news-tree-row')].map(row => row.textContent)).toEqual(['International1', 'The New York Times1'])
    fireEvent.change(screen.getByLabelText('Search feeds'), { target: { value: 'switzerland' } })
    expect([...tree.querySelectorAll('.news-tree-row')].map(row => row.textContent)).toEqual(['Switzerland2', 'NZZ2'])
    fireEvent.change(screen.getByLabelText('Search feeds'), { target: { value: 'zzz' } })
    expect(within(tree).getByRole('status').textContent).toBe('No feed matches “zzz”.')
  })

  it('adds, renames and removes folders in the tree; an empty folder stays', async () => {
    const { show, settings, menu, api } = harness()
    show('news.panel')
    await settle()
    fireEvent.click(screen.getByLabelText('Feeds'))
    expect(screen.queryByText('Add feed')).toBeNull()
    fireEvent.click(screen.getByText('Add folder'))
    const name = screen.getByLabelText('Folder name')
    fireEvent.change(name, { target: { value: '  Sport  ' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    await settle()
    expect(settings.folders).toEqual(['Switzerland', 'International', 'Sport'])
    const feeds = document.querySelector('.news-feeds') as HTMLElement
    expect(within(feeds).getByText('Sport')).toBeTruthy()
    menu.mockResolvedValueOnce('rename')
    fireEvent.contextMenu(within(feeds).getByText('Sport'))
    await settle()
    const rename = screen.getByLabelText('Folder name') as HTMLInputElement
    expect(rename.value).toBe('Sport')
    fireEvent.change(rename, { target: { value: 'Sports' } })
    fireEvent.keyDown(rename, { key: 'Enter' })
    await settle()
    expect(settings.folders).toEqual(['Switzerland', 'International', 'Sports'])
    menu.mockResolvedValueOnce('remove')
    fireEvent.contextMenu(within(feeds).getByText('International'))
    await settle()
    expect(api.ui.confirm).toHaveBeenCalled()
    expect(settings.folders).toEqual(['Switzerland', 'Sports'])
    expect((settings.feeds as { id: string; group: string }[]).map(feed => [feed.id, feed.group])).toEqual([['nzz', 'Switzerland'], ['nyt', ''], ['off', '']])
  })

  it('opens the page\'s Sources editor from a folder\'s menu, with a new feed for that folder', async () => {
    const { show, menu, api } = harness()
    show('news.panel')
    show('news.page')
    await settle()
    fireEvent.click(screen.getByLabelText('Feeds'))
    menu.mockResolvedValueOnce('add')
    fireEvent.contextMenu(within(document.querySelector('.news-feeds') as HTMLElement).getByText('Switzerland'))
    await settle()
    expect(api.workspace.openMainTab).toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Add feed to Switzerland' })).toBeTruthy()
    expect(screen.getByLabelText('Folder').closest('.news-form-field')!.textContent).toContain('Switzerland')
  })

  it('names a feed that failed, on its row', async () => {
    const { show } = harness({ feeds: [{ id: 'bad', name: 'Broken', url: 'https://broken.example/rss', group: '', enabled: true, parser: '' }] })
    show('news.panel')
    await settle()
    expect(screen.getByRole('alert').textContent).toBe('Broken: The feed was not found at this address.')
    fireEvent.click(screen.getByLabelText('Feeds'))
    expect(screen.getByLabelText('The feed was not found at this address.')).toBeTruthy()
  })

  it('starts with the default feeds, NZZ and The New York Times among them', async () => {
    const { show, calls } = harness({ feeds: null })
    show('news.panel')
    await settle()
    expect(calls.filter(call => call.name === 'feed')).toHaveLength(DEFAULT_FEEDS.length)
    fireEvent.click(screen.getByLabelText('Feeds'))
    const feeds = document.querySelector('.news-feeds') as HTMLElement
    expect(within(feeds).getByText('The New York Times')).toBeTruthy()
    expect(within(feeds).getByText('ETH News')).toBeTruthy()
  })
})

describe('page and settings', () => {
  it('makes a raw answer readable: JSON indented, XML one element per line, both tinted', () => {
    expect(rawKind('  {"a": 1}')).toBe('json')
    expect(rawKind('<rss/>', 'text/plain')).toBe('xml')
    expect(rawKind('hello', 'application/json')).toBe('json')
    const json = prettyRaw('{"items":[{"title":"A","n":2,"ok":true}]}', 'json')
    expect(rawText(json)).toBe('{\n  "items": [\n    {\n      "title": "A",\n      "n": 2,\n      "ok": true\n    }\n  ]\n}')
    expect(json[1].map(token => token.kind)).toEqual(['text', 'key', 'punct', 'text', 'punct'])
    const xml = prettyRaw('<?xml version="1.0"?><rss><channel><title> A  &amp; B </title><item><enclosure url="x.jpg"/></item></channel></rss>', 'xml')
    expect(rawText(xml)).toBe('<rss>\n  <channel>\n    <title>A & B</title>\n    <item>\n      <enclosure url="x.jpg"/>\n    </item>\n  </channel>\n</rss>')
    expect(xml[4].filter(token => token.kind !== 'text' && token.kind !== 'punct').map(token => [token.kind, token.text])).toEqual([['tag', 'enclosure'], ['attr', 'url'], ['string', '"x.jpg"']])
    expect(rawText(prettyRaw('{broken', 'json'))).toBe('{broken')
  })

  it('edits a feed under two fixed bars, shows its raw answer and opens the rules reference', async () => {
    const { show, api, calls } = harness()
    show('news.panel')
    const page = show('news.page')
    await settle()
    fireEvent.click(screen.getByLabelText('Feeds'))
    fireEvent.click(screen.getByLabelText('Edit sources'))
    fireEvent.click(within(document.querySelector('.news-feeds') as HTMLElement).getByText('NZZ'))
    await settle()
    const segments = () => api.interop.extensions.providers(METADATA_PANEL_SEGMENT_V1).map(entry => entry.extension)
    expect(segments().map(segment => [segment.id, segment.pluginTabs])).toEqual([['news.rules', true]])
    const bars = [...page.container.querySelectorAll('.news-sources-head > .news-sources-bar')]
    expect(bars.map(bar => bar.className)).toEqual(['news-sources-bar title', 'news-sources-bar sub'])
    expect(bars[0].querySelector('h2')!.textContent).toBe('NZZ')
    expect([...bars[0].querySelectorAll('button')].map(button => button.getAttribute('aria-label'))).toEqual(['Raw data', "Refresh feed", "Remove"])
    expect(bars[1].textContent).toContain('https://www.nzz.ch/recent.rss')
    expect([...page.container.querySelector('.news-sources-page')!.children].map(child => child.className)).toEqual(['news-sources-head', 'news-sources-body'])
    expect(page.container.querySelector('.news-raw')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Raw data' }))
    await settle()
    expect(page.container.querySelector('.news-form')).toBeNull()
    expect(calls.some(call => call.name === 'raw' && call.url === 'https://www.nzz.ch/recent.rss')).toBe(true)
    const raw = page.container.querySelector('.news-raw')!
    expect(raw.querySelector('.news-raw-head h3')!.textContent).toBe('Raw data')
    expect([...raw.children].map(child => child.className)).toEqual(['news-raw-head', 'news-raw-body'])
    expect(raw.querySelector('.news-raw-meta')!.textContent).toBe('XML · 120 B · 9 lines')
    expect([...raw.querySelectorAll('.news-raw-code > div')].map(line => line.textContent)[4]).toBe('      <title>Zürich & Bern</title>')
    expect(raw.querySelector('.news-raw-code .tag')!.textContent).toBe('rss')
    fireEvent.click(screen.getByLabelText('Copy'))
    await settle()
    expect(api.ui.writeClipboardText).toHaveBeenCalledWith(expect.stringContaining('<enclosure url="https://img.example/a.jpg"/>'))
    fireEvent.click(screen.getByRole('button', { name: 'Raw data' }))
    expect(page.container.querySelector('.news-raw')).toBeNull()
    expect(page.container.querySelector('details')).toBeNull()
    fireEvent.click(screen.getByLabelText('Parsing rules reference'))
    await settle()
    expect(api.workspace.showProperties).toHaveBeenCalledWith(undefined, { segmentId: 'news.rules' })
    const reference = render(segments()[0].render({} as never) as never)
    expect([...reference.container.querySelectorAll('.news-reference-list code')].length).toBe(19)
    reference.unmount()
    fireEvent.click(screen.getByLabelText('Edit sources'))
    await settle()
    expect(segments()).toEqual([])
  })

  it('lists every rule key and path form in the Properties reference', async () => {
    const { show, api } = harness()
    show('news.panel')
    await settle()
    expect(api.interop.extensions.providers(METADATA_PANEL_SEGMENT_V1)).toEqual([])
    fireEvent.click(screen.getByLabelText('Feeds'))
    fireEvent.click(screen.getByLabelText('Edit sources'))
    const view = render(api.interop.extensions.providers(METADATA_PANEL_SEGMENT_V1)[0].extension.render({} as never) as never)
    expect([...view.container.querySelectorAll('.news-reference-list code')].map(code => code.textContent)).toEqual(['format', 'items', 'title', 'link', 'date', 'summary', 'image', 'author', 'category', 'id', 'linkBase', 'ignoreCategories', 'limit', 'channel.item', 'media[0]', 'link[rel=alternate]', 'enclosure[type^=image]', 'enclosure@url', 'url | shareURL'])
    expect(view.container.querySelector('.news-reference-example .key')!.textContent).toBe('"format"')
    fireEvent.click(within(view.container).getByLabelText('Copy'))
    expect(api.ui.writeClipboardText).toHaveBeenCalledWith(expect.stringContaining('"items": "articles"'))
  })

  it('shows the articles with teasers and pictures from the backend, titled after the selection', async () => {
    const { show, api, calls } = harness()
    show('news.page')
    await settle()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('About World update')).toBeTruthy()
    expect(calls.some(call => call.name === 'image' && call.url === 'https://img.example/a.jpg')).toBe(true)
    expect(document.querySelector('.news-card-image img')?.getAttribute('src')).toBe('data:image/png;base64,AA==')
    expect(api.workspace.setMainTabTitle).toHaveBeenLastCalledWith('News', undefined)
    expect(screen.getAllByRole('listitem').some(item => item.hasAttribute('title'))).toBe(false)
  })

  it('switches the page between the list and a newspaper grid and keeps the choice', async () => {
    const { show, settings } = harness()
    const view = show('news.page')
    await settle()
    expect(screen.getByLabelText('List').getAttribute('aria-pressed')).toBe('true')
    expect([...document.querySelectorAll('.news-page-side > *')].map(node => node.getAttribute('aria-label') ?? node.className)).toEqual(['Search news', 'news-bar-sep', 'Layout', 'news-bar-sep', 'Refresh'])
    fireEvent.click(screen.getByLabelText('Grid'))
    await settle()
    expect(settings.pageLayout).toBe('grid')
    const tiles = [...document.querySelectorAll('.news-front .news-tile')]
    expect(tiles.map(tile => tile.querySelector('h3')!.textContent)).toEqual(['World update', 'Zürich wächst', 'Bern baut'])
    expect(tiles.map(tile => tile.classList[1])).toEqual(['lead', 'side', 'side'])
    expect(document.querySelector('.news-tile.lead .news-tile-image img')?.getAttribute('src')).toBe('data:image/png;base64,AA==')
    view.unmount()
    show('news.page')
    await settle()
    expect(screen.getByLabelText('Grid').getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('.news-front')).toBeTruthy()
  })

  it('searches from one icon in the bar, like Cinema: the title turns into the field and the button into ×', async () => {
    const { show } = harness()
    show('news.page')
    await settle()
    expect(document.querySelector('.news-page-body .search-field')).toBeNull()
    expect(document.querySelector('.news-page-bar h1')!.textContent).toBe('News')
    fireEvent.click(screen.getByLabelText('Search news', { selector: 'button' }))
    const input = screen.getByLabelText('Search news', { selector: 'input' })
    expect(document.querySelector('.news-page-bar h1')).toBeNull()
    fireEvent.change(input, { target: { value: 'bern' } })
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(document.querySelector('.news-page-bar h1')).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    fireEvent.keyDown(document, { key: 'f', metaKey: true })
    expect(screen.getByLabelText('Search news', { selector: 'input' })).toBeTruthy()
    await settle()
  })

  it('shows the categories as tags under the source line; a tag filters the page and shows in the search field', async () => {
    const { show, open } = harness()
    show('news.page')
    await settle()
    const card = screen.getByText('Zürich wächst').closest('[role="listitem"]') as HTMLElement
    expect(card.querySelector('.news-kicker')!.textContent).toBe('NZZ')
    expect([...card.querySelectorAll('.news-tag')].map(tag => tag.textContent)).toEqual(['Zürich'])
    fireEvent.click(screen.getByLabelText('Filter by tag Zürich'))
    expect(open).not.toHaveBeenCalled()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(document.querySelector('.news-search-tag')!.textContent).toBe('#Zürich')
    fireEvent.click(screen.getByLabelText('Filter by tag Zürich', { selector: '.news-tag' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(open).toHaveBeenLastCalledWith('https://site.example/Z%C3%BCrich%20w%C3%A4chst', { newTab: false })
    await settle()
  })

  it('publishes footer details for the page: counts, tags, feeds, layout and search', async () => {
    const { show, api } = harness()
    const view = show('news.page')
    await settle()
    const provider = api.interop.extensions.providers(WORKSPACE_DETAILS_V1)[0].extension
    expect(provider.pluginViews).toBe(true)
    expect(config.provides).toContainEqual({ id: 'workspace.details', kind: 'extension', version: '1.0.0' })
    expect(provider.defaultItems).toEqual(['articles', 'fresh', 'updated'])
    const text = () => Object.fromEntries(Object.entries(provider.getSnapshot({ selectedItemIds: [] }).items).map(([id, value]) => [id, value.text]))
    expect(text()).toMatchObject({ selection: 'Home', articles: '3', fresh: '2', sources: '2', topTags: 'World, Zürich', tags: '2', feeds: '2 / 3', layout: 'List' })
    expect(provider.getSnapshot({ selectedItemIds: [] }).items.articles.visual).toMatchObject({ kind: 'icon' })
    fireEvent.click(screen.getByLabelText('Filter by tag World'))
    expect(text()).toMatchObject({ articles: '1', search: '#World' })
    view.unmount()
    expect(provider.getSnapshot({ selectedItemIds: [] }).items).toEqual({})
  })

  it('lists every feed with its state, switches one off and removes one', async () => {
    const { show, settings } = harness()
    show('news.settings')
    await settle()
    expect(screen.getByText('2 articles')).toBeTruthy()
    expect(screen.getByText('Off')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Remove The New York Times'))
    await settle()
    expect((settings.feeds as { id: string }[]).map(feed => feed.id)).toEqual(['nzz', 'off'])
    expect(screen.queryByText('Restore default feeds')).toBeNull()
  })
})

describe('helpers and catalogs', () => {
  it('keeps an unchanged article as the same object when its feed is read again, so memoized rows skip it', async () => {
    let title = 'World update'
    const { api } = harness(undefined, input => String(input.url).includes('nytimes')
      ? result('NYT', [{ title, minutes: 30 }, { title: 'Markets', minutes: 40 }])
      : result('NZZ', [{ title: 'Zürich wächst', minutes: 5 }]))
    const store = newsStore(api)
    await store.refresh()
    const first = store.articles([])
    expect(store.articles([])).toBe(first)
    store.select([])
    await store.refresh(true)
    const second = store.articles(store.selection())
    expect(second.map(article => article.title)).toEqual(first.map(article => article.title))
    expect(second.every((article, index) => article === first[index])).toBe(true)
    title = 'World update, revised'
    await store.reload('nyt')
    const third = store.articles(store.selection())
    expect(third.find(article => article.title === 'Markets')).toBe(first.find(article => article.title === 'Markets'))
    expect(third.find(article => article.title === 'World update, revised')).toBeDefined()
    expect(third.find(article => article.feedId === 'nzz')).toBe(first.find(article => article.feedId === 'nzz'))
  })

  it('picks one key or toggles it with Shift', () => {
    expect(pick([], 'feed:a', false)).toEqual(['feed:a'])
    expect(pick(['feed:a'], 'feed:a', false)).toEqual([])
    expect(pick(['feed:a'], 'group:b', true)).toEqual(['feed:a', 'group:b'])
    expect(pick(['feed:a', 'group:b'], 'feed:a', true)).toEqual(['group:b'])
    expect(matching([], 'x')).toEqual([])
  })

  it('sets the front page: the first pictured article leads, four headlines beside it, two under it, pictured cards, then briefs', () => {
    const list = ['a', 'B', 'c', 'D', 'e', 'F', 'g', 'H', 'i', 'J', 'k'].map(key => ({ key, image: key === key.toUpperCase() ? 'x' : '' }))
    const page = frontPage(list)
    expect(page.lead?.key).toBe('B')
    expect(page.side.map(entry => entry.key)).toEqual(['a', 'c', 'D', 'e'])
    expect(page.subs.map(entry => entry.key)).toEqual(['F', 'H'])
    expect(page.cards.map(entry => entry.key)).toEqual(['J'])
    expect(page.briefs.map(entry => entry.key)).toEqual(['g', 'i', 'k'])
    expect(frontPage(list.slice(0, 7)).subs.map(entry => entry.key)).toEqual(['F', 'g'])
    expect(frontPage([{ image: '' }]).lead).toEqual({ image: '' })
    expect(frontPage([]).lead).toBeNull()
  })

  it('arranges feeds after a drag: a feed joins the group above it, a group title takes its feeds along', () => {
    const feeds = [{ id: 'a', group: 'X' }, { id: 'b', group: 'X' }, { id: 'c', group: 'Y' }, { id: 'd', group: 'Z' }].map(feed => ({ ...feed, name: feed.id, url: '', enabled: true, parser: '' }))
    const g = (group: string): TreeRow => ({ kind: 'group', key: `group:${group}`, group })
    const f = (id: string): TreeRow => ({ kind: 'feed', key: `feed:${id}`, feed: feeds.find(feed => feed.id === id)! })
    expect(arrange(feeds, [g('X'), f('a'), g('Y'), f('b'), f('c'), g('Z'), f('d')], false).map(feed => `${feed.id}${feed.group}`)).toEqual(['aX', 'bY', 'cY', 'dZ'])
    expect(arrange(feeds, [g('Y'), f('c'), g('X'), f('a'), f('b'), g('Z'), f('d')], true).map(feed => feed.id)).toEqual(['c', 'a', 'b', 'd'])
    expect(arrange(feeds, [g('X'), g('Y'), f('c'), f('a'), g('Z'), f('d')], false).map(feed => `${feed.id}${feed.group}`)).toEqual(['b' + 'X', 'cY', 'aY', 'dZ'].sort((p, q) => ['bX', 'cY', 'aY', 'dZ'].indexOf(p) - ['bX', 'cY', 'aY', 'dZ'].indexOf(q)))
  })

  it('keeps the five catalogs on the same keys and placeholders, with real umlauts', () => {
    const keys = Object.keys(en)
    const holes = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort().join()
    for (const catalog of [de, es, fr, zh] as Record<string, string>[]) {
      expect(Object.keys(catalog)).toEqual(keys)
      for (const key of keys) expect(holes(catalog[key]), key).toBe(holes((en as Record<string, string>)[key]))
      expect(Object.values(catalog).join('')).not.toContain('�')
    }
    expect(Object.values(de).join('')).toMatch(/[äöü]/)
  })
})
