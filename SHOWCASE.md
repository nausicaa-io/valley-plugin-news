# News

## The news you follow, in Valley

Read the headlines of the RSS, Atom and JSON feeds you choose in Valley's sidebar and on a front page, sorted into folders and filtered by tags.

![News front page with a large lead story, a grid of headlines with pictures, and the latest articles with summaries in the sidebar](gallery/dark/front-page.png)

## Every feed on one front page

The sidebar lists the articles of all your feeds newest first, each with its source, time, title and the first lines of its summary. **Open News** shows the same articles on a page, as a front page with a lead story, **Latest** and **More headlines**, or as a list; the toggle in the page bar switches between them.

![Feeds sorted into the folders City, Design and Studio with article counts, and the Design folder open as a list of articles](gallery/dark/folders.png)

The **Feeds** button turns the sidebar into your feeds, sorted into folders with their article counts. A click on a folder or a feed shows only its articles, ⌘-click combines several, and you drag feeds and folders into the order you want.

## Follow a topic with tags

![Tag chips in the sidebar with Accessibility and Wayfinding chosen, and the front page filtered to articles with those tags](gallery/dark/tags.png)

The **Tags** button shows the categories of the articles as chips, the most used first. Choose one or more and the sidebar and the page show only the articles with those tags; × beside the tags in the bar clears them.

## Add any feed

![Editing a JSON feed that is not a standard format: the feed address, parsing rules, a test that finds six articles, and the parsing rules reference on the right](gallery/dark/sources.png)

**Edit sources** opens each feed in a form with its address, name and folder. RSS, Atom and JSON Feed are read without setup; for any other JSON or XML you write parsing rules that say where the articles and their fields are, and **Test** shows what News finds before you save. The **Parsing rules reference** in the right sidebar lists every key and path.

![News settings with summaries in the sidebar, the refresh interval and the list of feeds with their article counts](gallery/dark/settings.png)

Settings → **News** turns feeds on and off, removes them, sets how often News refreshes and whether the sidebar shows summaries.

## Your data and the network

- **Your feeds.** The feed list, folders and settings are kept in the realm's `.valley/plugins/data/news/config.json`. Articles are not saved: they are read again from the feeds.
- **Network.** News connects only to the feed addresses in your list and the picture addresses their articles name, over `https://` or `http://`, with a `Valley-News` User-Agent and no cookies or credentials. Feeds are kept in memory for ten minutes and pictures up to 16 MB in all; nothing is cached on disk.
- **Starting feeds.** A new realm starts with sixteen public news feeds in five folders, read once you open News. Turn off or remove any of them in Settings → **News**.
- **Opening articles.** A click opens the article's web page in your browser, or in Surfing when Surfing is your browser.

[repository]: https://github.com/nausicaa-io/valley-plugin-news
