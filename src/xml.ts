/**
 * A small, forgiving XML reader for feeds. Real feeds are often not well-formed (stray `&`, unclosed tags, HTML
 * entities, a DOCTYPE), so this never throws: unknown entities stay as written, a closing tag without its opening
 * tag is ignored and one that closes several open tags closes them all. Comments, processing instructions and
 * declarations are skipped; CDATA becomes text.
 */
export interface XmlElement {
  name: string
  attributes: Record<string, string>
  children: XmlNode[]
}
export type XmlNode = XmlElement | string

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', sbquo: '‚', bdquo: '„', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™',
  euro: '€', pound: '£', yen: '¥', cent: '¢', deg: '°', times: '×', divide: '÷', shy: '­', thinsp: ' ', ensp: ' ', emsp: ' ',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', aacute: 'á',
  acirc: 'â', ccedil: 'ç', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Eacute: 'É', ocirc: 'ô', icirc: 'î', ucirc: 'û', euml: 'ë', iuml: 'ï'
}

/** Decodes numeric and the common named character references; anything else stays as written. */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z][a-zA-Z0-9]{1,31});/g, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : whole
    }
    return NAMED[body] ?? whole
  })
}

const NAME = /[^\s/>=]+/y
const SPACE = /\s*/y
const ATTRIBUTE = /([^\s/>=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/y

/** The document's top-level nodes (normally one root element). */
export function parseXml(source: string): XmlNode[] {
  const root: XmlElement = { name: '#document', attributes: {}, children: [] }
  const stack: XmlElement[] = [root]
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source
  let at = 0
  const append = (value: string) => {
    if (!value) return
    const children = stack[stack.length - 1].children
    const last = children[children.length - 1]
    if (typeof last === 'string') children[children.length - 1] = last + value
    else children.push(value)
  }
  while (at < text.length) {
    const open = text.indexOf('<', at)
    if (open < 0) { append(decodeEntities(text.slice(at))); break }
    if (open > at) append(decodeEntities(text.slice(at, open)))
    if (text.startsWith('<!--', open)) { const end = text.indexOf('-->', open + 4); at = end < 0 ? text.length : end + 3; continue }
    if (text.startsWith('<![CDATA[', open)) {
      const end = text.indexOf(']]>', open + 9)
      append(text.slice(open + 9, end < 0 ? text.length : end))
      at = end < 0 ? text.length : end + 3
      continue
    }
    if (text[open + 1] === '?' || text[open + 1] === '!') {
      // A declaration may hold an internal subset in brackets; skip past it.
      let end = text.indexOf('>', open)
      const bracket = text.indexOf('[', open)
      if (text[open + 1] === '!' && bracket >= 0 && bracket < end) { const close = text.indexOf(']', bracket); end = close < 0 ? -1 : text.indexOf('>', close) }
      at = end < 0 ? text.length : end + 1
      continue
    }
    if (text[open + 1] === '/') {
      const end = text.indexOf('>', open)
      const name = text.slice(open + 2, end < 0 ? text.length : end).trim()
      at = end < 0 ? text.length : end + 1
      for (let index = stack.length - 1; index > 0; index--) if (stack[index].name === name) { stack.length = index; break }
      continue
    }
    NAME.lastIndex = open + 1
    const nameMatch = NAME.exec(text)
    if (!nameMatch) { append('<'); at = open + 1; continue }
    const element: XmlElement = { name: nameMatch[0], attributes: {}, children: [] }
    let cursor = NAME.lastIndex, selfClosing = false
    for (;;) {
      SPACE.lastIndex = cursor
      SPACE.exec(text)
      cursor = SPACE.lastIndex
      if (cursor >= text.length) break
      if (text[cursor] === '>') { cursor++; break }
      if (text.startsWith('/>', cursor)) { cursor += 2; selfClosing = true; break }
      ATTRIBUTE.lastIndex = cursor
      const attribute = ATTRIBUTE.exec(text)
      if (!attribute) { cursor++; continue }
      element.attributes[attribute[1]] = decodeEntities(attribute[2] ?? attribute[3] ?? attribute[4] ?? '')
      cursor = ATTRIBUTE.lastIndex
    }
    at = cursor
    stack[stack.length - 1].children.push(element)
    if (!selfClosing) stack.push(element)
  }
  return root.children
}

/** The element's text with every descendant's text, in order. */
export function textOf(node: XmlNode): string {
  if (typeof node === 'string') return node
  let result = ''
  for (const child of node.children) result += textOf(child)
  return result
}

export const elements = (nodes: XmlNode[]): XmlElement[] => nodes.filter((node): node is XmlElement => typeof node !== 'string')
