# just-leo

The site at just-leo.dev. `README.md` covers how to run, build, test and deploy it, and the layout.

- `site/` is written by hand. Edit those files directly and keep them working when served as they are, without the build. Anything done to them for production (inlining, hashes, the security policy, preview tags) belongs in `scripts/build.mjs`.
- The site and its build have no dependencies; the two packages serve the tests. A dependency, a framework or a request to another site is the maintainers' decision: ask first.
- The words and the look of the pages are settled. Change them only when asked.
- `api/` and `server/` run on Vercel with no dependencies either. They import `site/shape.js`: a change to how an id is made there changes the ids of everything visitors kept and pushed.
- The site is launched: only the 404 page and `/review` carry `noindex`.
- A push to `main` goes live. Before one, run `npm run build`, `npm test` and `npm run validate`.
- The pages must keep working with scripts off, with storage blocked, with `/api` away, and under their content security policy. Scripts set styles through `element.style`; a `style` attribute or an inline handler in markup is blocked.
- After changing the icon in the page heads (the same in all four pages) or a thing in `parts.js` that the link preview shows, run `node scripts/images.mjs` and commit the pictures it writes.
- The fonts in `site/fonts/` hold only what the pages use: Instrument Sans at its full width, JetBrains Mono at weight 450 in ASCII. Text that needs more means cutting them again with `scripts/fonts.sh`.
