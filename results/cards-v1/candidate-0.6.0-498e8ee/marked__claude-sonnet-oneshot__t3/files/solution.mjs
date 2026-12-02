import { Marked, Renderer } from 'marked';

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');
}

function isExternalUrl(href) {
  return /^https?:\/\//i.test(href);
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();

  const marked = new Marked({
    renderer: {
      heading(token) {
        const { tokens, depth } = token;
        const text = this.parser.parseInline(tokens, this.parser.textRenderer);
        const html = this.parser.parseInline(tokens);

        const base = slugify(text);
        const count = slugCounts.get(base) ?? 0;
        slugCounts.set(base, count + 1);
        const id = count === 0 ? base : `${base}-${count}`;

        return `<h${depth} id="${id}">${html}</h${depth}>\n`;
      },
      link(token) {
        const html = Renderer.prototype.link.call(this, token);
        if (isExternalUrl(token.href) && html.startsWith('<a ')) {
          const closeIdx = html.indexOf('>');
          return (
            html.slice(0, closeIdx) +
            ' target="_blank" rel="noopener noreferrer"' +
            html.slice(closeIdx)
          );
        }
        return html;
      },
    },
  });

  return marked.parse(markdown);
}
