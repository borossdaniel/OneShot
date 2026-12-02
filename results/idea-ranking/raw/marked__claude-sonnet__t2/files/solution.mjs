import { Marked, Renderer } from 'marked';

function extractText(tokens) {
  let result = '';
  for (const token of tokens) {
    if (token.tokens) {
      result += extractText(token.tokens);
    } else if (typeof token.text === 'string') {
      result += token.text;
    }
  }
  return result;
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{Nd} -]/gu, '')
    .replace(/ /g, '-');
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();
  const marked = new Marked();

  marked.use({
    renderer: {
      heading(token) {
        const baseSlug = slugify(extractText(token.tokens));
        const count = slugCounts.get(baseSlug) ?? 0;
        slugCounts.set(baseSlug, count + 1);
        const id = count === 0 ? baseSlug : `${baseSlug}-${count}`;
        return `<h${token.depth} id="${id}">${this.parser.parseInline(token.tokens)}</h${token.depth}>\n`;
      },
      link(token) {
        const html = Renderer.prototype.link.call(this, token);
        if (/^https?:\/\//i.test(token.href)) {
          const closeIdx = html.indexOf('>');
          return `${html.slice(0, closeIdx)} target="_blank" rel="noopener noreferrer"${html.slice(closeIdx)}`;
        }
        return html;
      },
    },
  });

  return marked.parse(markdown);
}
