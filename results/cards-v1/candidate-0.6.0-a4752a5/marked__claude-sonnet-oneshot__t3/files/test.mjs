import { renderMarkdown } from './solution.mjs';
import assert from 'node:assert/strict';

const md = `# Hello, World!

## Hello, World!

### Café *déjà vu* 100%

A [relative link](./foo.html) and a [hash link](#bar) and a [mail](mailto:<email> "Mail me").

An [external link](https://example.com "Ext Title") and [http one](http://example.org).

[**Bold** link](https://example.com/bold).
`;

const html = renderMarkdown(md);
console.log(html);
console.log('---');

assert.match(html, /<h1 id="hello-world">Hello, World!<\/h1>/);
assert.match(html, /<h2 id="hello-world-1">Hello, World!<\/h2>/);
assert.match(html, /<h3 id="café-déjà-vu-100">Café <em>déjà vu<\/em> 100%<\/h3>/);

assert.match(html, /<a href="\.\/foo\.html">relative link<\/a>/);
assert.match(html, /<a href="#bar">hash link<\/a>/);
assert.match(html, /<a href="mailto:a@b\.com" title="Mail me">mail<\/a>/);

assert.match(html, /<a href="https:\/\/example\.com" title="Ext Title" target="_blank" rel="noopener noreferrer">external link<\/a>/);
assert.match(html, /<a href="http:\/\/example\.org" target="_blank" rel="noopener noreferrer">http one<\/a>/);
assert.match(html, /<a href="https:\/\/example\.com\/bold" target="_blank" rel="noopener noreferrer"><strong>Bold<\/strong> link<\/a>/);

// fresh call resets counters
const html2 = renderMarkdown('# Hello, World!');
assert.match(html2, /<h1 id="hello-world">Hello, World!<\/h1>/);

console.log('All assertions passed.');
