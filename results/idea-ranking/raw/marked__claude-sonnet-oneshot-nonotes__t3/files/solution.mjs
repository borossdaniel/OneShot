import { Marked } from 'marked';

const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const ESCAPE_TEST = /[&<>"']/;
const ESCAPE_REPLACE = /[&<>"']/g;
const ESCAPE_TEST_NO_ENCODE = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/;
const ESCAPE_REPLACE_NO_ENCODE = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g;

// Mirrors marked's internal `escape()` helper so href/title/autolink-text
// escaping stays byte-identical to marked's own output.
function escapeHtml(html, encode) {
  if (encode) {
    if (ESCAPE_TEST.test(html)) return html.replace(ESCAPE_REPLACE, (ch) => ESCAPE_MAP[ch]);
  } else if (ESCAPE_TEST_NO_ENCODE.test(html)) {
    return html.replace(ESCAPE_REPLACE_NO_ENCODE, (ch) => ESCAPE_MAP[ch]);
  }
  return html;
}

// Mirrors marked's internal `cleanUrl()` helper.
function cleanUrl(href) {
  try {
    return encodeURI(href).replace(/%25/g, '%');
  } catch {
    return null;
  }
}

const EXTERNAL_URL = /^https?:\/\//i;

function slugify(text, counts) {
  const slug = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replace(/ /g, '-');
  const count = counts.get(slug) ?? 0;
  counts.set(slug, count + 1);
  return count === 0 ? slug : `${slug}-${count}`;
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();
  const marked = new Marked({
    renderer: {
      heading(token) {
        const html = this.parser.parseInline(token.tokens);
        const plainText = this.parser.parseInline(token.tokens, this.parser.textRenderer);
        const slug = slugify(plainText, slugCounts);
        return `<h${token.depth} id="${slug}">${html}</h${token.depth}>\n`;
      },
      link(token) {
        const { href, title, text, tokens, autolink } = token;
        const content = autolink ? escapeHtml(text, true) : this.parser.parseInline(tokens);
        const cleanedHref = cleanUrl(href);
        if (cleanedHref === null) return content;
        let out = `<a href="${escapeHtml(cleanedHref, autolink)}"`;
        if (title) out += ` title="${escapeHtml(title)}"`;
        if (EXTERNAL_URL.test(href)) out += ' target="_blank" rel="noopener noreferrer"';
        out += `>${content}</a>`;
        return out;
      },
    },
  });

  return marked.parse(markdown);
}
