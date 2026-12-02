import { renderMarkdown } from './solution.mjs';
import assert from 'node:assert/strict';

const md = `
# Hello, World!

## Hello, World!

### Café: Déjà Vu?

Check out [my site](https://example.com "Example Title") and [insecure](http://example.org).

Also see [relative](/foo/bar), [anchor](#hello-world), and [mail](mailto:<email>).

This has **bold** and _italic_ text.

## Hello, World!
`;

const html = renderMarkdown(md);
console.log(html);

assert.match(html, /<h1 id="hello-world">/);
assert.match(html, /<h2 id="hello-world-1">/);
assert.match(html, /<h2 id="hello-world-2">/);
assert.match(html, /<h3 id="café-déjà-vu">/);

assert.match(html, /<a target="_blank" rel="noopener noreferrer" href="https:\/\/example\.com" title="Example Title">my site<\/a>/);
assert.match(html, /<a target="_blank" rel="noopener noreferrer" href="http:\/\/example\.org">insecure<\/a>/);
assert.match(html, /<a href="\/foo\/bar">relative<\/a>/);
assert.match(html, /<a href="#hello-world">anchor<\/a>/);
assert.match(html, /<a href="mailto:a@b\.com">mail<\/a>/);

assert.match(html, /<strong>bold<\/strong>/);
assert.match(html, /<em>italic<\/em>/);

// fresh call resets counters
const html2 = renderMarkdown('# Hello, World!');
assert.match(html2, /<h1 id="hello-world">/);
assert.doesNotMatch(html2, /-1/);

console.log('ALL TESTS PASSED');
