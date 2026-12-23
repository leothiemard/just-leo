# just-leo

The source of [just-leo.dev](https://just-leo.dev), a personal site: a name, a role, three links, and eight loose
parts to build things with.

It is plain HTML, CSS and JavaScript, written by hand, with two small functions behind the gallery. There is no
framework, and building it needs Node and nothing else.

## Run it

To work on the site, serve `site/` with any static file server and edit the files:

```sh
python3 -m http.server --directory site 8000
```

To see what gets deployed (Node 22 or later):

```sh
npm run build     # site/ becomes dist/, then the static checks run
npm run preview   # dist/ on http://localhost:4173, with the addresses and headers of production
```

To run the tests:

```sh
npm install                              # Playwright and the HTML checker; only the tests need them
npx playwright install chromium webkit
npm test                                 # builds, serves and tests in both browsers
npm run validate                         # markup of the built pages
BASE_URL=https://just-leo.dev npm test   # the same tests against the live site
```

## How it is built

`scripts/build.mjs` turns `site/` into `dist/`:

- Each page becomes one file with its stylesheet and scripts written into it. One request shows the page, and a
  page can never run against the scripts or styles of another deploy.
- Fonts get a hash of their content in their name and are cached for a year. Pages are checked with the server on
  every visit, which costs a few hundred bytes when nothing changed.
- Each page carries a content security policy that allows its own inline scripts and style by their hashes, its
  fonts, and nothing from anywhere else. The page, the gallery and the review page may ask a server for something,
  and only this site's own.
- Pages are served without `.html`, and links are rewritten to match. The old addresses redirect.
- The canonical address and the tags for link previews are added. The address of the preview picture carries a hash of
  its content, so that apps which kept an old one fetch it again.

The `?v=` numbers in `site/` only matter when `site/` is served as it is; the build leaves them out.

Nothing is minified. Measured in Chromium on a slow 4G profile with the processor slowed four times, a first
visit paints after 0.34 s and can be used after 0.31 s with everything in one file, against 0.56 s and 0.58 s
with the files served one by one. Minifying on top gains 0.03 s. That is not worth a dependency, and the source
stays readable in the browser.

The two fonts are cut down to what the pages use: Instrument Sans without its narrow widths, JetBrains Mono in
the one weight it is set in. Together they weigh 31 kB instead of 98 kB. `scripts/fonts.sh` does the cutting
and is run by hand when a font is replaced.

## What visitors push

What a visitor builds is kept in their own browser and hangs in their own gallery. `push`, under a picture there,
sends a copy to the site: eight places and turns, no words and no name. There it says `pushed`. Once it is let through at `/review` it hangs
in everyone's gallery, and says `merged`.

- `/review` asks for a key once and keeps it in the browser. `merge` lets a piece through, `close` refuses it,
  `revert` takes it down again, and each can be undone until the page is left. A piece that was refused does not
  come back by being pushed again. The public list is cached, so a change can take some minutes to show.
- The server works out the id itself, with the same file as the pages (`site/shape.js`), and takes nothing but
  eight places that fit a phone. A visitor can push 24 pieces a day. They are counted by a code made from their
  address, which runs out after a day; the address is not kept. No more than 500 pieces wait at a time: should
  someone fill that up, delete the key `production:waiting` in the database.
- The gallery hangs with the list this browser got last time, and puts what is new since then at the end. A first
  visit waits for the list, 300 ms at most. Without an answer the gallery is what it was before.
- Every picture has a link, `/#` and its id, and one that was merged opens in any browser: the page looks up an id it
  does not know in the public list. Until the answer is there it goes on as usual, and a visitor who has begun
  something by then is left to it.
- The pieces are in Upstash Redis, reached over its REST API without a client library. `api/` needs three
  variables on Vercel: `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which come with the database, and `REVIEW_KEY`,
  a long random word. Production and previews keep their pieces apart in the same database.
- A free Upstash database is deleted after about 30 days without a request. The weekly job in `vercel.json` reads the
  list, so that does not happen.

`npm run preview` has all of this too, kept in memory until it stops. The key there is `preview`.

## How fast it is

`npm run measure` loads the live site as a slow phone would: Chromium with a phone's screen, the processor
slowed six times, and a connection of 1.44 Mbit/s with 562 ms to a round trip. A first visit there:

| | |
| --- | --- |
| Received | 53 kB in 3 requests |
| First paint, with the figure in it | 0.84 s, of which 0.60 s is the wait for the first byte |
| Fonts in | 1.44 s |
| Layout shift | none |
| Frames later than 20 ms while the page builds | none in 12 s |
| The page's own work in a frame | 0.14 ms |

What this does not show is the cost of blending the parts on a slow graphics chip: the browser in the test
draws on the processor of the machine it runs on.

## How it is deployed

Vercel builds every push to `main` with the command in `vercel.json` and puts the result on `just-leo.dev`.
`just-leo.ch`, `leothiemard.com`, `leothiemard.ch` and the `www.` form of all four redirect there. The build
command also runs `scripts/check.mjs`, so a build with a dead link, a request to another site or a page over its
size budget is not deployed.

The DNS of `leothiemard.ch` stays at Infomaniak: other sites live on its subdomains, so only the records of the
domain itself and of `www` point to Vercel. Moving its nameservers would take those sites down.

GitHub Actions runs two workflows:

- `checks` on every push to `main` and every pull request: the build and its static checks, the markup of the
  built pages, and the browser tests in Chromium and WebKit.
- `production` when Vercel reports a production build, or started by hand: the browser tests again, against
  the live site. Vercel only reports builds while "repository_dispatch events" is on in the project's Git
  settings.

## Layout

```
site/                 the site, as written
  index.html          the page
  gallery.html        what this visitor made, what others pushed, and everything the parts can be
  404.html
  style.css           all pages
  review.html         behind the gallery: letting through what visitors pushed
  shape.js            what an arrangement is, and its id; the server uses it too
  parts.js            the things, what is kept between visits, light and dark
  main.js             the page: building, holding and moving parts
  wall.js             pictures on ruled sheets, for the gallery and the review page
  gallery.js
  review.js
  fonts/              two fonts and their licences
  favicon.ico, apple-touch-icon.png, og.png    drawn by scripts/images.mjs
api/                  the two addresses Vercel runs as functions
server/               what they answer, and where pieces are kept
scripts/
  build.mjs           site/ to dist/
  check.mjs           links, other sites, size budget
  serve.mjs           dist/ served as in production
  images.mjs          draws the icons and the link preview picture
  fonts.sh            cuts the fonts down to what the pages use
  measure.mjs         a first visit on a slow phone
tests/site.spec.js    browser tests
vercel.json           build command, addresses, headers
```

## Licence

The code is under the [MIT licence](LICENSE). That covers everything here except the two fonts in `site/fonts/`:
Instrument Sans and JetBrains Mono, each under the SIL Open Font License 1.1, with its licence text beside it.
