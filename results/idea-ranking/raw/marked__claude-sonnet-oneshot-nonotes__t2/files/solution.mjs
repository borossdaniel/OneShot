import { Marked } from 'marked';

const escapeTest = /[&<>"']/;
const escapeReplace = /[&<>"']/g;
const escapeTestNoEncode = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/;
const escapeReplaceNoEncode = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g;
const escapeReplacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const getEscapeReplacement = (ch) => escapeReplacements[ch];

function escape(html, encode) {
  if (encode) {
    if (escapeTest.test(html)) {
      return html.replace(escapeReplace, getEscapeReplacement);
    }
  } else if (escapeTestNoEncode.test(html)) {
    return html.replace(escapeReplaceNoEncode, getEscapeReplacement);
  }
  return html;
}

function cleanUrl(href) {
  try {
    href = encodeURI(href).replace(/%25/g, '%');
  } catch {
    return null;
  }
  return href;
}

function isExternalHttpLink(href) {
  return /^https?:\/\//i.test(href);
}

function extractPlainText(tokens) {
  return tokens.map((token) => {
    if (Array.isArray(token.tokens) && token.tokens.length > 0) {
      return extractPlainText(token.tokens);
    }
    return typeof token.text === 'string' ? token.text : '';
  }).join('');
}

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
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const base = slugify(extractPlainText(tokens));
        let slug = base;
        if (slugCounts.has(base)) {
          const n = slugCounts.get(base) + 1;
          slugCounts.set(base, n);
          slug = `${base}-${n}`;
        } else {
          slugCounts.set(base, 0);
        }
        return `<h${depth} id="${slug}">${html}</h${depth}>\n`;
      },
      link({ href, title, text, tokens, autolink }) {
        const external = isExternalHttpLink(href);
        const body = autolink ? escape(text, true) : this.parser.parseInline(tokens);
        const cleaned = cleanUrl(href);
        if (cleaned === null) {
          return body;
        }
        const safeHref = escape(cleaned, autolink);
        let out = `<a href="${safeHref}"`;
        if (title) {
          out += ` title="${escape(title)}"`;
        }
        if (external) {
          out += ' target="_blank" rel="noopener noreferrer"';
        }
        out += `>${body}</a>`;
        return out;
      },
    },
  });

  return marked.parse(markdown);
}
