# Website credits

The landing page (`web/landing.html`) is plain HTML, CSS and JavaScript. A few of its effects were
re-implemented from these open-source component libraries; no code from them is bundled or installed.

| Effect on the page | Adapted from | Licence |
| --- | --- | --- |
| Light travelling along the hero frame's edge | Magic UI, `BorderBeam` | MIT |
| Grid behind the hero frame, with cells that glow and move on | Magic UI, `AnimatedGridPattern` | MIT |
| Big numbers easing to their value ($0.34, 60 s, 18/18) | Magic UI, `NumberTicker` | MIT |
| Headline revealed word by word with a blur | React Bits, `BlurText` / `SplitText` | MIT + Commons Clause |
| Soft light following the pointer on framed demos | React Bits, `SpotlightCard` | MIT + Commons Clause |
| Install buttons pulled toward the pointer | Motion Primitives, `Magnetic` | MIT |
| "+" rows that open with a height and opacity ease | trink-ui, `Accordion` | MIT |

React Bits is licensed under MIT with the Commons Clause: its components may be used on this site, but
they may not be sold or resold as components.

Line drawings, layout, copy and the agent session in the hero are original to Qurren.

## Icons

The icons on the company pages (trust centre, DPA, status, contact sales, integrations, changelog), in the
nav menu and the footer are from [Lucide](https://lucide.dev) (`lucide-static` 1.87.0, ISC licence). Only the
icons the site uses are copied, as SVG paths, into `web/lucide.json`; write `{{i:name}}` in a page to use one.
