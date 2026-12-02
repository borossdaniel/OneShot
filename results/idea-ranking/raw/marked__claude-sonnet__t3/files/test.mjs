import { renderMarkdown } from './solution.mjs';
import { marked } from 'marked';

const md = `
# Hello World!
## Hello World!
### A *Bold* Heading: Test?

Check out [my site](https://example.com "My Title") and [relative](./foo) and [anchor](#hello-world) and <https://autolink.com> and [mail](mailto:<email>).

Also plain http link: [plain](http://insecure.example.com/path?q=1&r=2).
`;

const out = renderMarkdown(md);
console.log('--- OUTPUT ---');
console.log(out);

const out2 = renderMarkdown('# Hello World!\n# Hello World!');
console.log('--- SECOND CALL (fresh counting) ---');
console.log(out2);

const sample = 'Some **bold**, _em_, `code`, and ~~strike~~ text with a [link](/x "T").';
const a = marked.parse(`para: ${sample}`);
const b = renderMarkdown(`para: ${sample}`);
console.log('--- DEFAULT ---');
console.log(a);
console.log('--- CUSTOM ---');
console.log(b);
console.log('MATCH:', a === b);
