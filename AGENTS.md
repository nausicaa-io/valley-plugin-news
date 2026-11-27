# News plugin

- Feeds are user data in the plugin setting `feeds` (`null` until first changed: the defaults in `src/feeds.ts` `DEFAULT_FEEDS` apply). A feed is `{ id, name, url, group, enabled, parser }`; `parser` is the feed's parsing rules as JSON text, empty for automatic reading. Feed names and groups are user text and are never translated.
- Reading lives in `src/feeds.ts` (pure, shared by backend and views) and `src/xml.ts` (a forgiving XML reader that never throws: real feeds are often malformed and some carry a DOCTYPE, which the host's `network.parseMarkup` refuses). Rules override only the fields they name; RSS 2.0/1.0, Atom and JSON Feed are recognised without rules. Every new rule key is added to `RULE_KEYS`, the README table, the Settings help (`RULE_HELP`, `rules.*` keys) and tests.
- Network requests run only in the backend (`src/backend/index.ts`): `feed` (kept ten minutes per URL and rules, `force` reads again) and `image` (a data URI, because the sandboxed frame shows no remote images; 16 MB cache). The permission is `network.allowUserEndpoints`, since users add any site. Never scrape HTML pages as feeds.
- Errors travel as catalog keys (`feed.*`, `parser.*`), optionally `key:value`; views show them through `problem()`.
- The sidebar is set like ETH News' list (27 Nov): source · category kicker, title, date, full-width rows with a hairline. The Feeds section sits between the search field and the list (Contacts-style filter section, folds from its title, `feedsFolded`). A click on an article opens it with `api.files.openExternalUrl`.
- Dropdowns use SDK fields (`api.ui.ComboField` for the group); `<select>`/`<datalist>` fail `npm run check`.
- Keep the five catalogs (en, de, es, fr, zh-CN) on the same keys and placeholders; a test pins them.
