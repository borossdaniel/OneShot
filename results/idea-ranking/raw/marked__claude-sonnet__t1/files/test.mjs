import { renderMarkdown } from './solution.mjs';

const md = `
# Hello World!

Some text with a [relative link](./page.html), an [anchor link](#hello-world),
a [mailto link](mailto:<email> "Email me"), and an
[external link](https://example.com "Visit Example") plus
[http one](http://example.com).

## Hello World!

### Hello, World?

Heading with **bold** and [a link](https://example.com) inside: ### not a real heading in text

## Hello World!
`;

console.log(renderMarkdown(md));
console.log('---second call (counters reset)---');
console.log(renderMarkdown('# Hello World!\n\n# Hello World!'));
