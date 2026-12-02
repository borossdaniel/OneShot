import { Marked } from 'marked';

const ENTITY = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const ENCODE_TEST = /[&<>"']/;
const ENCODE_REPLACE = /[&<>"']/g;
const NO_ENCODE_TEST = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/;
const NO_ENCODE_REPLACE = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g;

function escapeHtml(text, encode) {
  if (encode) {
    return ENCODE_TEST.test(text) ? text.replace(ENCODE_REPLACE, (c) => ENTITY[c]) : text;
  }
  return NO_ENCODE_TEST.test(text) ? text.replace(NO_ENCODE_REPLACE, (c) => ENTITY[c]) : text;
}

function cleanUrl(href) {
  try {
    return encodeURI(href).replace(/%25/g, '%');
  } catch {
    return null;
  }
}

function extractText(tokens) {
  if (!tokens) return '';
  return tokens.map((token) => {
    if (token.type === 'br') return '';
    if (token.tokens) return extractText(token.tokens);
    return token.text ?? '';
  }).join('');
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replace(/ /g, '-');
}

export function renderMarkdown(markdown) {
  const marked = new Marked();
  const slugCounts = new Map();

  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const baseSlug = slugify(extractText(tokens));
        const count = slugCounts.get(baseSlug) ?? 0;
        slugCounts.set(baseSlug, count + 1);
        const slug = count > 0 ? `${baseSlug}-${count}` : baseSlug;
        return `<h${depth} id="${slug}">${html}</h${depth}>\n`;
      },
      link({ href, title, text, tokens, autolink }) {
        const innerHtml = autolink ? escapeHtml(text, true) : this.parser.parseInline(tokens);
        const cleaned = cleanUrl(href);
        if (cleaned === null) return innerHtml;
        let html = `<a href="${escapeHtml(cleaned, autolink)}"`;
        if (title) html += ` title="${escapeHtml(title, false)}"`;
        if (/^https?:\/\//i.test(href)) {
          html += ' target="_blank" rel="noopener noreferrer"';
        }
        html += `>${innerHtml}</a>`;
        return html;
      },
    },
  });

  return marked.parse(markdown);
}
