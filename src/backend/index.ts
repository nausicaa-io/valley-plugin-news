import type { PluginBackendApi } from '@valley/plugin-sdk'
import { httpUrl, readFeed, readRules, RuleError, type FeedResult } from '../feeds'

const CLIENT = 'Valley-News/1.0 (+https://github.com/nausicaa-io)'
const FEED_TTL = 10 * 60_000
const MAX_FEEDS = 200
const MAX_FEED_BYTES = 4_000_000
const MAX_IMAGE_BYTES = 1_500_000
const MAX_IMAGE_CACHE = 16 * 1024 * 1024
const MAX_PARALLEL = 4
const MAX_RAW_CHARS = 400_000
const IMAGE_TYPES = /^image\/(png|jpe?g|gif|webp|avif|svg\+xml)$/i

/** Bytes from base64. */
function bytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const result = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) result[index] = binary.charCodeAt(index)
  return result
}

/** The encoding a response names in its Content-Type or, for XML, in its declaration; UTF-8 otherwise. */
export function charsetOf(contentType: string, head: Uint8Array): string {
  const header = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1]
  if (header) return header.toLowerCase()
  let start = ''
  for (let index = 0; index < Math.min(head.length, 200); index++) start += String.fromCharCode(head[index])
  return /<\?xml[^>]*encoding\s*=\s*["']([\w-]+)["']/i.exec(start)?.[1]?.toLowerCase() ?? 'utf-8'
}

/** A response body as text in its declared encoding. */
export function decodeBody(base64: string, contentType: string): string {
  const data = bytes(base64)
  const charset = charsetOf(contentType, data)
  try { return new TextDecoder(charset).decode(data) } catch { /* unknown label */ }
  if (/^(iso-8859-1|latin1|windows-1252|cp1252|us-ascii|ascii)$/.test(charset)) { let text = ''; for (const byte of data) text += String.fromCharCode(byte); return text }
  return new TextDecoder('utf-8').decode(data)
}

function input(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalidInput')
  return value as Record<string, unknown>
}
function urlOf(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2048 || !httpUrl(value)) throw new Error('feed.badUrl')
  return value
}

export interface FeedAnswer extends FeedResult { fetchedAt: number }
/** A feed's answer as it came, for the editor's raw view: at most 400,000 characters of it. */
export interface RawAnswer { body: string; contentType: string; length: number }

export function register(api: PluginBackendApi): () => Promise<void> {
  const requests = new Set<string>()
  const feeds = new Map<string, { at: number; value: Promise<FeedAnswer> }>()
  const images = new Map<string, Promise<string>>()
  const imageSizes = new Map<string, number>()
  let imageBytes = 0
  let disposed = false

  let running = 0
  const waiting: (() => void)[] = []
  const slot = async () => {
    while (running >= MAX_PARALLEL) await new Promise<void>(resolve => waiting.push(resolve))
    running++
    return () => { running--; waiting.shift()?.() }
  }
  const get = async (url: string, accept: string, maxResponseBytes: number) => {
    if (disposed) throw new Error('unavailable')
    const release = await slot()
    const requestId = crypto.randomUUID()
    requests.add(requestId)
    try {
      const result = await api.network.fetch({ url, method: 'GET', headers: { Accept: accept, 'User-Agent': CLIENT }, requestId, timeoutMs: 20_000, maxResponseBytes })
      if (disposed) throw new Error('unavailable')
      const header = (name: string) => Object.entries(result.headers).find(([key]) => key.toLowerCase() === name)?.[1] ?? ''
      if (result.status === 404 || result.status === 410) throw new Error('feed.notFound')
      if (result.status === 401 || result.status === 403) throw new Error('feed.forbidden')
      if (result.status === 429) throw new Error('feed.rateLimit')
      if (result.status < 200 || result.status >= 300) throw new Error('feed.serviceError')
      return { body: result.bodyBase64, contentType: header('content-type') }
    } catch (error) {
      if (error instanceof Error && (error.message.startsWith('feed.') || error.message === 'unavailable')) throw error
      const message = error instanceof Error ? error.message : ''
      throw new Error(/too large|exceed|limit/i.test(message) ? 'feed.tooLarge' : /declared/i.test(message) ? 'feed.blocked' : 'feed.unreachable')
    } finally { requests.delete(requestId); release() }
  }

  const load = async (url: string, parser: string): Promise<FeedAnswer> => {
    const rules = readRules(parser)
    const { body, contentType } = await get(url, 'application/rss+xml, application/atom+xml, application/feed+json, application/json, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5', MAX_FEED_BYTES)
    return { ...readFeed(decodeBody(body, contentType), contentType, rules, url), fetchedAt: Date.now() }
  }

  /** `feed`: one feed read with its rules, kept ten minutes per URL and rules unless `force`. */
  const feed = async (raw: unknown): Promise<FeedAnswer> => {
    const request = input(raw), url = urlOf(request.url)
    const parser = typeof request.parser === 'string' ? request.parser.slice(0, 8000) : ''
    const key = `${url}\n${parser}`
    const cached = feeds.get(key)
    if (cached && request.force !== true && Date.now() - cached.at < FEED_TTL) return cached.value
    const value = load(url, parser)
    feeds.delete(key)
    feeds.set(key, { at: Date.now(), value })
    while (feeds.size > MAX_FEEDS) feeds.delete(feeds.keys().next().value!)
    value.catch(() => { if (feeds.get(key)?.value === value) feeds.delete(key) })
    // A rule or reading problem travels as `key:value`, so the views can name what was wrong.
    return value.catch(error => { throw error instanceof RuleError ? new Error(error.value ? `${error.message}:${error.value}` : error.message) : error })
  }

  /** `raw`: the feed's answer as text, read anew each time (the editor asks once per feed or test). */
  const raw = async (request: unknown): Promise<RawAnswer> => {
    const url = urlOf(input(request).url)
    const { body, contentType } = await get(url, 'application/rss+xml, application/atom+xml, application/feed+json, application/json, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5', MAX_FEED_BYTES)
    const text = decodeBody(body, contentType)
    return { body: text.slice(0, MAX_RAW_CHARS), contentType, length: text.length }
  }

  /** `image`: an article picture as a data URI, so the sandboxed views can show it; kept up to 16 MB, oldest first. */
  const image = async (raw: unknown): Promise<string> => {
    const url = urlOf(input(raw).url)
    const cached = images.get(url)
    if (cached) { images.delete(url); images.set(url, cached); return cached }
    const value = get(url, 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/svg+xml', MAX_IMAGE_BYTES).then(({ body, contentType }) => {
      const type = contentType.split(';')[0].trim()
      if (!IMAGE_TYPES.test(type)) throw new Error('feed.notImage')
      return `data:${type.toLowerCase()};base64,${body}`
    })
    images.set(url, value)
    value.then(uri => {
      imageSizes.set(url, uri.length)
      imageBytes += uri.length
      while (imageBytes > MAX_IMAGE_CACHE && images.size > 1) {
        const oldest = images.keys().next().value!
        images.delete(oldest)
        imageBytes -= imageSizes.get(oldest) ?? 0
        imageSizes.delete(oldest)
      }
    }, () => images.delete(url))
    return value
  }

  const offs = [api.rpc.handle('feed', feed), api.rpc.handle('image', image), api.rpc.handle('raw', raw)]
  return async () => {
    disposed = true
    for (const off of offs) off()
    feeds.clear()
    images.clear()
    await Promise.all([...requests].map(id => api.network.cancel(id).catch(() => false)))
  }
}
