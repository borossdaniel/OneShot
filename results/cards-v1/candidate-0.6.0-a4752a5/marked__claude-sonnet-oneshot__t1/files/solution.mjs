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
        const innerHtml = this.parser.parseInline(token.tokens);
        const baseSlug = slugify(plainText);

        let slug = baseSlug;
        if (slugCounts.has(baseSlug)) {
          const count = slugCounts.get(baseSlug) + 1;
          slugCounts.set(baseSlug, count);
          slug = `${baseSlug}-${count}`;
        } else {
          slugCounts.set(baseSlug, 0);
        }

        return `<h${token.depth} id="${slug}">${innerHtml}</h${token.depth}>\n`;
      },
      link(token) {
        const defaultHtml = Renderer.prototype.link.call(this, token);
        if (/^https?:\/\//i.test(token.href)) {
          return defaultHtml.replace('<a ', '<a target="_blank" rel="noopener noreferrer" ');
        }
        return defaultHtml;
      },
    },
  });

  return marked.parse(markdown);
}
