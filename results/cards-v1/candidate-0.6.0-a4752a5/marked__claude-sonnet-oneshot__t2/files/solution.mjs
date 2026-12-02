import { Marked, Renderer } from 'marked';

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replace(/ /g, '-');
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();

  const marked = new Marked({
    renderer: {
      heading(token) {
        const plainText = this.parser.parseInline(token.tokens, this.parser.textRenderer);
        const base = slugify(plainText);
        let slug = base;
        if (slugCounts.has(base)) {
          const count = slugCounts.get(base) + 1;
          slugCounts.set(base, count);
          slug = `${base}-${count}`;
        } else {
          slugCounts.set(base, 0);
        }
        const body = this.parser.parseInline(token.tokens);
        return `<h${token.depth} id="${slug}">${body}</h${token.depth}>\n`;
      },
      link(token) {
        const html = Renderer.prototype.link.call(this, token);
        const isExternal = /^https?:\/\//.test(token.href);
        if (!isExternal || !html.startsWith('<a ')) return html;
        const closeIdx = html.indexOf('>');
        return `${html.slice(0, closeIdx)} target="_blank" rel="noopener noreferrer"${html.slice(closeIdx)}`;
      },
    },
  });

  return marked.parse(markdown);
}
