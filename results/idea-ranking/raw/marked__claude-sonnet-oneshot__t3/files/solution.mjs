import { Marked, Renderer } from 'marked';

function extractPlainText(tokens) {
  if (!tokens) return '';
  return tokens.map((token) => {
    if (token.tokens) return extractPlainText(token.tokens);
    if (typeof token.text === 'string') return token.text;
    return '';
  }).join('');
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replace(/ /g, '-');
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();
  const renderer = new Renderer();

  renderer.heading = function (token) {
    const html = Renderer.prototype.heading.call(this, token);
    const baseSlug = slugify(extractPlainText(token.tokens));
    const count = slugCounts.get(baseSlug) ?? 0;
    slugCounts.set(baseSlug, count + 1);
    const slug = count === 0 ? baseSlug : `${baseSlug}-${count}`;
    return html.replace(/^<h(\d)>/, `<h$1 id="${slug}">`);
  };

  renderer.link = function (token) {
    const html = Renderer.prototype.link.call(this, token);
    if (/^https?:\/\//i.test(token.href) && html.startsWith('<a ')) {
      return html.replace('>', ' target="_blank" rel="noopener noreferrer">');
    }
    return html;
  };

  const instance = new Marked();
  instance.setOptions({ renderer });
  return instance.parse(markdown);
}
