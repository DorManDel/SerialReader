# Book data sources | checked 2026-12-20
Adapters live in `dist/providers.js`. Each has its own timeout, works alone, and can fail without hiding the others. Answers are cached for the session, Open Library is asked at most once a second, and a 429 pauses that source. Records are marked `work` (any edition) or `edition` (one printed book). A work never fills in an ISBN.

## In use
| Source | Access and cost | Terms | Hebrew, 20 sampled titles | Good for | Covers | Production |
|---|---|---|---|---|---|---|
| Open Library | Official API, no key, free. 1 request a second without identification, 3 with it. No bulk use | Open project; asks for real-time, user-driven use and caching | 8 | English works, edition lists | Yes, by cover id or ISBN. Image rights stay with publishers, so the app links and does not copy | Yes |
| Wikidata | Official API, no key, free, answers browsers | CC0 | 13 with an author, about 0.25 s | Hebrew works and authors. No ISBN, few page counts | No | Yes, new in 0.8 |
| Google Books | Official API. Without a key every call tested answered 429. A key is free | Must not charge users for it | Not measurable without a key | Editions, ISBN, page counts | Thumbnails | Bonus only, never required |
| National Library of Israel, catalog server (SRU) | Answers browsers without a key, about 0.2 s | **No terms found for this server** | About 18 | Hebrew editions, ISBN, pages | No | **Off** (P11). On only in previews and localhost |

The library's developer page invites apps to use its Search API with a personal key, and offers a guest account for trials. That is the route to ask about. It does not state limits or a license for the records.
**What each source adds, ten Hebrew QA photos:** the National Library's catalog has all ten titles. Open Library and Wikidata have two of them. So with the National Library off, at most two of these ten can be found, however good the matching is. Recent Hebrew books depend on it.
**Why Google Books failed every time:** calls without a key share one public quota for all such apps, and it is used up ("Queries per day", HTTP 429). A free key in an own project, without billing, would give SerialReader its own quota. Not created: it needs Dor's approval.
**Open Library:** a search for title and author fields answers in 0.25 to 0.5 s. A broad OR of words took 2.6 to 9 s, and two of five failed. It does not tolerate misread letters in field searches.
Each source can be switched off in the Scanner Lab to measure what it adds.

With the National Library off, an older Hebrew test set still reached 13 of 22 first results, the same level as before with it on (12 of 22). Wikidata filled the gap.

## Not used
| Source | Finding | What the app does |
|---|---|---|
| Danacode | For the company's customers. No public lookup found | Recognizes that the number is not an ISBN and says so |
| Tzomet Sfarim | Site terms (section 13) forbid copying and distributing content and images | Link to a search only |
| Steimatzky, E-vrit | No public API mentioned. The terms pages could not be read here | Link to a search only |
| Hebrew Wikipedia | 14 of 20 titles have an article. Text license needs attribution | Wikidata covers the same books with simpler terms |
| Publishers | No shared catalog or API found. Each would need its own agreement | Nothing |
| Reverse image search | No free service fits. It would send the photo out, which needs explicit consent | Not built. Possible optional source later |

A public page is not permission to extract it. Nothing is scraped.

## Learning from corrections
When a reader confirms a book after a scan, the cover words and any store barcode are kept on that device, per account. Scanning the same book again recognizes it, also offline. A store number is only ever compared with the same store number. It is never treated as an ISBN or sent anywhere.

## Adding a source
Add one object to `registry` with `id`, `name`, `enabled()` and any of `byISBN`, `byWords`, `byTitle`. Fill a row here first: access, cost, terms, coverage, covers.
