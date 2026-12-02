import { marked } from 'marked';
import { renderMarkdown } from './solution.mjs';

const samples = [
  '# Title\n\nSome **bold** and _em_ and `code` and ~~strike~~.',
  '[a link](/relative "a title")',
  '[mail](mailto:<email>)',
  '[anchor](#foo)',
  '> blockquote with [link](https://a.com)\n\n- item one\n- item two [rel](./x)\n',
  '```js\nconst x = 1;\n```\n',
  '| a | b |\n|---|---|\n| 1 | [link](https://x.com) |\n',
  'Auto link: <https://example.com>',
  'www.example.com auto gfm link',
];

for (const md of samples) {
  const defaultHtml = marked.parse(md);
  const customHtml = renderMarkdown(md);
  console.log('---SAMPLE---');
  console.log(JSON.stringify(md));
  console.log('DEFAULT:', JSON.stringify(defaultHtml));
  console.log('CUSTOM :', JSON.stringify(customHtml));
}
