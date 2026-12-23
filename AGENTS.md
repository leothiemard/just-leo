# just-leo

The site at leothiemard.com. `README.md` is for visitors of the repository and stays short: what the site is and how to run it. How something works is told in a comment beside it, and what to know before a change is told here.

- `site/` is the source and `dist/` is built from it. Edit `site/` and keep it working when served as it is (`python3 -m http.server --directory site`); there, raise the `?v=` number of a file you changed. Anything done to them for production (inlining, hashes, the security policy, preview tags) belongs in `scripts/build.mjs`.
- The site and its build have no dependencies; the two packages serve the tests. A dependency, a framework or a request to another site is the maintainers' decision: ask first.
- The words and the look of the pages are settled. Change them only when asked.
- `api/` and `server/` run on Vercel with no dependencies either. They import `site/shape.js`: a change to how an id is made there changes the ids of everything visitors kept and pushed.
- What visitors push waits for `/review`, which opens with `REVIEW_KEY` (`preview` on the preview server). On Vercel `api/` also needs `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which come with the Upstash database. The weekly job in `vercel.json` reads the public list because Upstash deletes a free database after about 30 days without a request.
- The site is launched: only the 404 page and `/review` carry `noindex`.
- A push to `main` goes live. Before one, run `npm run build`, `npm test` and `npm run validate`.
- The pages must keep working with scripts off, with storage blocked, with `/api` away, and under their content security policy. Scripts set styles through `element.style`; a `style` attribute or an inline handler in markup is blocked.
- After changing the icon in the page heads (the same in all four pages) or a thing in `parts.js` that the link preview shows, run `node scripts/images.mjs` and commit the pictures it writes, the icon of the README among them.
- The fonts in `site/fonts/` hold only what the pages use: Instrument Sans at its full width, JetBrains Mono at weight 450 in ASCII. Text that needs more means cutting them again with `scripts/fonts.sh`.
