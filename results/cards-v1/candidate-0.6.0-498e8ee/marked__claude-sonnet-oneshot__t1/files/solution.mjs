import { Marked, Renderer } from 'marked';

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replace(/ /g, '-');
}

function uniqueSlug(base, counts) {
  if (!counts.has(base)) {
    counts.set(base, 0);
    return base;
  }
  const next = counts.get(base) + 1;
  counts.set(base, next);
  return `${base}-${next}`;
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();
  const instance = new Marked();

  instance.use({
    renderer: {
      heading(token) {
        const { tokens, depth } = token;
        const html = this.parser.parseInline(tokens);
        const plainText = this.parser.parseInline(tokens, this.parser.textRenderer);
        const slug = uniqueSlug(slugify(plainText), slugCounts);
        return `<h${depth} id="${slug}">${html}</h${depth}>\n`;
      },
      link(token) {
        const html = Renderer.prototype.link.call(this, token);
        if (/^https?:\/\//i.test(token.href)) {
          return html.replace('<a ', '<a target="_blank" rel="noopener noreferrer" ');
        }
        return html;
      },
    },
  });

  return instance.parse(markdown);
}
