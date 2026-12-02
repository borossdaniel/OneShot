import { Marked, Renderer } from 'marked';

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();

  const marked = new Marked({
    renderer: {
      heading(token) {
        const html = Renderer.prototype.heading.call(this, token);
        const text = this.parser.parseInline(token.tokens, this.parser.textRenderer);
        const baseSlug = slugify(text);

        let slug = baseSlug;
        if (slugCounts.has(baseSlug)) {
          const count = slugCounts.get(baseSlug) + 1;
          slugCounts.set(baseSlug, count);
          slug = `${baseSlug}-${count}`;
        } else {
          slugCounts.set(baseSlug, 0);
        }

        return html.replace(/^<h([1-6])>/, `<h$1 id="${slug}">`);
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

  return marked.parse(markdown);
}
