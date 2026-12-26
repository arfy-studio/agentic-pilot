# SEO

How a website gets found on Google and in AI answers. Read in December 2026: check the linked page before you rely on a detail, this changes fast.

Each rule says how sure we are. **Confirmed**: the search engine or the AI company writes it. **Common practice**: credible people who do this work report it, no official word. When the two disagree, the first wins.

## 1. Confirmed

- **Pages are made for people first.** Clear author where readers expect one, first-hand knowledge, no fake profile. AI may help write; publishing volume without anyone checking it is what gets penalised ([Google](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)).
- **Many pages made mainly to rank are spam**, written by a person or by an AI, including one page per variation of a search ([scaled content abuse](https://developers.google.com/search/docs/essentials/spam-policies)). So is buying links, or exchanging them on a large scale.
- **AI answers in Google use the same basics as search.** What helps is content only you could write. Not needed: `llms.txt`, cutting text into small pieces, special markup ([guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)). Structured data still helps for rich results, when it describes what is on the page.
- **Titles**: distinct for each page, descriptive, short enough not to be cut. No official length, no repeated words ([titles](https://developers.google.com/search/docs/appearance/title-link)).
- **Link text says what the linked page contains.** Two addresses for the same content: a redirect or a canonical ([starter guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)).
- **A change takes from a few hours to several months to show.** Wait a few weeks at least before judging it (same guide).
- **ChatGPT search** needs `OAI-SearchBot` allowed in `robots.txt`. `GPTBot` is about training, and is a separate choice ([OpenAI](https://developers.openai.com/api/docs/bots)). That choice belongs to the owner.

## 2. Common practice

- **Start from what Google already shows you for**: searches with impressions, few clicks, and no page made for them.
- **Aim at people about to choose**: "X for <use>", "X price", "alternative to Y", "Y vs Z". The results tell: product pages, comparisons and guides mean they are choosing; definitions mean they are only curious.
- **A small site wins narrow searches first.** Good signs: small sites or forum threads on the first page, no title that answers the exact search.
- **The search in the first words of the title**, about 55 characters.
- **Three to five links from related pages** as soon as a page is out, each with its own natural wording.
- **One page per search.** Two pages for the same one compete with each other.
- **Leave a page alone for about three months** after it is published or reworked. This is patience, not a rule of Google.
- **Being mentioned by others** (press, directories of the field, partners, videos) helps in search and in AI answers. Earn it with something worth citing.
- **Don't rank yourself first in your own "best of" list.** Several sites that did it [lost visibility on Google](https://lilyraynyc.substack.com/p/is-google-finally-cracking-down-on) in early 2026; the cause is likely, not proven.

## 3. Google's data

| Source | What it gives | Access |
|---|---|---|
| **Search Console**, Google's own server: `https://searchconsole.googleapis.com/mcp` | clicks, impressions, position by search, page, country, device; since December 2026, AI Overviews and AI Mode. Two read-only tools, `sites_list` and `query` | free |
| **Analytics**, [Google's own server](https://developers.google.com/analytics/devguides/MCP) (`analytics-mcp`) | visits and what people do next | free, read-only |
| **Bing Webmaster Tools**, [AI Performance](https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview) | citations in Copilot and in Bing's AI answers | on its website |
| Search Console export (Performance, Export) | the same searches and pages, once | no setup |

None of them gives search volumes or the links of other sites: that takes a paid tool, and none is required here.

**Google's Search Console server answers but Google has not documented it yet** (checked on 2026-12-26): it can change. If it stops working, use an export. Its data also comes through the [documented API](https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms).

Connect it once per computer. The owner needs access to the site in Search Console.

1. In [Google Cloud](https://console.cloud.google.com), create or choose a project, and enable the **Google Search Console API**.
2. In **Google Auth Platform**, fill in the consent screen (External), then **publish the app**: left in testing, the access expires every 7 days.
3. Create a client of type **Desktop app**. Keep its ID and secret in a password manager.
4. Add the server, limited to reading. Claude Code asks for the secret itself and stores it safely:
   ```bash
   claude mcp add-json search-console --scope user --client-secret '{"type":"http","url":"https://searchconsole.googleapis.com/mcp","oauth":{"clientId":"YOUR_CLIENT_ID","scopes":"https://www.googleapis.com/auth/webmasters.readonly"}}'
   ```
   Then `/mcp` in a new session, `search-console`, sign in. Google warns that the app is not verified: it is the one the owner just made.

   Any other agent that accepts a remote MCP server with its own OAuth client takes the same address, ID, secret and scope. In Codex: `client_id` under `[mcp_servers.search-console.oauth]`, `scopes` under `[mcp_servers.search-console]`, then `codex mcp login search-console` ([documentation](https://learn.chatgpt.com/docs/extend/mcp)). Codex writes the secret in `config.toml`: that file stays private.
5. Check: `sites_list` shows the site. Use its exact `siteUrl` afterwards.

Reading the figures: `GENERATIVE_AI` data starts on 2026-05-18, has no position and cannot be split by search; it is already counted in the overall figures, so never add the two. The searches of very few people are hidden, so the total by search is lower than the real one.

## 4. Before a page goes live

- [ ] It answers one search, and no other page of the site already does.
- [ ] The first lines answer the question, visible on a phone without scrolling.
- [ ] Title distinct, search in its first words, one `<h1>`.
- [ ] It has something the first ten results don't.
- [ ] Every figure, quote, test and author is real; no `[CHECK]` left, no internal note.
- [ ] The links from existing pages are in the same change.
- [ ] Indexable: status 200, no `noindex`, right canonical, in the sitemap, language versions linked both ways.
- [ ] Readable without JavaScript, fast and stable on a phone.

## 5. Not kept

- "Google holds a page for 90 days before ranking it": no confirmation found. Kept only as patience (§2).
- "Ranking yourself first costs 29 to 49 % of AI visibility": those figures are two sites' visibility on Google search, not in AI answers.
- `llms.txt` for Google, text cut up for AI, long meta keywords: Google says it does not use them.
- Scores of "AI visibility" on invented questions: they measure questions nobody asked.

## 6. Where this comes from

The official pages linked above, and the practice shared in [a guide by Paul Vengeons](https://x.com/VengeonsP/status/2136550504968683790) (December 2026), who sells an SEO tool: its claims were checked one by one, and the ones that did not hold are in §5. Summaries, not quotes; nobody named here endorses pilot. To propose a source: `/pilot:seo source <link>`.
