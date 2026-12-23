<p align="center"><a href="https://leothiemard.com"><img src=".github/icon.svg" width="88" height="88" alt=""></a></p>
<h1 align="center">just-leo</h1>
<p align="center">My personal site: <a href="https://leothiemard.com">leothiemard.com</a></p>

<p align="center"><img src="site/og.png" width="640" alt="A person, a bird, a rabbit and a house made of bars, rings and small blue blocks, between four plain patterns"></p>

My name in eight loose parts: six bars, a ring and an accent. The page keeps building things out of them. Take a part and build your own, and push it to the gallery: once merged, it hangs there for everyone.

It is plain HTML, CSS and JavaScript, without a framework, and two small functions behind the gallery. The two packages are only there for the tests.

## Run it

With Node 22 or later:

```sh
npm run build
npm run preview   # http://localhost:4173
```

And the tests, in Chromium and WebKit:

```sh
npm install
npx playwright install chromium webkit
npm test
```

## Licence

[MIT](LICENSE), except for the two fonts in `site/fonts/`, Instrument Sans and JetBrains Mono, which are under the SIL Open Font License.
