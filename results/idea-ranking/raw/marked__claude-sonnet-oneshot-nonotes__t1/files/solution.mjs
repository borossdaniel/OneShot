import { marked, Renderer } from 'marked';

function extractText(tokens) {
  return tokens.map((token) => {
    if (token.tokens) return extractText(token.tokens);
    if (typeof token.text === 'string') return token.text;
    return '';
  }).join('');
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');
}

class CustomRenderer extends Renderer {
  constructor() {
    super();
    this.slugCounts = new Map();
  }

  heading({ tokens, depth }) {
    const slug = slugify(extractText(tokens));
    const count = this.slugCounts.get(slug) || 0;
    this.slugCounts.set(slug, count + 1);
    const id = count === 0 ? slug : `${slug}-${count}`;
    return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
  }

  link(opts) {
    const html = super.link(opts);
    if (/^https?:\/\//.test(opts.href) && html.startsWith('<a ')) {
      return html.replace('<a ', '<a target="_blank" rel="noopener noreferrer" ');
    }
    return html;
  }
}

export function renderMarkdown(markdown) {
  return marked.parse(markdown, { renderer: new CustomRenderer() });
}
