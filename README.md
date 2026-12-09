# News

Headlines from RSS, Atom and JSON feeds in Valley's left sidebar and on a page, with feeds and parsing rules you add yourself.

## Use

- Open **News** from the Icon Rail. The sidebar lists every article newest first, set like the page: the source (and first category) in the accent colour with the date at the right (in the accent colour for two hours), then the title and two lines of summary. A click opens the article in the browser (Surfing when it is your browser); ⌘-click opens a new tab; right-click copies the link or a Markdown link, shows only that feed or refreshes it.
- The **RSS** button in the sidebar header swaps the articles for the feed list: Home (every feed), each group (a folder that opens and closes from its chevron) and its feeds with their article counts. A click shows one and returns to its articles; Shift- or ⌘-click adds or removes one and keeps the list open. Drag a feed onto another place or group, or a group to reorder the groups (⌥↑/⌥↓ from the keyboard). Right-click a feed to refresh, open its website, move it, switch it off, edit or remove it.
- **Add folder** at the end of the feed list names a new folder; it stays while it is empty. Right-click a folder to add a feed to it, rename it or remove it (its feeds stay, without a folder).
- The Feeds view has its own search (name, address or folder) and a settings button beside it that turns the tree into the source list: Home goes, **Add feed** joins Add folder, and a click opens the feed on the page instead of showing it. There two 38px bars stay on top (the feed's name with raw data, refresh, remove and its switch; its address and state), then the feed form (address, name, folder, parsing rules). **Test** reads the feed and previews its articles with date, category and picture; **Add** reads it first, so a wrong address or rule is reported at once. The raw data button swaps the form for a third bar (format, size, lines, copy) with the feed's answer under it, indented and tinted (XML one element per line, JSON by two spaces; the first 5,000 lines, the rest on request). While the sources are edited, Properties in the right sidebar gains a **Parsing rules** tab beside Info: every key, the path syntax and an example to copy; the book button beside Parsing rules opens it.
- Above the articles a bar names what is shown and how many ("Financial Times · 199 articles", with any chosen tags; a click on it opens the feed list), and both it and the search bar stay at the top while they scroll. The **tag** button beside the search shows the tags of what is shown as chips, the most used first with their counts (the field then searches tags): a click chooses or drops a tag and stays on the tags (an article shows when it has any chosen tag), the bar counts what they show; the tag button returns to the articles and × in the bar clears the tags. The page follows the same tags, and a tag clicked on the page counts for the sidebar too.
- The page (open button in the sidebar header) shows the same selection with teasers, pictures and the articles' categories as tags, as a list or a front page (the toggle in its bar, between search and refresh; the choice is kept): the lead story with two more under it and the next headlines beside it, "Latest" as even picture cards, "More headlines" in newspaper columns. The search icon in its bar (or ⌘F) turns the title into a search field; a click on a tag shows only that tag's articles.
- The footer details of a News page show the articles, new ones, newest, sources, top tags, feeds switched on, unreachable feeds, last update, layout and search; pick which in the footer.
- **Settings → News** edits, switches off and removes feeds, sets the refresh interval and whether the sidebar shows summaries, and lists every parsing rule.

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
