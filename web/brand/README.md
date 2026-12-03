# Qurren mark

| File | What it is | Where it is used |
| --- | --- | --- |
| `qurren-logo-original.svg` | The first SVG trace (thin strokes). Superseded by `mark.svg`; kept for reference | Not used |
| `mark-weave.svg` | Variant with weave gaps (upper ring in front on the left, lower ring in front on the right). Not used yet | For Daniel to compare |
| `trace/` | How `mark.svg` was measured: `fit2.py` fits every edge of the render, `build.py` draws the rings (97% pixel overlap with the render) | Source |
| `mark.svg` | The mark, rebuilt from Daniel's render (`Összekapcsolódó fehér hatszögek kék háttéren.png`): two rounded hexagon rings, 30° edges, joined where they cross as in the render. Filled with `currentColor`, so it takes the text colour (white on the dark site, ink on light pages). `compare.png` shows it next to the render | Source of every other file here |
| `mark-nav.svg` | `mark.svg` cropped to the ink, with a slightly heavier stroke so it matches the wordmark's letters at 22-30 px | The lockup in the nav (30 px desktop, 26 px phone) and on the small pages (22 px); see `lockup-compare.png` |
| `icon.svg` | The mark in white on a near-black (#0b0b0a) rounded square | Share image (`og.png`) and the iPhone icon (`apple-touch-icon.png`) |
| `favicon.svg` | As `icon.svg`, with a slightly larger, slightly bolder mark so it reads at 16 px | Browser tab icon (SVG, inlined by the build) and `favicon.ico` |

After changing any of them, run `sh web/brand/render.sh` (needs Google Chrome) to redraw `web/static/og.png`,
`apple-touch-icon.png` and `favicon.ico`, then build and deploy as usual. The wordmark next to the mark is the
text "Qurren" in the page font. The site's accent stays orange until the palette is decided.
