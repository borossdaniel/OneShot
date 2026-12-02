import { renderMarkdown } from './solution.mjs';
import { Marked } from 'marked';
import assert from 'node:assert/strict';

const md = `# Hello, World!

## Hello, World!

### Café déjà vu?

Some **bold** and *italic* text with \`code\`.

[External](http://example.com "A title")
[External HTTPS](https://example.com)
[Relative](./page.html)
[Anchor](#section)
[Mail](mailto:<email>)
[With **bold** text](https://example.com/x)

![alt text](http://example.com/img.png "img title")
`;

const html = renderMarkdown(md);
console.log(html);
console.log('---');

// heading ids + dedup
assert.match(html, /<h1 id="hello-world">/);
assert.match(html, /<h2 id="hello-world-1">/);
assert.match(html, /<h3 id="café-déjà-vu">/);

// external links get target/rel
assert.match(html, /<a href="http:\/\/example\.com" title="A title" target="_blank" rel="noopener noreferrer">External<\/a>/);
assert.match(html, /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">External HTTPS<\/a>/);

// non-external links do NOT get target/rel
assert.match(html, /<a href="\.\/page\.html">Relative<\/a>/);
assert.match(html, /<a href="#section">Anchor<\/a>/);
assert.match(html, /<a href="mailto:test@example\.com">Mail<\/a>/);

// inline formatting inside link text preserved
assert.match(html, /<a href="https:\/\/example\.com\/x" target="_blank" rel="noopener noreferrer">With <strong>bold<\/strong> text<\/a>/);

// image untouched (no target/rel, renders normally)
assert.match(html, /<img src="http:\/\/example\.com\/img\.png" alt="alt text" title="img title">/);

// compare non-customized parts against vanilla marked output
const vanilla = new Marked();
const vanillaHtml = vanilla.parse('Some **bold** and *italic* text with `code`.\n');
assert.ok(html.includes('Some <strong>bold</strong> and <em>italic</em> text with <code>code</code>.'));

// reset-per-call: calling renderMarkdown again should restart slug counts
const html2 = renderMarkdown('# Hello, World!\n');
assert.match(html2, /<h1 id="hello-world">/);
assert.doesNotMatch(html2, /hello-world-1/);

console.log('All assertions passed.');
