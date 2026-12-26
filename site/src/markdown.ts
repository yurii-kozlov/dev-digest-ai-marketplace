import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { REPO_URL, sourceUrl } from './site.ts';
import { t } from './strings.ts';

/** Absolute link, resolved the way GitHub does it, or undefined if the link isn't allowed. */
function resolveLink(href: string, file: string) {
  try {
    const rooted = href.startsWith('/') && !href.startsWith('//');
    const target = rooted ? new URL(`${REPO_URL}/blob/main${href}`) : new URL(href, sourceUrl(file));
    return ['http:', 'https:', 'mailto:'].includes(target.protocol) ? target.href : undefined;
  } catch {
    return undefined;
  }
}

const linkAttributes = (href: string | undefined, file: string): Record<string, string> => {
  const link = href && resolveLink(href, file);
  return link ? { href: link, rel: 'nofollow noopener' } : {};
};

/**
 * Renders untrusted Markdown from `file`, a repository path. Images become links, because loading them would
 * tell another site who reads the page. Headings move two levels down, below the page's own h1 and h2.
 */
export function renderMarkdown(markdown: string, file: string) {
  const heading = (level: number) => `h${Math.min(level + 2, 6)}`;
  return sanitizeHtml(marked.parse(markdown, { async: false, gfm: true }), {
    allowedTags: [
      'h3', 'h4', 'h5', 'h6', 'p', 'a', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'em', 'strong', 'del', 'br', 'hr',
      'table', 'thead', 'tbody', 'tr', 'th', 'td', 'kbd', 'sub', 'sup', 'details', 'summary',
    ],
    allowedAttributes: { a: ['href', 'rel'], th: ['align'], td: ['align'], ol: ['start'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((level) => [`h${level}`, heading(level)])),
      a: (tagName, { href }) => ({ tagName, attribs: linkAttributes(href, file) }),
      img: (_tagName, { src, alt }) => ({ tagName: 'a', attribs: linkAttributes(src, file), text: alt || t.page.image }),
    },
  });
}

/** A README usually starts with the plugin's name, which the page already shows. */
export const withoutTitle = (markdown: string) => markdown.replace(/^\s*# [^\n]*(\n|$)/, '');
