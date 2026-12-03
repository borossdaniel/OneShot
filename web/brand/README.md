# Qurren mark

`mark.svg` is the only copy of the logo mark. Everything else is made from it:

| Where | How |
| --- | --- |
| Nav of the home page and /teams, the small pages (privacy, terms, imprint, data, 404) | `web/build-site.mjs` inlines `mark.svg` wherever the pages say `__MARK__` |
| Browser tab icon | `web/build-site.mjs` turns `mark.svg` into the SVG favicon |
| Share image (`web/static/og.png`) and the iPhone icon (`web/static/apple-touch-icon.png`) | `web/brand/render.sh` renders `web/assets-src/og.html` and `icon.html` (both load `mark.svg`) with headless Chrome |

## Swapping in the new logo

1. Replace `web/brand/mark.svg` with the new mark (square viewBox works best; it is shown at 18 to 40 px).
2. Run `sh web/brand/render.sh` to redraw `og.png` and `apple-touch-icon.png`.
3. Optional: replace `web/static/favicon.ico` (the fallback for old browsers) with a 32×32 export.
4. Build and deploy as usual. The wordmark next to the mark is the text "Qurren" in the page font.
