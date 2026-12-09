/**
 * Feeds, their parsing rules and the articles read from them. Pure functions shared by the backend (which fetches
 * and parses) and the views (which validate rules while they are typed).
 *
 * A feed's `parser` is optional JSON text that tells News how to read it. Without one, RSS 2.0, RSS 1.0 (RDF),
 * Atom and JSON Feed are recognised and read on their own; rules override only the fields they name, so
 * `{ "image": "enclosure@url" }` is a complete rule set. Paths (see README) walk child elements or properties with
 * `.`, pick with `[n]`, `[key=value]` or `[key^=prefix]`, read an XML attribute or JSON property with `@name`, and
 * offer alternatives with `|`.
 */
import { elements, parseXml, textOf, decodeEntities, type XmlElement, type XmlNode } from './xml'

export interface Feed {
  id: string
  name: string
  url: string
  group: string
  enabled: boolean
  /** JSON text of {@link ParserRules}; empty for automatic reading. */
  parser: string
}

export interface Article {
  id: string
  title: string
  link: string
  /** Milliseconds since the epoch, or null when the feed gave no readable date. */
  date: number | null
  summary: string
  image: string
  author: string
  categories: string[]
}

export interface FeedResult {
  title: string
  link: string
  format: FeedFormat
  articles: Article[]
}

export type FeedFormat = 'rss' | 'atom' | 'json'
export const FIELDS = ['id', 'title', 'link', 'date', 'summary', 'image', 'author', 'category'] as const
export type Field = typeof FIELDS[number]

export interface ParserRules {
  format: 'auto' | FeedFormat
  /** Path from the document root to the list of items. */
  items: Path | null
  fields: Partial<Record<Field, Path>>
  linkBase: string
  ignoreCategories: string[]
  limit: number
}

export const DEFAULT_LIMIT = 50
export const MAX_LIMIT = 200
/** Every rule key, in the order the Settings help and the rules reference explain them. */
export const RULE_ORDER = ['format', 'items', 'title', 'link', 'date', 'summary', 'image', 'author', 'category', 'id', 'linkBase', 'ignoreCategories', 'limit'] as const
const RULE_KEYS = new Set<string>(RULE_ORDER)

/** A feed's identifier: lowercase letters, digits and dashes, unique among the feeds. */
export function feedId(name: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  const base = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'feed'
  let id = base
  for (let index = 2; used.has(id); index++) id = `${base}-${index}`
  return id
}

const ETH_RULES = `{
  "ignoreCategories": ["News", "Homehero", "Industry News"]
}`
const TAGESSCHAU_RULES = `{
  "format": "json",
  "items": "news",
  "id": "externalId",
  "title": "title",
  "link": "shareURL | detailsweb",
  "date": "date",
  "summary": "firstSentence",
  "image": "teaserImage.imageVariants.16x9-512",
  "category": "topline"
}`

const feed = (id: string, name: string, url: string, group: string, parser = ''): Feed => ({ id, name, url, group, enabled: true, parser })
/** The feeds a realm starts with, grouped by where they report from. */
export const DEFAULT_FEEDS: readonly Feed[] = Object.freeze([
  feed('nzz', 'NZZ', 'https://www.nzz.ch/recent.rss', 'Switzerland'),
  feed('srf', 'SRF News', 'https://www.srf.ch/news/bnf/rss/1646', 'Switzerland'),
  feed('tages-anzeiger', 'Tages-Anzeiger', 'https://www.tagesanzeiger.ch/rss.html', 'Switzerland'),
  feed('eth-news', 'ETH News', 'https://www.ethz.ch/en/news-und-veranstaltungen/eth-news/news/_jcr_content.feed.html', 'Switzerland', ETH_RULES),
  feed('nyt', 'The New York Times', 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml', 'International'),
  feed('bbc', 'BBC News', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'International'),
  feed('guardian', 'The Guardian', 'https://www.theguardian.com/world/rss', 'International'),
  feed('washington-post', 'The Washington Post', 'https://feeds.washingtonpost.com/rss/world', 'International'),
  feed('al-jazeera', 'Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml', 'International'),
  feed('npr', 'NPR', 'https://feeds.npr.org/1001/rss.xml', 'International'),
  feed('financial-times', 'Financial Times', 'https://www.ft.com/rss/home', 'Business'),
  feed('economist', 'The Economist', 'https://www.economist.com/latest/rss.xml', 'Business'),
  feed('spiegel', 'Der Spiegel', 'https://www.spiegel.de/schlagzeilen/index.rss', 'Europe'),
  feed('tagesschau', 'tagesschau', 'https://www.tagesschau.de/api2u/homepage/', 'Europe', TAGESSCHAU_RULES),
  feed('le-monde', 'Le Monde', 'https://www.lemonde.fr/rss/une.xml', 'Europe'),
  feed('hacker-news', 'Hacker News', 'https://hnrss.org/frontpage', 'Technology')
].map(entry => Object.freeze(entry)))

const string = (value: unknown, max: number) => typeof value === 'string' ? value.slice(0, max) : ''
/** The saved feeds, or the defaults while none were saved; invalid entries are left out. */
export function savedFeeds(value: unknown): Feed[] {
  if (!Array.isArray(value)) return DEFAULT_FEEDS.map(entry => ({ ...entry }))
  const seen = new Set<string>()
  const result: Feed[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const entry = raw as Record<string, unknown>
    const id = string(entry.id, 64), url = string(entry.url, 2048).trim()
    if (!id || seen.has(id) || !httpUrl(url)) continue
    seen.add(id)
    result.push({ id, name: string(entry.name, 120).trim() || hostOf(url), url, group: string(entry.group, 80).trim(), enabled: entry.enabled !== false, parser: string(entry.parser, 8000) })
  }
  return result
}

export function httpUrl(value: string): boolean {
  try { const url = new URL(value); return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname) } catch { return false }
}
export function hostOf(value: string): string {
  try { return new URL(value).hostname.replace(/^www\./, '') } catch { return value }
}

// ---------------------------------------------------------------- paths

interface Filter { key: string; value: string; prefix: boolean }
interface Step { name: string; index: number | null; filters: Filter[]; attribute: string | null }
/** Alternatives, each a list of steps. */
export type Path = Step[][]

/** Splits on `separator` outside brackets. */
function split(text: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0, start = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '[') depth++
    else if (char === ']') depth = Math.max(0, depth - 1)
    else if (char === separator && depth === 0) { parts.push(text.slice(start, index)); start = index + 1 }
  }
  parts.push(text.slice(start))
  return parts
}

const STEP = /^([^[\]@]*)((?:\[[^\]]*\])*)(?:@([^\s[\]@]+))?$/
/** A path's text as steps; throws `parser.badPath` with the text. */
export function parsePath(text: string): Path {
  const alternatives = split(text, '|').map(part => part.trim()).filter(Boolean)
  if (!alternatives.length) throw new RuleError('parser.badPath', text)
  return alternatives.map(alternative => {
    if (alternative === '$') return []
    return split(alternative.replace(/^\$\.?/, ''), '.').map(segment => {
      const match = STEP.exec(segment.trim())
      if (!match || (!match[1] && !match[2] && !match[3])) throw new RuleError('parser.badPath', alternative)
      const step: Step = { name: match[1].trim(), index: null, filters: [], attribute: match[3] ?? null }
      for (const [, body] of match[2].matchAll(/\[([^\]]*)\]/g)) {
        const inner = body.trim()
        if (!inner) continue
        if (/^-?\d+$/.test(inner)) { step.index = Number(inner); continue }
        const filter = /^([^=^]+?)\s*(\^?=)\s*(.*)$/.exec(inner)
        if (!filter) throw new RuleError('parser.badPath', alternative)
        step.filters.push({ key: filter[1].trim(), value: filter[3].trim().replace(/^["']|["']$/g, ''), prefix: filter[2] === '^=' })
      }
      return step
    })
  })
}

type Value = XmlNode | unknown
const isElement = (value: unknown): value is XmlElement => Boolean(value && typeof value === 'object' && 'children' in (value as object) && 'attributes' in (value as object) && typeof (value as XmlElement).name === 'string')

function property(value: Value, key: string): unknown {
  if (isElement(value)) return value.attributes[key] ?? elements(value.children).find(child => child.name === key)
  if (value && typeof value === 'object' && !Array.isArray(value)) return (value as Record<string, unknown>)[key]
  return undefined
}
function scalar(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (isElement(value)) return textOf(value)
  return ''
}
function matches(value: Value, filter: Filter): boolean {
  const actual = scalar(property(value, filter.key)).trim()
  return filter.prefix ? actual.startsWith(filter.value) : actual === filter.value
}

function step(values: Value[], { name, index, filters, attribute }: Step): Value[] {
  let next: Value[] = []
  for (const value of values) {
    if (!name) { next.push(value); continue }
    if (isElement(value)) next.push(...elements(value.children).filter(child => child.name === name))
    else {
      const found = property(value, name)
      if (Array.isArray(found)) next.push(...found)
      else if (found !== undefined && found !== null) next.push(found)
    }
  }
  if (filters.length) next = next.filter(value => filters.every(filter => matches(value, filter)))
  if (index !== null) { const picked = next[index < 0 ? next.length + index : index]; next = picked === undefined ? [] : [picked] }
  if (attribute) next = next.map(value => property(value, attribute)).filter(value => value !== undefined && value !== null)
  return next
}

/** Every value the first alternative that finds any reaches. */
export function select(start: Value, path: Path): Value[] {
  for (const alternative of path) {
    let values: Value[] = Array.isArray(start) && !isElement(start) ? start : [start]
    for (const part of alternative) { values = step(values, part); if (!values.length) break }
    const found = values.filter(value => scalar(value).trim() || (value && typeof value === 'object'))
    if (found.length) return found
  }
  return []
}
const first = (start: Value, path: Path | undefined): string => {
  if (!path) return ''
  for (const value of select(start, path)) { const text = scalar(value).trim(); if (text) return text }
  return ''
}

// ---------------------------------------------------------------- rules

export class RuleError extends Error {
  constructor(key: string, readonly value = '') { super(key) }
}

/** The rules a feed's parser text gives; empty text gives automatic reading. Throws {@link RuleError}. */
export function readRules(text: string): ParserRules {
  const rules: ParserRules = { format: 'auto', items: null, fields: {}, linkBase: '', ignoreCategories: [], limit: DEFAULT_LIMIT }
  if (!text.trim()) return rules
  let raw: unknown
  try { raw = JSON.parse(text) } catch (error) { throw new RuleError('parser.invalidJson', error instanceof Error ? error.message : '') }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RuleError('parser.notObject')
  const entries = raw as Record<string, unknown>
  for (const key of Object.keys(entries)) if (!RULE_KEYS.has(key)) throw new RuleError('parser.unknownKey', key)
  if (entries.format !== undefined) {
    if (entries.format !== 'auto' && entries.format !== 'rss' && entries.format !== 'atom' && entries.format !== 'json') throw new RuleError('parser.badFormat', String(entries.format))
    rules.format = entries.format
  }
  const pathOf = (key: string): Path | undefined => {
    const value = entries[key]
    if (value === undefined) return undefined
    const parts = typeof value === 'string' ? [value] : Array.isArray(value) && value.every(part => typeof part === 'string') ? value as string[] : null
    if (!parts) throw new RuleError('parser.badPathType', key)
    return parsePath(parts.join('|'))
  }
  rules.items = pathOf('items') ?? null
  for (const field of FIELDS) { const path = pathOf(field); if (path) rules.fields[field] = path }
  if (entries.linkBase !== undefined) {
    if (typeof entries.linkBase !== 'string' || !httpUrl(entries.linkBase)) throw new RuleError('parser.badLinkBase', String(entries.linkBase))
    rules.linkBase = entries.linkBase
  }
  if (entries.ignoreCategories !== undefined) {
    if (!Array.isArray(entries.ignoreCategories) || !entries.ignoreCategories.every(entry => typeof entry === 'string')) throw new RuleError('parser.badIgnore')
    rules.ignoreCategories = entries.ignoreCategories as string[]
  }
  if (entries.limit !== undefined) {
    if (typeof entries.limit !== 'number' || !Number.isInteger(entries.limit) || entries.limit < 1 || entries.limit > MAX_LIMIT) throw new RuleError('parser.badLimit', String(entries.limit))
    rules.limit = entries.limit
  }
  return rules
}

/** The rules' problem as `{ key, value }`, or null when the text is valid. */
export function rulesProblem(text: string): { key: string; value: string } | null {
  try { readRules(text); return null } catch (error) { return error instanceof RuleError ? { key: error.message, value: error.value } : { key: 'parser.invalidJson', value: '' } }
}

const AUTO: Record<FeedFormat, { items: string; fields: Record<Field, string>; title: string; link: string }> = {
  rss: {
    items: 'channel.item | item',
    title: 'channel.title | title',
    link: 'channel.link',
    fields: {
      id: 'guid | link',
      title: 'title',
      link: 'link | guid[isPermaLink=true] | feedburner:origLink',
      date: 'pubDate | dc:date | date | published | updated',
      summary: 'description | content:encoded | summary',
      image: 'media:thumbnail@url | media:content[medium=image]@url | media:content[type^=image]@url | media:group.media:content@url | enclosure[type^=image]@url | media:content@url | image.url | image',
      author: 'dc:creator | author | itunes:author',
      category: 'category'
    }
  },
  atom: {
    items: 'entry',
    title: 'title',
    link: 'link[rel=alternate]@href | link@href',
    fields: {
      id: 'id | link@href',
      title: 'title',
      link: 'link[rel=alternate]@href | link@href',
      date: 'published | updated | issued',
      summary: 'summary | content',
      image: 'media:thumbnail@url | media:group.media:thumbnail@url | media:content@url | link[rel=enclosure][type^=image]@href',
      author: 'author.name | author',
      category: 'category@term | category'
    }
  },
  json: {
    items: 'items | articles | entries | news | posts | stories | results | data.children.data | data | docs',
    title: 'title | name',
    link: 'home_page_url | link | url',
    fields: {
      id: 'id | guid | uuid | url | link',
      title: 'title | headline | name | webTitle',
      link: 'url | link | external_url | shareURL | href | permalink | webUrl | web_url',
      date: 'date_published | published | publishedAt | published_at | pubDate | date | created_at | createdAt | created_utc | webPublicationDate | updated | time | timestamp',
      summary: 'summary | description | content_text | teaser | excerpt | abstract | lead | firstSentence | content_html | content | body | selftext',
      image: 'image | banner_image | urlToImage | thumbnail | image.url | imageUrl | thumbnail.url | multimedia.url',
      author: 'author.name | authors.name | author | byline | creator',
      category: 'tags | categories | category | section | sectionName | ressort'
    }
  }
}

// ---------------------------------------------------------------- reading

/** Plain text of feed HTML: tags dropped, entities decoded, whitespace collapsed. */
export function plainText(html: string, max = 600): string {
  const text = decodeEntities(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, ' ').replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}
function firstImage(html: string): string {
  const match = /<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(html)
  return match ? decodeEntities(match[1] ?? match[2] ?? match[3] ?? '') : ''
}
function absolute(value: string, base: string): string {
  if (!value) return ''
  try { const url = new URL(value.trim(), base); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '' } catch { return '' }
}

/** A date as milliseconds: ISO and RFC 822 text, `27.11.2026 10:00`, or a Unix time in seconds or milliseconds. */
export function parseDate(value: string): number | null {
  const text = value.trim()
  if (!text) return null
  if (/^\d{9,13}(\.\d+)?$/.test(text)) { const number = Number(text); return number < 1e11 ? Math.round(number * 1000) : Math.round(number) }
  const european = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text)
  if (european) return new Date(+european[3], +european[2] - 1, +european[1], +(european[4] ?? 0), +(european[5] ?? 0), +(european[6] ?? 0)).getTime()
  // RFC 822 zones Date.parse does not know (CEST, MESZ, …) are read as their offsets.
  const zones: Record<string, string> = { CET: '+0100', CEST: '+0200', MEZ: '+0100', MESZ: '+0200', BST: '+0100', IST: '+0530', AEST: '+1000', AEDT: '+1100', JST: '+0900' }
  const normalized = text.replace(/\b(CEST|CET|MESZ|MEZ|BST|IST|AEST|AEDT|JST)$/, zone => zones[zone])
  const parsed = Date.parse(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function detect(root: XmlElement | null, json: unknown, rules: ParserRules): FeedFormat {
  if (rules.format !== 'auto') return rules.format
  if (json !== undefined) return 'json'
  const name = root?.name.toLowerCase() ?? ''
  return name === 'feed' || name.endsWith(':feed') ? 'atom' : 'rss'
}

/** The document root a JSON or XML body gives; throws `feed.unreadable` when it is neither. */
function documentOf(body: string, contentType: string, rules: ParserRules): { root: XmlElement | null; json: unknown } {
  const text = body.charCodeAt(0) === 0xfeff ? body.slice(1) : body
  const trimmed = text.trimStart()
  const wantsJson = rules.format === 'json' || (rules.format === 'auto' && (/json/i.test(contentType) || trimmed.startsWith('{') || trimmed.startsWith('[')))
  if (wantsJson) {
    try { return { root: null, json: JSON.parse(text) } } catch { throw new RuleError('feed.badJson') }
  }
  const root = elements(parseXml(text))[0] ?? null
  if (!root || /^html$/i.test(root.name)) throw new RuleError('feed.notFeed')
  return { root, json: undefined }
}

/** Reads a fetched feed body with the feed's rules. Throws {@link RuleError} when nothing can be read. */
export function readFeed(body: string, contentType: string, rules: ParserRules, url: string): FeedResult {
  const { root, json } = documentOf(body, contentType, rules)
  const format = detect(root, json, rules)
  const auto = AUTO[format]
  const start: Value = json !== undefined ? json : root
  const itemsPath = rules.items ?? parsePath(auto.items)
  const items = format === 'json' && rules.items === null && Array.isArray(json) ? json : select(start, itemsPath)
  const base = rules.linkBase || url
  const path = (field: Field) => rules.fields[field] ?? parsePath(auto.fields[field])
  const paths = Object.fromEntries(FIELDS.map(field => [field, path(field)])) as Record<Field, Path>
  const ignored = new Set(rules.ignoreCategories.map(entry => entry.toLowerCase()))
  const articles: Article[] = []
  const seen = new Set<string>()
  for (const item of items) {
    if (articles.length >= rules.limit) break
    if (!item || typeof item !== 'object') continue
    const title = plainText(first(item, paths.title), 300)
    const rawSummary = first(item, paths.summary)
    const link = absolute(first(item, paths.link), base)
    if (!title && !link) continue
    const summary = plainText(rawSummary)
    const id = first(item, paths.id) || link || title
    if (seen.has(id)) continue
    seen.add(id)
    const categories = [...new Set(select(item, paths.category).map(value => plainText(scalar(value), 80)).filter(Boolean))]
      .filter(category => !ignored.has(category.toLowerCase()))
    articles.push({
      id, title: title || summary.slice(0, 120) || link, link,
      date: parseDate(first(item, paths.date)),
      summary: summary === title ? '' : summary,
      image: absolute(first(item, paths.image), base) || absolute(firstImage(rawSummary), base),
      author: plainText(first(item, paths.author), 120),
      categories
    })
  }
  if (!articles.length && !items.length) throw new RuleError('feed.noItems')
  return {
    title: plainText(first(start, parsePath(auto.title)), 120),
    link: absolute(first(start, parsePath(auto.link)), url),
    format,
    articles
  }
}

/** Newest first; undated articles keep their feed order after the dated ones. */
export function byDate<T extends { date: number | null }>(left: T, right: T): number {
  return (right.date ?? -Infinity) - (left.date ?? -Infinity)
}
