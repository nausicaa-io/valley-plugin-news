<p align="center">
  <img src="gallery/icon.svg" width="80" height="80" alt="">
</p>

<h1 align="center">News</h1>

<p align="center">
  Read the headlines of the RSS, Atom and JSON feeds you choose in Valley's sidebar and on a front page, sorted into folders and filtered by tags.
</p>

<p align="center">
  <a href="https://github.com/nausicaa-io"><img src="https://img.shields.io/badge/Valley-plugin-4163e4" alt="Valley plugin"></a>
  <a href="manifest.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fnausicaa-io%2Fvalley-plugin-news%2Fmain%2Fmanifest.json&query=%24.version&label=version&color=4163e4" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/nausicaa-io/valley-plugin-news?color=4163e4" alt="License"></a>
</p>

<p align="center">
  <a href="https://github.com/nausicaa-io"><img src="https://github.com/nausicaa-io.png?size=56" width="28" height="28" alt="" align="center"></a>&nbsp;
  A plugin for <a href="https://github.com/valley-app">Valley</a> by <a href="https://github.com/nausicaa-io">nausicaa</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/front-page.png">
  <img src="gallery/light/front-page.png" alt="News front page with a large lead story, a grid of headlines with pictures, and the latest articles with summaries in the sidebar">
</picture>

## Every feed on one front page

The sidebar lists the articles of all your feeds newest first, each with its source, time, title and the first lines of its summary. **Open News** shows the same articles on a page, as a front page with a lead story, **Latest** and **More headlines**, or as a list; the toggle in the page bar switches between them.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/folders.png">
  <img src="gallery/light/folders.png" alt="Feeds sorted into the folders City, Design and Studio with article counts, and the Design folder open as a list of articles">
</picture>

The **Feeds** button turns the sidebar into your feeds, sorted into folders with their article counts. A click on a folder or a feed shows only its articles, ⌘-click combines several, and you drag feeds and folders into the order you want.

## Follow a topic with tags

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/tags.png">
  <img src="gallery/light/tags.png" alt="Tag chips in the sidebar with Accessibility and Wayfinding chosen, and the front page filtered to articles with those tags">
</picture>

The **Tags** button shows the categories of the articles as chips, the most used first. Choose one or more and the sidebar and the page show only the articles with those tags; × beside the tags in the bar clears them.

## Add any feed

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/sources.png">
  <img src="gallery/light/sources.png" alt="Editing a JSON feed that is not a standard format: the feed address, parsing rules, a test that finds six articles, and the parsing rules reference on the right">
</picture>

**Edit sources** opens each feed in a form with its address, name and folder. RSS, Atom and JSON Feed are read without setup; for any other JSON or XML you write parsing rules that say where the articles and their fields are, and **Test** shows what News finds before you save. The **Parsing rules reference** in the right sidebar lists every key and path.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/settings.png">
  <img src="gallery/light/settings.png" alt="News settings with summaries in the sidebar, the refresh interval and the list of feeds with their article counts">
</picture>

Settings → **News** turns feeds on and off, removes them, sets how often News refreshes and whether the sidebar shows summaries.

## Your data and the network

- **Your feeds.** The feed list, folders and settings are kept in the realm's `.valley/plugins/data/news/config.json`. Articles are not saved: they are read again from the feeds.
- **Network.** News connects only to the feed addresses in your list and the picture addresses their articles name, over `https://` or `http://`, with a `Valley-News` User-Agent and no cookies or credentials. Feeds are kept in memory for ten minutes and pictures up to 16 MB in all; nothing is cached on disk.
- **Starting feeds.** A new realm starts with sixteen public news feeds in five folders, read once you open News. Turn off or remove any of them in Settings → **News**.
- **Opening articles.** A click opens the article's web page in your browser, or in Surfing when Surfing is your browser.

## Settings

Settings → **News**:

| Setting | What it does | Default |
| --- | --- | --- |
| **Show summaries in the sidebar** | Shows each article's first lines under its title in the sidebar. | On |
| **Refresh every** | Minutes between automatic refreshes while News is open (5 to 720). | 15 minutes |
| **Feeds** | Turns each feed on or off, opens it for editing or removes it. | Sixteen news feeds in five folders |

## Troubleshooting

- **This address is a web page, not a feed.** Open the site, find its RSS link and use that address.
- **No articles were found.** The feed is JSON or XML in a format of its own: add an `items` parsing rule that names where its articles are.
- **The feed is larger than 4 MB.** News reads feeds up to 4 MB; look for a smaller feed of the same site, such as one section.
- **The site is receiving too many requests.** Wait a minute and refresh; the site limits how often it may be read.

---

## About this repository

This repository owns News's interface, feed reading, dependencies, tests, translations and compiled releases. It uses Valley manifest API 5 and the injected SDK 8 (vendored `@valley/plugin-sdk` and `@valley/plugin-testkit` 8.7.2, `@valley/plugin-tools` 6.1.0). Feeds and pictures are fetched by the plugin's backend with the `network.allowUserEndpoints` permission.

This is an external plugin and is not bundled with Valley. An installed copy lives in the realm's `.valley/plugins/packages/github/news/` (installed from GitHub) or `.valley/plugins/packages/local/news/` (installed from a local package); its settings stay in `.valley/plugins/data/news/`.

## Installation

News is installed from its GitHub repository. In Valley, open Settings → **Plugins** → **GitHub**, choose **Add plugin**, paste `https://github.com/nausicaa-io/valley-plugin-news` into **Repository URL** and choose **Check repository**. Pick a branch under **Branch** (normally `main`) and choose **Install**. The repository includes the compiled plugin, so installation needs neither Git nor npm. Once News is listed in the Valley Community marketplace, it can also be installed from Settings → **Plugins** → **Community** with **Search community**.

Requires Valley desktop 0.1.0 or later and plugin API v5.

## Use in detail

- Open **News** from the Icon Rail. The sidebar lists every article newest first, set like the page: the source (and first category) in the accent colour with the date at the right (in the accent colour for two hours), then the title and two lines of summary. A click opens the article in the browser (Surfing when it is your browser); ⌘-click opens a new tab; right-click opens it, copies the link or a Markdown link, shows only that feed or refreshes it.
- The **Feeds** button in the sidebar header swaps the articles for the feed list: Home (every feed), each folder (it opens and closes from its chevron) and its feeds with their article counts. A click shows one and returns to its articles; Shift- or ⌘-click adds or removes one and keeps the list open. Drag a feed onto another place or folder, or a folder to reorder the folders (⌥↑/⌥↓ from the keyboard). Right-click a feed to refresh it, open its website, copy its address, move it, turn it off, edit or remove it.
- **Add folder** at the end of the feed list names a new folder; it stays while it is empty. Right-click a folder to add a feed to it, rename it or remove it (its feeds stay, without a folder).
- The Feeds view has its own search (name, address or folder) and an **Edit sources** button beside it that turns the tree into the source list: Home goes, **Add feed** joins **Add folder**, and a click opens the feed on the page instead of showing it. There two 38px bars stay on top (the feed's name with raw data, refresh, remove and its switch; its address and state), then the feed form (address, name, folder, parsing rules). **Test** reads the feed and previews its articles with date, category and picture; **Add** reads it first, so a wrong address or rule is reported at once. The raw data button swaps the form for a third bar (format, size, lines, copy) with the feed's answer under it, indented and tinted (XML one element per line, JSON by two spaces; the first 5,000 lines, the rest on request). While the sources are edited, Properties in the right sidebar gains a **Parsing rules** tab beside Info: every key, the path syntax and an example to copy; the book button beside **Parsing rules (JSON, optional)** opens it.
- Above the articles a bar names what is shown and how many ("Home · 34 articles", with any chosen tags; a click on it opens the feed list), and both it and the search bar stay at the top while they scroll. The **Tags** button beside the search shows the tags of what is shown as chips, the most used first with their counts (the field then searches tags): a click chooses or drops a tag and stays on the tags (an article shows when it has any chosen tag), the bar counts what they show; the **Tags** button returns to the articles and × in the bar clears the tags. The page follows the same tags, and a tag clicked on the page counts for the sidebar too.
- The page (**Open News** in the sidebar header) shows the same selection with teasers, pictures and the articles' categories as tags, as a list or a front page (the toggle in its bar, between search and refresh; the choice is kept, and a new realm starts with the list): the lead story with two more under it and the next headlines beside it, **Latest** as even picture cards, **More headlines** in newspaper columns. The search icon in its bar (or ⌘F) turns the title into a search field; a click on a tag shows only that tag's articles.
- The footer details of a News page (pick them in Properties → Info) show what is shown, the articles, new ones (2 h), the newest, sources, top tags, chosen tags, feeds switched on, unreachable feeds, last update, layout and search. Defaults: articles, new ones and last update.
- Settings → **News** turns feeds on and off, edits and removes them, sets the refresh interval and whether the sidebar shows summaries, and lists every parsing rule.

The starting feeds are grouped by region: Switzerland (NZZ, SRF News, Tages-Anzeiger, ETH News), International (The New York Times, BBC News, The Guardian, The Washington Post, Al Jazeera, NPR), Business (Financial Times, The Economist), Europe (Der Spiegel, tagesschau, Le Monde) and Technology (Hacker News).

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

`npm run check` validates the package and rebuilds `runtime/`. The gallery pictures are captured from the settings in `tests/showcase/shots.json` with invented feeds served on the local machine, never from real publications.

## Privacy

Feeds and pictures are fetched by the plugin's backend from the addresses you add (`network.allowUserEndpoints`), with a `Valley-News/1.0` User-Agent and no cookies or credentials. Nothing else leaves the device.

## License

MIT — see [LICENSE](LICENSE).
