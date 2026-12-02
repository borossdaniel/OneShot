import { renderMarkdown } from './solution.mjs';

const md = `
# Hello, World!

## Hello, World!

Some **bold** and _italic_ text, and a \`code span\`.

[External link](https://example.com/page "A title")

[Another external](http://example.com)

[Relative link](/some/path)

[Anchor link](#section)

[Mail link](mailto:<email>)

### Héllo Wörld 123!!

## Heading with *emphasis* and [a link](https://foo.com)
`;

console.log(renderMarkdown(md));
console.log('--- second call (counter reset check) ---');
console.log(renderMarkdown('# Hello, World!\n\n## Hello, World!'));
