/**
 * A feed's raw answer made readable: JSON indented by two spaces, XML one element per line with its text inline, both
 * as lines of tokens so the views can tint keys, tags, strings and numbers. Anything that is neither stays as it came.
 */
import { parseXml, type XmlElement, type XmlNode } from './xml'

export type RawKind = 'json' | 'xml' | 'text'
export type TokenKind = 'tag' | 'attr' | 'key' | 'string' | 'number' | 'literal' | 'punct' | 'text'
export interface Token { kind: TokenKind; text: string }
export type RawLine = Token[]

/** What the body is, by its content type and, when that says little, by its first character. */
export function rawKind(body: string, contentType = ''): RawKind {
  const start = body.trimStart()[0]
  if (/json/i.test(contentType) || start === '{' || start === '[') return 'json'
  if (/xml|rss|atom/i.test(contentType) || start === '<') return 'xml'
  return 'text'
}

const JSON_TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],:])|(\s+)/g

function jsonLines(value: unknown): RawLine[] {
  return JSON.stringify(value, null, 2).split('\n').map(line => {
    const tokens: Token[] = []
    JSON_TOKEN.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = JSON_TOKEN.exec(line))) {
      if (match[1] && match[2]) tokens.push({ kind: 'key', text: match[1] }, { kind: 'punct', text: match[2] })
      else if (match[1]) tokens.push({ kind: 'string', text: match[1] })
      else if (match[3]) tokens.push({ kind: 'number', text: match[3] })
      else if (match[4]) tokens.push({ kind: 'literal', text: match[4] })
      else if (match[5]) tokens.push({ kind: 'punct', text: match[5] })
      else tokens.push({ kind: 'text', text: match[6] })
    }
    return tokens
  })
}

const squash = (text: string) => text.replace(/\s+/g, ' ').trim()

function xmlLines(nodes: XmlNode[]): RawLine[] {
  const lines: RawLine[] = []
  const open = (element: XmlElement, close: string): Token[] => [
    { kind: 'punct', text: '<' }, { kind: 'tag', text: element.name },
    ...Object.entries(element.attributes).flatMap(([name, value]): Token[] => [{ kind: 'text', text: ' ' }, { kind: 'attr', text: name }, { kind: 'punct', text: '=' }, { kind: 'string', text: `"${value}"` }]),
    { kind: 'punct', text: close }
  ]
  const closing = (element: XmlElement): Token[] => [{ kind: 'punct', text: '</' }, { kind: 'tag', text: element.name }, { kind: 'punct', text: '>' }]
  const walk = (node: XmlNode, depth: number) => {
    const indent: Token[] = depth ? [{ kind: 'text', text: '  '.repeat(depth) }] : []
    if (typeof node === 'string') { const text = squash(node); if (text) lines.push([...indent, { kind: 'text', text }]); return }
    const children = node.children.filter(child => typeof child !== 'string' || squash(child))
    if (!children.length) { lines.push([...indent, ...open(node, '/>')]); return }
    if (children.length === 1 && typeof children[0] === 'string') { lines.push([...indent, ...open(node, '>'), { kind: 'text', text: squash(children[0]) }, ...closing(node)]); return }
    lines.push([...indent, ...open(node, '>')])
    for (const child of children) walk(child, depth + 1)
    lines.push([...indent, ...closing(node)])
  }
  for (const node of nodes) walk(node, 0)
  return lines
}

/** The body as tinted lines; JSON that does not parse and plain text come back line by line as they are. */
export function prettyRaw(body: string, kind: RawKind): RawLine[] {
  if (kind === 'json') { try { return jsonLines(JSON.parse(body)) } catch { /* shown as text */ } }
  if (kind === 'xml') { const lines = xmlLines(parseXml(body)); if (lines.length) return lines }
  return body.split(/\r?\n/).map(line => [{ kind: 'text', text: line }])
}

/** The lines as plain text again, for copying. */
export const rawText = (lines: readonly RawLine[]): string => lines.map(line => line.map(token => token.text).join('')).join('\n')
