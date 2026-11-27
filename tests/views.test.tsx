import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentType } from 'react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { register } from '../src/index'
import { DEFAULT_FEEDS, type FeedResult } from '../src/feeds'
import { pick, matching } from '../src/panel'
import en from '../locales/en.json'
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
  it('lists the articles of every switched-on feed newest first, like Poly\'s ETH News list: title and date, summary, source and category chips', async () => {
    const { show, calls } = harness()
    show('news.panel')
    await settle()
    expect(calls.filter(call => call.name === 'feed').map(call => call.url)).toEqual([FEEDS[0].url, FEEDS[1].url])
    const rows = screen.getAllByRole('button').filter(button => button.classList.contains('news-row'))
    expect(rows.map(row => row.querySelector('.news-row-title')!.textContent)).toEqual(['Zürich wächst', 'World update', 'Bern baut'])
    expect([...rows[0].querySelectorAll('.news-chip')].map(chip => chip.textContent)).toEqual(['NZZ', 'Zürich'])
    expect(rows[0].querySelector('.news-row-date')!.textContent).toMatch(/\d{1,2}:\d{2}|\d{1,2}\s?\w+/)
    expect(rows[0].querySelector('.news-row-date')!.classList.contains('new')).toBe(true)
    expect(rows[2].querySelector('.news-row-date')!.classList.contains('new')).toBe(false)
    expect(rows[0].querySelector('.news-row-summary')!.textContent).toBe('About Zürich wächst')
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

  it('filters by group and feed from the Feeds section, and Shift adds one', async () => {
    const { show } = harness()
    show('news.panel')
    await settle()
    const feeds = document.querySelector('.news-feeds')!
    fireEvent.click(within(feeds as HTMLElement).getByText('International').closest('button')!)
    expect(screen.queryByText('Zürich wächst')).toBeNull()
    expect(screen.getByText('World update')).toBeTruthy()
    expect(feeds.querySelector('.news-feeds-active')!.textContent).toBe('International')
    fireEvent.click(within(feeds as HTMLElement).getByText('NZZ').closest('button')!, { shiftKey: true })
    expect(screen.getByText('Zürich wächst')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Show all news'))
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

  it('adds a feed with parsing rules after reading it once, and refuses rules that are not valid', async () => {
    const { show, settings, calls } = harness(undefined, input => String(input.url).includes('custom') ? result('Custom Daily', [{ title: 'Custom story', minutes: 1 }]) : result('NZZ', []))
    show('news.panel')
    await settle()
    fireEvent.click(screen.getByLabelText('Add feed'))
    fireEvent.change(screen.getByLabelText('Feed address (RSS, Atom or JSON)'), { target: { value: 'https://custom.example/api' } })
    const group = screen.getByLabelText('Group')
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
    expect(screen.queryByLabelText('Feed address (RSS, Atom or JSON)')).toBeNull()
    expect(screen.getByText('Custom story')).toBeTruthy()
  })

  it('names a feed that failed, on its row', async () => {
    const { show } = harness({ feeds: [{ id: 'bad', name: 'Broken', url: 'https://broken.example/rss', group: '', enabled: true, parser: '' }] })
    show('news.panel')
    await settle()
    expect(screen.getByRole('alert').textContent).toBe('Broken: The feed was not found at this address.')
    expect(screen.getByLabelText('The feed was not found at this address.')).toBeTruthy()
  })

  it('starts with the default feeds, NZZ and The New York Times among them', async () => {
    const { show, calls } = harness({ feeds: null })
    show('news.panel')
    await settle()
    expect(calls.filter(call => call.name === 'feed')).toHaveLength(DEFAULT_FEEDS.length)
    const feeds = document.querySelector('.news-feeds') as HTMLElement
    expect(within(feeds).getByText('The New York Times')).toBeTruthy()
    expect(within(feeds).getByText('ETH News')).toBeTruthy()
  })
})

describe('page and settings', () => {
  it('shows the articles with teasers and pictures from the backend, titled after the selection', async () => {
    const { show, api, calls } = harness()
    show('news.page')
    await settle()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('About World update')).toBeTruthy()
    expect(calls.some(call => call.name === 'image' && call.url === 'https://img.example/a.jpg')).toBe(true)
    expect(document.querySelector('.news-card-image img')?.getAttribute('src')).toBe('data:image/png;base64,AA==')
    expect(api.workspace.setMainTabTitle).toHaveBeenLastCalledWith('News', undefined)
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
    fireEvent.click(screen.getByText('Restore default feeds'))
    await settle()
    expect((settings.feeds as unknown[]).length).toBe(2 + DEFAULT_FEEDS.length - 1)
  })
})

describe('helpers and catalogs', () => {
  it('picks one key or toggles it with Shift', () => {
    expect(pick([], 'feed:a', false)).toEqual(['feed:a'])
    expect(pick(['feed:a'], 'feed:a', false)).toEqual([])
    expect(pick(['feed:a'], 'group:b', true)).toEqual(['feed:a', 'group:b'])
    expect(pick(['feed:a', 'group:b'], 'feed:a', true)).toEqual(['group:b'])
    expect(matching([], 'x')).toEqual([])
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
