import { Marked } from "marked";

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const ESCAPE_TEST = /[&<>"']/;
const ESCAPE_REPLACE = /[&<>"']/g;
const ESCAPE_TEST_NO_ENCODE = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/;
const ESCAPE_REPLACE_NO_ENCODE = /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g;

function escapeHtml(text, encode) {
  if (encode) {
    if (ESCAPE_TEST.test(text)) return text.replace(ESCAPE_REPLACE, (c) => HTML_ESCAPES[c]);
  } else if (ESCAPE_TEST_NO_ENCODE.test(text)) {
    return text.replace(ESCAPE_REPLACE_NO_ENCODE, (c) => HTML_ESCAPES[c]);
  }
  return text;
}

function cleanUrl(href) {
  try {
    return encodeURI(href).replace(/%25/g, "%");
  } catch {
    return null;
  }
}

function toPlainText(tokens) {
  let out = "";
  for (const token of tokens) {
    switch (token.type) {
      case "text":
      case "escape":
      case "codespan":
        out += token.text;
        break;
      case "br":
        out += " ";
        break;
      case "html":
        break;
      default:
        out += token.tokens ? toPlainText(token.tokens) : token.text ?? "";
    }
  }
  return out;
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, "")
    .replace(/ /g, "-");
}

export function renderMarkdown(markdown) {
  const slugCounts = new Map();

  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const baseSlug = slugify(toPlainText(tokens));

        let slug = baseSlug;
        if (slugCounts.has(baseSlug)) {
          const next = slugCounts.get(baseSlug) + 1;
          slugCounts.set(baseSlug, next);
          slug = `${baseSlug}-${next}`;
        } else {
          slugCounts.set(baseSlug, 0);
        }

        return `<h${depth} id="${slug}">${html}</h${depth}>\n`;
      },
      link({ href, title, text, tokens, autolink }) {
        const body = autolink ? escapeHtml(text, true) : this.parser.parseInline(tokens);
        const cleaned = cleanUrl(href);
        if (cleaned === null) return body;

        let out = `<a href="${escapeHtml(cleaned, autolink)}"`;
        if (/^https?:\/\//i.test(href)) {
          out += ' target="_blank" rel="noopener noreferrer"';
        }
        if (title) out += ` title="${escapeHtml(title)}"`;
        out += `>${body}</a>`;
        return out;
      },
    },
  });

  return marked.parse(markdown);
}
