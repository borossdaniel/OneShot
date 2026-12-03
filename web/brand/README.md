# Qurren mark

| File | What it is | Where it is used |
| --- | --- | --- |
| `qurren-logo-original.svg` | Daniel's logo as delivered (white strokes, transparent). Not used directly | Source |
| `mark.svg` | The same paths with `stroke="currentColor"`, so the mark takes the text colour (white on the dark site, ink on light pages) | Nav of the home page and /teams (24 px), the small pages (20 px); `web/build-site.mjs` inlines it wherever a page says `__MARK__` |
| `icon.svg` | The mark in white on a near-black (#0b0b0a) rounded square | Share image (`og.png`) and the iPhone icon (`apple-touch-icon.png`) |
| `favicon.svg` | As `icon.svg`, with a thicker stroke (24) and a slightly larger mark so the two hexagons stay apart at 16 px | Browser tab icon (SVG, inlined by the build) and `favicon.ico` |

After changing any of them, run `sh web/brand/render.sh` (needs Google Chrome) to redraw `web/static/og.png`,
`apple-touch-icon.png` and `favicon.ico`, then build and deploy as usual. The wordmark next to the mark is the
text "Qurren" in the page font. The site's accent stays orange until the palette is decided.
