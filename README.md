# News

Headlines from RSS, Atom and JSON feeds in Valley's left sidebar and on a page, with feeds and parsing rules you add yourself.

## Use

- Open **News** from the Icon Rail. The sidebar lists every article newest first, drawn like Poly's ETH News list: the title with its date at the right (in the accent colour for two hours), two lines of summary, then the source and its categories as chips. A click opens the article in the browser (Surfing when it is your browser); ⌘-click opens a new tab; right-click copies the link or a Markdown link, shows only that feed or refreshes it.
- **Feeds** (under the search field) lists All news, each group and its feeds with their article counts. A click shows one; Shift- or ⌘-click adds or removes one. Right-click a feed to refresh, open its website, move it, switch it off, edit or remove it.
- **+** beside the search opens the feed form: address, name, group and optional parsing rules. **Test** reads the feed once and shows what it found; **Add** reads it first, so a wrong address or rule is reported at once.
- The page (open button in the sidebar header) shows the same selection with teasers and pictures.
- **Settings → News** edits, switches off and removes feeds, restores the defaults, sets the refresh interval and whether the sidebar shows summaries, and lists every parsing rule.

The defaults are grouped by region: Switzerland (NZZ, SRF News, Tages-Anzeiger, ETH News), International (The New York Times, BBC News, The Guardian, The Washington Post, Al Jazeera, NPR), Business (Financial Times, The Economist), Europe (Der Spiegel, tagesschau, Le Monde) and Technology (Hacker News).

## Parsing rules

RSS 2.0, RSS 1.0 (RDF), Atom and JSON Feed need no rules. For any other JSON or XML, a feed's rules are a JSON object; every key is optional and replaces only the automatic reading of its own field.

| Key | Meaning |
| --- | --- |
| `format` | `auto` (default), `rss`, `atom` or `json` |
| `items` | Path from the document to the list of articles |
| `id`, `title`, `link`, `date`, `summary`, `image`, `author`, `category` | Path from an item to the field |
| `linkBase` | Address relative links are resolved against (default: the feed) |
| `ignoreCategories` | Categories never shown, e.g. `["News"]` |
| `limit` | At most this many articles, 1–200 (default 50) |

A path walks child elements or properties with `.` (`teaserImage.url`), picks with `[0]` / `[-1]`, keeps matches with `[rel=alternate]` or `[type^=image]`, reads an XML attribute (or JSON property) with `@href`, and tries alternatives with `|`. JSON arrays are walked on their own, so `tags.name` lists every tag. Dates may be ISO 8601, RFC 822, `27.11.2026 10:00` or a Unix time. Summaries are turned into plain text; without an image path the first `<img>` of the summary is used.

```json
{
  "format": "json",
  "items": "news",
  "id": "externalId",
  "title": "title",
  "link": "shareURL | detailsweb",
  "date": "date",
  "summary": "firstSentence",
  "image": "teaserImage.imageVariants.16x9-512",
  "category": "topline"
}
```

## Build

Node 24.19.0 and npm 11.17.0.

```bash
npm ci
npm test
npm run typecheck
npm run check
```

`npm run check` validates the package and rebuilds `runtime/`.

## Privacy

Feeds and pictures are fetched by the plugin's backend from the addresses you add (`network.allowUserEndpoints`), with a `Valley-News` User-Agent and no cookies or credentials. Nothing else leaves the device.
