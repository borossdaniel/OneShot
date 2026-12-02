import { Marked, Renderer } from 'marked';

const defaultRenderer = new Renderer();

function extractText(tokens) {
  return tokens.map((token) => {
    if (Array.isArray(token.tokens) && token.tokens.length) {
      return extractText(token.tokens);
    }
    if (typeof token.text === 'string') {
      return token.text;
    }
    return '';
  }).join('');
}

function slugify(text) {
  const cleaned = text.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '');
  return cleaned.replace(/ /g, '-');
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();

  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const slug = slugify(extractText(tokens));
        const count = slugCounts.get(slug) ?? 0;
        slugCounts.set(slug, count + 1);
        const id = count === 0 ? slug : `${slug}-${count}`;

        const body = this.parser.parseInline(tokens);
        return `<h${depth} id="${id}">${body}</h${depth}>\n`;
      },

      link(token) {
        const html = defaultRenderer.link.call(this, token);
        const isExternal = /^https?:\/\//i.test(token.href);
        if (isExternal && html.startsWith('<a ')) {
          return `<a target="_blank" rel="noopener noreferrer" ${html.slice(3)}`;
        }
        return html;
      },
    },
  });

  return marked.parse(markdown);
}
