import { renderMarkdown } from './solution.mjs';
import { Marked } from 'marked';

const md = `# A Heading

> blockquote **bold**

- list item 1
- list item 2 with [link](/x)

1. one
2. two

\`\`\`js
const x = 1;
\`\`\`

| a | b |
|---|---|
| 1 | 2 |

---

Some ~~strikethrough~~ and
a line break above.

Autolink: <https://example.org/path?a=1&b=2>
`;

const custom = renderMarkdown(md);
const vanilla = new Marked().parse(md);

// Strip our two customizations from `custom` to compare the rest
let stripped = custom
  .replace(/(<h\d) id="[^"]*"/g, '$1')
  .replace(/ target="_blank" rel="noopener noreferrer"/g, '');

console.log('EQUAL (after stripping customizations):', stripped === vanilla);
if (stripped !== vanilla) {
  console.log('--- custom (stripped) ---');
  console.log(stripped);
  console.log('--- vanilla ---');
  console.log(vanilla);
}
