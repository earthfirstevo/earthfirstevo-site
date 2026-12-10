# Deploying the EarthFirst public website

The site is static. No build step, no dependencies, no server-side code.

## What is in this folder

```
index.html                          home page
illustrative-deliverable/index.html sample deliverable (permanent address)
vercel.json                         redirects for the deliverable's former paths
robots.txt                          crawl rules
sitemap.xml                         indexable URLs
assets/site.css                     shared styles for publications pages
assets/publications.css             publication-specific styles
assets/three.module.js              renderer library (deployed 9 Dec, unchanged)
assets/three.core.js                renderer library, imported by the above (unchanged)
assets/live-stage.js                the corrected planet renderer (10 Dec)
assets/live-player.js               the public player (10 Dec)
assets/ne50-land.json               coastline geometry the planet is built from (10 Dec)
live/index.html                     EarthFirst Live player page
publications/index.html             publications index
publications/readings/_template.html   authoring template (never published)
DEPLOY.md                           this file (never published)
```

Upload everything **except** `DEPLOY.md` and `_template.html`.

---

## 1. Deploy the home page and the publications surface

1. **Back up the current `index.html`** from the host before replacing anything.
2. **Upload**, preserving folders:
   - `index.html`
   - `robots.txt`
   - `sitemap.xml`
   - `assets/` (the whole folder)
   - `publications/` (the whole folder, minus `_template.html`)
   - `illustrative-deliverable/` (the whole folder)
   - `vercel.json`
3. **Do not upload** `DEPLOY.md` or `publications/readings/_template.html`.
4. **Purge the host cache** if the host or CDN caches HTML. Otherwise visitors receive the previous page.
5. **Confirm the canonical host.** Pages declare `https://www.earthfirstevo.com/`. If the site is served from the apex domain, change the canonical, Open Graph and Twitter URLs to match, and redirect one to the other.
6. **Check the pages:**
   - `/` renders the hero, three services, the two Who We Work With groups, Publications, and the four intake questions.
   - `/publications/` loads **with its styling**. If it renders unstyled, the `assets/` folder did not upload or sits at the wrong level.
   - The nav link "Publications" resolves.
7. **Submit `sitemap.xml`** in Google Search Console if the domain is verified there. It is free. Nothing else is required for crawling.

---

## 2. Adding a publication

Publications are static pages. There is no database, no publishing workflow, and no connection to the private application.

**Prepare**

1. Copy `publications/readings/_template.html` to a new file in the correct folder:
   - `publications/readings/<slug>.html`
   - `publications/briefs/<slug>.html`
   - `publications/method-notes/<slug>.html`
2. Filenames are lowercase, hyphenated, and contain no dates: `carnegie-lake-moisture-conditions.html`. Once published, the filename does not change. That is what makes the URL permanent.
3. Replace everything in `[SQUARE BRACKETS]`:
   - the title, the description, the standfirst
   - the canonical URL and the `og:url`
   - `datePublished` and the byline `<time>` value, both set to the authorization date
   - the body sections
   - the Sources list, with real links and accessed dates
   - the Limits statement
4. Change the type badge and the breadcrumb for Briefs or Method Notes.
5. **Remove the `noindex` robots tag** and delete the template comment block at the top.

**Review**

6. The Founder reads the rendered page and authorizes publication. Nothing is uploaded before that.

**Publish**

7. Upload the file to its folder.
8. Add it to `publications/index.html`: replace the empty state with a list entry, newest first:

```html
<div class="pub-list">
  <a class="pub-item" href="/publications/readings/<slug>.html">
    <span class="type-badge">Reading</span>
    <h3 class="pub-item-title">Title</h3>
    <p class="pub-item-standfirst">One sentence on what it establishes.</p>
    <p class="pub-item-meta">EarthFirst · 3 December 2026</p>
  </a>
</div>
```

Keep the `.empty-state` block only while the list is empty.

9. Add the URL to `sitemap.xml`:

```xml
<url>
  <loc>https://www.earthfirstevo.com/publications/readings/<slug>.html</loc>
  <lastmod>2026-12-03</lastmod>
  <priority>0.7</priority>
</url>
```

10. Purge the cache for `/publications/` and the new file.

---

## 3. Analytics: the simplest mechanism at no additional cost

Every page already fires aggregate events into memory: `arrival` (with referring host only), `intake_started`, `intake_completed`, `intake_confirmed`, `offer_link`. No cookies, no local storage, no identifiers, no fingerprinting.

Nothing is transmitted until a collection endpoint is configured. Two no-cost ways to get real numbers, in order of simplicity:

**A. The host's own request logs.** Check whether the current host already provides request analytics or downloadable access logs. Many static hosts do, at no cost and with no code. If so, this is the whole answer: page views, referrers, and the paths requested. Because a completed intake returns to the page as `?sent=true`, **intake completions are countable directly from the logs** with no endpoint at all. I cannot see the hosting arrangement from here, so this needs confirming with the host.

**B. Cloudflare Web Analytics.** Free, cookie-free, and aggregate by design: page views, referrers, countries, paths, no individual profiles. Enable it by proxying the domain through Cloudflare's free plan, or by adding the single script tag Cloudflare provides to each page's `<head>`. This is the closest match to the constraints: no cost, no consent banner required, no cross-site identity.

What neither gives you: the custom intake events. Those need a first-party endpoint. To enable, add one line before the measurement script on any page:

```html
<script>window.EF_ANALYTICS_ENDPOINT = "https://your-collection-endpoint.example/collect";</script>
```

The page then POSTs each event as JSON using `navigator.sendBeacon`.

**Not measurable from the website, under any option:** accepted offers, collected receipts and operating expenditure. Those happen after the visitor leaves and must be recorded through institutional review.

---

## 4. What not to change

The pages deliberately contain no prices, no discount language, no countdown, no mention of the private application, and no claim that broadcasting has begun. Those omissions are part of the approved structure. Pricing is stated as accompanying the written response.

The publications index links to nothing that does not exist, and its empty state is honest until the first publication is authorized. Do not publish a placeholder publication to fill it.

---

## 5. EarthFirst Live and the publishing feed (added 2026-12-09)

Two surfaces now read from the private application through read-only public endpoints. Neither
requires a login, and neither can reach a draft, an unreleased programme, an observation, a client
or any institutional record.

| File | Purpose |
|---|---|
| `live/index.html` | EarthFirst Live player. Reads the programme feed and renders the released programme in the browser. |
| `publications/index.html` | Now reads the publications feed instead of a hand-written list. |

**Programme feed:** `https://earth-first-evo-ba608307.base44.app/functions/publicProgramme`
**Publications feed:** `https://earth-first-evo-ba608307.base44.app/functions/publicPublications`

### Files to place, and where they go

Every path below is relative to the repository root.

| File | Action |
|---|---|
| `live/index.html` | New file in a new `live/` folder. |
| `publications/index.html` | Replaces the existing file. It now reads the feed instead of a hand-written list. |
| `index.html` | Replaces the existing file. The only change is the Live link in the navigation. |
| `sitemap.xml` | Replaces the existing file. Adds `/live/` and keeps the existing publication entry. |
| `assets/three.module.js` | New file, into the existing `assets/` folder. Kept in the app at `vendor/three/three.module.js`, outside the application source so the app's linter does not read it. |
| `assets/three.core.js` | New file, into the existing `assets/` folder. Kept in the app at `vendor/three/three.core.js`. The first imports it, so the pair must travel together. |

Nothing else changes. `robots.txt`, `assets/site.css`, `assets/publications.css`, the existing
publication page under `publications/readings/`, the `_template.html`, and `illustrative-deliverable.html`
are untouched and must not be replaced.

### The corrected public renderer (2026-12-10)

The public player now reproduces a programme exactly as it was examined. The planet is the
constant: it is mounted once and turns throughout, each environment's plate passes behind it,
every environment brings its own colourway and motion, and the closing statement carries a
shadow bound to its glyphs rather than a wide halo. The renderer and the coastline geometry
travel with the site, and everything that distinguishes one session from another arrives from
the feed.

| File | Action |
|---|---|
| `live/index.html` | Replaces the existing file. The markup and styling are the page's own; the player is now a single module import, and the stage carries the planet, the plate layers and the environment tint. |
| `assets/live-player.js` | New file. Reads the feed, selects the most recently released programme, and drives the audio clock, the environments and the closing card. |
| `assets/live-stage.js` | New file. The corrected planet renderer, the low-poly world, and the colour and motion resolution, ported from the workstation. |
| `assets/ne50-land.json` | New file. Natural Earth 1:50m land and lakes, public domain, 151 KB. The coastline geometry the surface mask is built from. |

`assets/three.module.js` and `assets/three.core.js` are already in place from the 9 December
deployment. Do not replace them: the two new modules import the same pair.

Upload the four files above, keeping the folder structure, then purge the host cache.

**One programme, and only the latest.** The feed returns the most recently released session
and nothing else, so the page presents a single programme with no selection, no archive and no
additional control. The repertoire of completed sessions stays internal for stewardship and
longitudinal examination.

**Session One and Session Two.** Session One is preserved internally with the composition it
was examined in, and Session Two with the corrected one; the workstation renders each
accordingly. The player presents a programme only in the composition it was examined in: the
earlier full-frame composition used a renderer this player does not carry, so a programme
composed in it is not re-presented here under a different one. Session One's release record
stands and its historical release is untouched; the page is simply between programmes until
the next one is released.

**The sequence, and why the order matters.** Deploy first, then release. Until the new files
are live the old player continues to present Session One exactly as released, so at no point is
Session One rendered by the corrected renderer. Once the new files are live the channel is
between programmes, and releasing Session Two in the workstation makes it the programme
presented. Releasing before deploying would show Session Two under the old renderer for as long
as the cache holds, which is why the order matters.

### What still needs a deployment

- **A new programme:** nothing. Release it in the workstation and it appears at `/live/` within
  a minute, because the feed caches for sixty seconds. The release that was public before it
  stops being served at the same moment. This holds for any session that uses the established
  rendering capabilities: generated plates, the low-poly world, the planet alone, colourways,
  motion and a closing card all arrive through the feed.
- **A new publication's page:** one generated file, `publications/<folder>/<slug>.html`, plus one
  `<url>` entry in `sitemap.xml`. Both are produced by `renderPublication`; neither is written by hand.
  The publications **index** needs no edit, because it reads the feed.
- **Changes to the player or the index:** a normal deployment.

### Vercel

If the site's Vercel project is connected to a Git repository, a push deploys it and no manual upload
is needed. If it is not connected, upload only the changed files, preserving folders, and purge the
cache for `/live/` and `/publications/`.

The renderer is vendored, not fetched from a CDN. The player imports it from `assets/three.module.js`,
which in turn imports `assets/three.core.js`; both files must be deployed together, in `assets/`. They
are the pinned three.js 0.171.0 ES module build (MIT licence, copyright 2010-2024 three.js authors) and
nothing else on the site depends on them. With this in place the Live page fetches nothing from any
third party except Google Fonts.
