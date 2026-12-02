import { Marked, Renderer } from 'marked';

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replace(/ /g, '-');
}

function isExternalUrl(href) {
  return href.startsWith('http://') || href.startsWith('https://');
}

export function renderMarkdown(markdown) {
  const marked = new Marked();
  const slugCounts = new Map();

  marked.use({
    renderer: {
      heading(token) {
        const { tokens, depth } = token;
        const html = this.parser.parseInline(tokens);
        const plainText = this.parser.parseInline(tokens, this.parser.textRenderer);
        const baseSlug = slugify(plainText);
        const seen = slugCounts.get(baseSlug) ?? 0;
        const slug = seen === 0 ? baseSlug : `${baseSlug}-${seen}`;
        slugCounts.set(baseSlug, seen + 1);
        return `<h${depth} id="${slug}">${html}</h${depth}>\n`;
      },
      link(token) {
        const defaultHtml = Renderer.prototype.link.call(this, token);
        if (!isExternalUrl(token.href)) {
          return defaultHtml;
        }
        const closeIdx = defaultHtml.indexOf('>');
        return (
          defaultHtml.slice(0, closeIdx) +
          ' target="_blank" rel="noopener noreferrer"' +
          defaultHtml.slice(closeIdx)
        );
      },
    },
  });

  return marked.parse(markdown);
}
