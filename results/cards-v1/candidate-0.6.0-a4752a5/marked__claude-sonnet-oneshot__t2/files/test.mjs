import { renderMarkdown } from './solution.mjs';

const md = `
# Hello **World**!

## Hello World

## Hello World

Some [external link](https://example.com "A Title") and [another](http://example.org).

A [relative link](/foo/bar) and a [hash link](#hello-world) and a [mail link](mailto:<email>).

### C++ & C#
`;

console.log(renderMarkdown(md));
console.log('--- second call (counter reset check) ---');
console.log(renderMarkdown('# Hello World\n\n## Hello World'));
