import { Marked } from 'marked'

const headingId = (html: string) =>
  html.replace(/<[^>]+>|&[a-z0-9#]+;/gi, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// h2s get an id so long pages can link to their own sections.
const md = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens)
      const id = depth === 2 ? ` id="${headingId(html)}"` : ''
      return `<h${depth}${id}>${html}</h${depth}>\n`
    },
  },
})

/** Repo-committed markdown to HTML. Raw HTML passes through, see the trust note in lib/blog.ts. */
export function renderMarkdown(source: string): string {
  return md.parse(source, { async: false }) as string
}
