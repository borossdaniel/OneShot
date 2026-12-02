import { renderMarkdown } from './solution.mjs';

const md = `# Hello, World!

## Hello, World!

### Code & Stuff (v2)!

[External link](https://example.com "Example title")

[Another external](http://example.org)

[Relative link](/docs/page)

[Anchor link](#section)

[Mail me](mailto:<email>)

A heading with **bold** and _italic_ inline text:

## This **is** bold
`;

const html = renderMarkdown(md);
console.log(html);
console.log('---RUN 2 (counters reset)---');
console.log(renderMarkdown('# Hello, World!\n\n## Hello, World!\n'));
