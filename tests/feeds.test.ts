import { describe, expect, it } from 'vitest'
import { DEFAULT_FEEDS, feedId, parseDate, parsePath, plainText, readFeed, readRules, rulesProblem, savedFeeds, select } from '../src/feeds'
import { parseXml, textOf, elements } from '../src/xml'

const RSS = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE rss [ <!ENTITY nbsp "&#160;"> ]>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>NZZ – Neue Zürcher Zeitung</title>
    <link>https://www.nzz.ch/</link>
    <item>
      <title>Zürich baut &amp; plant</title>
      <description><![CDATA[<p>Die <b>Stadt</b> wächst.</p><img src="/bild.jpg">]]></description>
      <media:thumbnail width="200" url="https://img.example/a.jpg?w=200&amp;h=200"/>
      <link>https://www.nzz.ch/zuerich/a-ld.1</link>
      <pubDate>Fri, 27 Nov 2026 19:03:59 GMT</pubDate>
      <guid isPermaLink="false">ld.1</guid>
      <category>Zürich</category><category>Stadt</category>
      <dc:creator>Anna Muster</dc:creator>
    </item>
    <item>
      <title>Zweiter Artikel</title>
      <link>https://www.nzz.ch/b-ld.2</link>
      <description>&lt;img src="https://img.example/b.webp" &gt;Neue Recherchen.</description>
      <pubDate>Fri, 27 Nov 2026 21:21:22 +0100</pubDate>
    </item>
  </channel>
</rss>`

const ATOM = `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title type="html">ETH News</title>
<link rel="self" href="https://ethz.ch/feed"/><link rel="alternate" href="https://ethz.ch/en/news.html"/>
<entry><title type="html">Spark Award 2026: Sharper images</title><link href="https://ethz.ch/en/news/spark.html" />
<category term="News" /><category term="Honours and prizes" /><category term="Homehero" />
<author><name>Inken De Wit</name></author><id>https://ethz.ch/en/news/spark.html</id>
<published>2026-11-27T10:00:00Z</published><content type="html">This year, the award &lt;b&gt;goes&lt;/b&gt; to physics.</content></entry></feed>`

const JSON_FEED = JSON.stringify({ version: 'https://jsonfeed.org/version/1.1', title: 'JSON Feed', home_page_url: 'https://www.jsonfeed.org/', items: [
  { id: '1', url: 'https://www.jsonfeed.org/2020/08/07/json-feed-version.html', title: 'JSON Feed version 1.1', content_html: '<p>We’ve updated the spec.</p>', date_published: '2020-08-07T11:44:36-05:00', tags: ['spec'], authors: [{ name: 'Brent' }] }
] })

const TAGESSCHAU = JSON.stringify({ news: [
  { externalId: 'x1', title: 'Das plant der Minister', date: '2026-11-27T17:30:51.481+01:00', topline: 'Entwurf des Ministeriums', firstSentence: 'Die Koalition hat …', shareURL: 'https://www.tagesschau.de/inland/a.html', teaserImage: { imageVariants: { '1x1-144': 'https://images.tagesschau.de/s.jpg', '16x9-512': 'https://images.tagesschau.de/w.jpg' } }, tags: [{ tag: 'Rente' }] },
  { externalId: 'x2', title: 'Ohne Bild', date: '2026-11-27T16:00:00+01:00', detailsweb: 'https://www.tagesschau.de/b.html' }
], type: 'homepage' })

const rules = (text = '') => readRules(text)

describe('xml', () => {
  it('reads elements, attributes, CDATA and entities and skips declarations', () => {
    const [root] = elements(parseXml(RSS))
    expect(root.name).toBe('rss')
    const item = elements(elements(root.children)[0].children).find(node => node.name === 'item')!
    expect(textOf(elements(item.children).find(node => node.name === 'title')!)).toBe('Zürich baut & plant')
    expect(elements(item.children).find(node => node.name === 'media:thumbnail')!.attributes.url).toBe('https://img.example/a.jpg?w=200&h=200')
  })
  it('never throws on broken markup: stray ampersands, unclosed and unmatched tags', () => {
    const nodes = parseXml('<rss><channel><item><title>A & B</title><link>x</item></channel></bogus><item><title>C')
    const [root] = elements(nodes)
    expect(root.name).toBe('rss')
    const titles: string[] = []
    const walk = (node: ReturnType<typeof elements>[number]) => { if (node.name === 'title') titles.push(textOf(node)); elements(node.children).forEach(walk) }
    walk(root)
    expect(titles).toEqual(['A & B', 'C'])
  })
})

describe('readFeed', () => {
  it('reads RSS 2.0 on its own: link, date, plain summary, thumbnail, author and categories', () => {
    const feed = readFeed(RSS, 'text/xml', rules(), 'https://www.nzz.ch/recent.rss')
    expect(feed).toMatchObject({ title: 'NZZ – Neue Zürcher Zeitung', link: 'https://www.nzz.ch/', format: 'rss' })
    expect(feed.articles[0]).toEqual({
      id: 'ld.1', title: 'Zürich baut & plant', link: 'https://www.nzz.ch/zuerich/a-ld.1', date: Date.UTC(2026, 10, 27, 19, 3, 59),
      summary: 'Die Stadt wächst.', image: 'https://img.example/a.jpg?w=200&h=200', author: 'Anna Muster', categories: ['Zürich', 'Stadt']
    })
    // The picture of an escaped HTML description is found when the feed names none.
    expect(feed.articles[1]).toMatchObject({ summary: 'Neue Recherchen.', image: 'https://img.example/b.webp', date: Date.UTC(2026, 10, 27, 20, 21, 22) })
  })

  it('reads Atom with its alternate link, and ignoreCategories drops channel labels', () => {
    const feed = readFeed(ATOM, 'application/xml', rules(DEFAULT_FEEDS.find(entry => entry.id === 'eth-news')!.parser), 'https://ethz.ch/feed')
    expect(feed).toMatchObject({ title: 'ETH News', link: 'https://ethz.ch/en/news.html', format: 'atom' })
    expect(feed.articles[0]).toMatchObject({ title: 'Spark Award 2026: Sharper images', link: 'https://ethz.ch/en/news/spark.html', author: 'Inken De Wit', categories: ['Honours and prizes'], summary: 'This year, the award goes to physics.', date: Date.UTC(2026, 10, 27, 10) })
  })

  it('reads JSON Feed on its own', () => {
    const feed = readFeed(JSON_FEED, 'application/feed+json', rules(), 'https://www.jsonfeed.org/feed.json')
    expect(feed.format).toBe('json')
    expect(feed.articles[0]).toMatchObject({ title: 'JSON Feed version 1.1', summary: 'We’ve updated the spec.', author: 'Brent', categories: ['spec'] })
  })

  it('reads any JSON with parsing rules (the tagesschau default), with alternatives and keys holding dashes', () => {
    const feed = readFeed(TAGESSCHAU, 'application/json', rules(DEFAULT_FEEDS.find(entry => entry.id === 'tagesschau')!.parser), 'https://www.tagesschau.de/api2u/homepage/')
    expect(feed.articles.map(article => [article.id, article.link, article.image, article.categories])).toEqual([
      ['x1', 'https://www.tagesschau.de/inland/a.html', 'https://images.tagesschau.de/w.jpg', ['Entwurf des Ministeriums']],
      ['x2', 'https://www.tagesschau.de/b.html', '', []]
    ])
  })

  it('finds the items of plain JSON without rules, and rules override only the fields they name', () => {
    const body = JSON.stringify({ data: { articles: [] }, articles: [{ headline: 'H', link: '/a', publishedAt: 1764264000, teaser: 'T', section: 'World' }] })
    expect(readFeed(body, 'application/json', rules(), 'https://site.example/api').articles[0]).toMatchObject({ title: 'H', link: 'https://site.example/a', date: 1764264000000, summary: 'T', categories: ['World'] })
    const custom = readFeed(body, 'application/json', rules('{"title": "teaser", "linkBase": "https://other.example/news/"}'), 'https://site.example/api')
    expect(custom.articles[0]).toMatchObject({ title: 'T', summary: '', link: 'https://other.example/a' })
  })

  it('reads custom XML with filters and attributes', () => {
    const body = '<list><story kind="ad"><h>Ad</h></story><story kind="news"><h>Real</h><a href="https://x.example/1"/><pic type="image/png" src="https://x.example/1.png"/></story></list>'
    const feed = readFeed(body, 'text/xml', rules('{"items": "story[kind=news]", "title": "h", "link": "a@href", "image": "pic[type^=image]@src", "limit": 5}'), 'https://x.example/feed')
    expect(feed.articles).toHaveLength(1)
    expect(feed.articles[0]).toMatchObject({ title: 'Real', link: 'https://x.example/1', image: 'https://x.example/1.png' })
  })

  it('names what went wrong', () => {
    expect(() => readFeed('<!doctype html><html><body>Hi</body></html>', 'text/html', rules(), 'https://x.example')).toThrow('feed.notFeed')
    expect(() => readFeed('{"a": 1}', 'application/json', rules(), 'https://x.example')).toThrow('feed.noItems')
    expect(() => readFeed('{broken', 'application/json', rules('{"format": "json"}'), 'https://x.example')).toThrow('feed.badJson')
  })

  it('stops at the limit and drops repeated articles', () => {
    const items = Array.from({ length: 80 }, (_, index) => `<item><title>T${index % 70}</title><link>https://x.example/${index % 70}</link></item>`).join('')
    expect(readFeed(`<rss><channel>${items}</channel></rss>`, 'text/xml', rules(), 'https://x.example').articles).toHaveLength(50)
    expect(readFeed(`<rss><channel>${items}</channel></rss>`, 'text/xml', rules('{"limit": 200}'), 'https://x.example').articles).toHaveLength(70)
  })
})

describe('rules', () => {
  it('checks the JSON while it is typed', () => {
    expect(rulesProblem('')).toBeNull()
    expect(rulesProblem('{"items": "news", "image": ["a@url", "b"]}')).toBeNull()
    expect(rulesProblem('{"items": ')?.key).toBe('parser.invalidJson')
    expect(rulesProblem('[]')).toEqual({ key: 'parser.notObject', value: '' })
    expect(rulesProblem('{"titel": "x"}')).toEqual({ key: 'parser.unknownKey', value: 'titel' })
    expect(rulesProblem('{"format": "csv"}')).toEqual({ key: 'parser.badFormat', value: 'csv' })
    expect(rulesProblem('{"title": "a[b"}')?.key).toBe('parser.badPath')
    expect(rulesProblem('{"title": 4}')).toEqual({ key: 'parser.badPathType', value: 'title' })
    expect(rulesProblem('{"limit": 0}')).toEqual({ key: 'parser.badLimit', value: '0' })
    expect(rulesProblem('{"linkBase": "ftp://x"}')?.key).toBe('parser.badLinkBase')
    expect(rulesProblem('{"ignoreCategories": "News"}')?.key).toBe('parser.badIgnore')
  })

  it('selects with indexes from either end', () => {
    const value = { list: [{ n: 'a' }, { n: 'b' }, { n: 'c' }] }
    expect(select(value, parsePath('list[-1].n'))).toEqual(['c'])
    expect(select(value, parsePath('list.n'))).toEqual(['a', 'b', 'c'])
    expect(select(value, parsePath('missing | list[1]@n'))).toEqual(['b'])
  })

  it('every default feed has valid rules, an https address and a unique id', () => {
    expect(new Set(DEFAULT_FEEDS.map(feed => feed.id)).size).toBe(DEFAULT_FEEDS.length)
    for (const feed of DEFAULT_FEEDS) { expect(rulesProblem(feed.parser)).toBeNull(); expect(feed.url).toMatch(/^https:\/\//) }
    expect(DEFAULT_FEEDS.map(feed => feed.name)).toEqual(expect.arrayContaining(['NZZ', 'The New York Times', 'ETH News']))
  })
})

describe('helpers', () => {
  it('parses dates in every common form', () => {
    expect(parseDate('2026-11-27T10:00:00Z')).toBe(Date.UTC(2026, 10, 27, 10))
    expect(parseDate('Fri, 27 Nov 2026 19:03:59 GMT')).toBe(Date.UTC(2026, 10, 27, 19, 3, 59))
    expect(parseDate('Fri, 27 Nov 2026 19:03:59 CEST')).toBe(Date.UTC(2026, 10, 27, 17, 3, 59))
    expect(parseDate('1764237600')).toBe(1764237600000)
    expect(parseDate('1764237600000')).toBe(1764237600000)
    expect(parseDate('27.11.2026 10:30')).toBe(new Date(2026, 10, 27, 10, 30).getTime())
    expect(parseDate('soon')).toBeNull()
  })
  it('turns feed HTML into short plain text', () => {
    expect(plainText('<p>A&nbsp;<i>b</i></p><script>x()</script><p>c</p>')).toBe('A b c')
    expect(plainText('x'.repeat(700))).toHaveLength(600)
  })
  it('gives feeds unique ids and keeps the defaults until feeds are saved', () => {
    expect(feedId('Neue Zürcher Zeitung', ['neue-zurcher-zeitung'])).toBe('neue-zurcher-zeitung-2')
    expect(savedFeeds(null)).toHaveLength(DEFAULT_FEEDS.length)
    expect(savedFeeds([{ id: 'a', name: '', url: 'https://www.a.example/rss', group: 'G', enabled: false, parser: '' }, { id: 'a', url: 'https://b.example' }, { id: 'c', url: 'javascript:alert(1)' }]))
      .toEqual([{ id: 'a', name: 'a.example', url: 'https://www.a.example/rss', group: 'G', enabled: false, parser: '' }])
  })
})
