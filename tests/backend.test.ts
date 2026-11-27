import { describe, expect, it, vi } from 'vitest'
import type { PluginBackendApi } from '@valley/plugin-sdk'

type PluginFetchRequest = Parameters<PluginBackendApi['network']['fetch']>[0]
import { charsetOf, decodeBody, register } from '../src/backend/index'

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const utf8 = (text: string) => base64(new TextEncoder().encode(text))
const RSS = '<rss><channel><title>Site</title><link>https://site.example/</link><item><title>Grüezi</title><link>https://site.example/a</link></item></channel></rss>'

function backend(answer: (request: PluginFetchRequest) => { status: number; headers?: Record<string, string>; bodyBase64?: string } | Promise<never>) {
  const handlers = new Map<string, (payload: unknown) => unknown>()
  const fetch = vi.fn(async (request: PluginFetchRequest) => { const value = await answer(request); return { headers: {}, bodyBase64: '', ...value } })
  const api = {
    rpc: { handle: (name: string, fn: (payload: unknown) => unknown) => { handlers.set(name, fn); return () => handlers.delete(name) } },
    network: { fetch, cancel: vi.fn(async () => true) }
  }
  const dispose = register(api as unknown as PluginBackendApi)
  const call = (name: string, payload: unknown) => Promise.resolve(handlers.get(name)!(payload))
  return { call, fetch, dispose, handlers }
}

describe('backend', () => {
  it('reads a feed once per ten minutes, and again when forced or the rules change', async () => {
    const { call, fetch } = backend(() => ({ status: 200, headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' }, bodyBase64: utf8(RSS) }))
    const first = await call('feed', { url: 'https://site.example/rss', parser: '' }) as { title: string; articles: { title: string }[]; fetchedAt: number }
    expect(first.title).toBe('Site')
    expect(first.articles[0].title).toBe('Grüezi')
    expect(first.fetchedAt).toBeGreaterThan(0)
    await call('feed', { url: 'https://site.example/rss', parser: '' })
    expect(fetch).toHaveBeenCalledTimes(1)
    await call('feed', { url: 'https://site.example/rss', parser: '', force: true })
    await call('feed', { url: 'https://site.example/rss', parser: '{"limit": 1}' })
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch.mock.calls[0][0]).toMatchObject({ method: 'GET', maxResponseBytes: 4_000_000, headers: { 'User-Agent': expect.stringContaining('Valley-News') } })
  })

  it('names rule, address and site problems', async () => {
    const statuses = [404, 403, 429, 500]
    const { call } = backend(() => ({ status: statuses.shift() ?? 200, bodyBase64: utf8('<html><body>x</body></html>') }))
    await expect(call('feed', { url: 'https://site.example/rss', parser: '{"titel": 1}' })).rejects.toThrow('parser.unknownKey:titel')
    await expect(call('feed', { url: 'file:///etc/passwd', parser: '' })).rejects.toThrow('feed.badUrl')
    for (const key of ['feed.notFound', 'feed.forbidden', 'feed.rateLimit', 'feed.serviceError']) await expect(call('feed', { url: `https://site.example/${key}`, parser: '' })).rejects.toThrow(key)
    await expect(call('feed', { url: 'https://site.example/page', parser: '' })).rejects.toThrow('feed.notFeed')
  })

  it('reports an unreachable feed and does not keep the failure', async () => {
    let fail = true
    const { call, fetch } = backend(() => fail ? Promise.reject(new Error('net::ERR_NAME_NOT_RESOLVED')) : { status: 200, bodyBase64: utf8(RSS) })
    await expect(call('feed', { url: 'https://site.example/rss', parser: '' })).rejects.toThrow('feed.unreachable')
    fail = false
    await expect(call('feed', { url: 'https://site.example/rss', parser: '' })).resolves.toMatchObject({ title: 'Site' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('serves pictures as data URIs and refuses what is not one', async () => {
    const { call } = backend(request => request.url.endsWith('.png') ? { status: 200, headers: { 'content-type': 'image/png' }, bodyBase64: 'iVBORw0KGgo=' } : { status: 200, headers: { 'content-type': 'text/html' }, bodyBase64: utf8('<html/>') })
    await expect(call('image', { url: 'https://img.example/a.png' })).resolves.toBe('data:image/png;base64,iVBORw0KGgo=')
    await expect(call('image', { url: 'https://img.example/page' })).rejects.toThrow('feed.notImage')
  })

  it('decodes the body in its declared encoding', () => {
    const latin = new Uint8Array([...new TextEncoder().encode('<?xml version="1.0" encoding="ISO-8859-1"?><t>'), 0xfc, ...new TextEncoder().encode('</t>')])
    expect(charsetOf('', latin)).toBe('iso-8859-1')
    expect(decodeBody(base64(latin), 'text/xml')).toContain('<t>ü</t>')
    expect(charsetOf('text/xml; charset="windows-1252"', new Uint8Array())).toBe('windows-1252')
    expect(decodeBody(utf8('Zürich'), 'application/json')).toBe('Zürich')
  })

  it('removes its handlers and cancels running requests when disposed', async () => {
    let release: () => void = () => {}
    const { call, dispose, handlers } = backend(() => new Promise<never>((_, reject) => { release = () => reject(new Error('cancelled')) }))
    const pending = call('feed', { url: 'https://site.example/rss', parser: '' })
    await new Promise(resolve => setTimeout(resolve, 0))
    await dispose()
    release()
    await expect(pending).rejects.toThrow()
    expect(handlers.size).toBe(0)
  })
})
