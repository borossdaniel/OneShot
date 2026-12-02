import { renderMarkdown } from './solution.mjs';

const md = `
# Hello, World!

## Hello, World!

Some **bold** and _italic_ text, and a [link with *emphasis*](https://example.com "A Title").

[Relative link](./foo.html)

[Anchor link](#section)

[Mail link](mailto:<email>)

### Repeat!! Heading
### Repeat Heading
`;

const html = renderMarkdown(md);
console.log(html);
console.log('---second call, counters should reset---');
console.log(renderMarkdown('# Repeat\n# Repeat').match(/id="[^"]*"/g));
