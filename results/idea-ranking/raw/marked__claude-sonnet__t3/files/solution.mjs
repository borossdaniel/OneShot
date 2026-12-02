import { Marked } from 'marked';

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const ESCAPE_TEST = /[&<>"']/;
const ESCAPE_REPLACE = /[&<>"']/g;
const ESCAPE_TEST_NO_ENCODE = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/;
const ESCAPE_REPLACE_NO_ENCODE = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g;

function escapeHtml(text, encode) {
  if (encode) {
    if (ESCAPE_TEST.test(text)) return text.replace(ESCAPE_REPLACE, (ch) => HTML_ESCAPES[ch]);
  } else if (ESCAPE_TEST_NO_ENCODE.test(text)) {
    return text.replace(ESCAPE_REPLACE_NO_ENCODE, (ch) => HTML_ESCAPES[ch]);
  }
  return text;
}

function cleanUrl(href) {
  try {
    return encodeURI(href).replace(/%25/g, '%');
  } catch {
    return null;
  }
}

function slugify(text) {
  const withoutDisallowedChars = text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '');
  return withoutDisallowedChars.replace(/\s/g, '-');
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();
  const marked = new Marked();

  marked.use({
    renderer: {
      heading(token) {
        const { tokens, depth } = token;
        const html = this.parser.parseInline(tokens);
        const plainText = this.parser.parseInline(tokens, this.parser.textRenderer);
        const baseSlug = slugify(plainText);

        let slug = baseSlug;
        if (slugCounts.has(baseSlug)) {
          const count = slugCounts.get(baseSlug) + 1;
          slugCounts.set(baseSlug, count);
          slug = `${baseSlug}-${count}`;
        } else {
          slugCounts.set(baseSlug, 0);
        }

        return `<h${depth} id="${slug}">${html}</h${depth}>\n`;
      },
      link(token) {
        const { href, title, text, tokens, autolink } = token;
        const renderedText = autolink ? escapeHtml(text, true) : this.parser.parseInline(tokens);

        const cleanedHref = cleanUrl(href);
        if (cleanedHref === null) return renderedText;

        let html = `<a href="${escapeHtml(cleanedHref, autolink)}"`;
        if (title) html += ` title="${escapeHtml(title, false)}"`;
        if (/^https?:\/\//i.test(href)) html += ' target="_blank" rel="noopener noreferrer"';
        html += `>${renderedText}</a>`;
        return html;
      },
    },
  });

  return marked.parse(markdown);
}
