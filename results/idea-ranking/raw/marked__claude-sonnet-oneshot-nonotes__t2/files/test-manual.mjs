import { renderMarkdown } from './solution.mjs';

const md = `# Hello World!

## Hello World!

### Héllo *Wörld*?

Some [relative link](./foo.html) and [anchor](#section) and [mail](mailto:<email> "Email Me").

An [external **bold** link](https://example.com/page "Example Title") and [http link](http://example.org).

#### Repeated
#### Repeated
#### Repeated
`;

console.log(renderMarkdown(md));
