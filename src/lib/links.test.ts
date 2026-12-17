import fs from 'fs'
import path from 'path'
import nextConfig from '../../next.config.js'
import { getAllPosts, relatedPosts, postsForQuestion } from './blog'
import { getAllQuestions, productForCategory, relatedQuestions } from './questions'
import { getAllTopics, topicHref } from './topics'

const questions = getAllQuestions()
const posts = getAllPosts()
const topics = getAllTopics()

describe('internal links', () => {
  it('gives every question at least two links from other questions', () => {
    const incoming = new Map(questions.map((q) => [q.slug, 0]))
    for (const q of questions) {
      const related = relatedQuestions(q)
      expect(related.length).toBeGreaterThanOrEqual(4)
      expect(new Set(related.map((r) => r.slug)).size).toBe(related.length)
      expect(related.some((r) => r.slug === q.slug)).toBe(false)
      for (const r of related) incoming.set(r.slug, incoming.get(r.slug)! + 1)
    }
    expect([...incoming].filter(([, n]) => n < 2)).toEqual([])
  })

  it('gives every question an article and every article a related one', () => {
    for (const q of questions) {
      expect(postsForQuestion({ ...q, productSlug: productForCategory(q.category)?.slug }).length).toBeGreaterThan(0)
    }
    expect(posts.filter((p) => relatedPosts(p).length === 0).map((p) => p.slug)).toEqual([])
  })

  it('lists every question of a topic on its page, and nothing that is gone', () => {
    expect(topics.length).toBeGreaterThan(0)
    for (const t of topics) {
      const members = questions.filter((q) => q.category === t.category)
      const linked = [...t.html.matchAll(/href="\/questions\/([^"/]+)"/g)].map((m) => m[1])
      expect(members.filter((q) => !linked.includes(q.slug)).map((q) => q.slug)).toEqual([])
      expect(t.title.length).toBeLessThanOrEqual(60)
    }
  })

  it('points every link in the content at a page or section that exists', () => {
    const known = new Set([
      ...questions.map((q) => `/questions/${q.slug}`),
      ...posts.map((p) => `/blog/${p.slug}`),
      ...topics.map((t) => topicHref(t.category)),
    ])
    const broken: string[] = []
    for (const page of [...questions, ...posts, ...topics]) {
      for (const [, href] of page.html.matchAll(/href="([^"]+)"/g)) {
        if (/^\/(questions|blog)\//.test(href) && !known.has(href)) broken.push(`${page.title}: ${href}`)
        if (href.startsWith('#') && !page.html.includes(`id="${href.slice(1)}"`)) broken.push(`${page.title}: ${href}`)
      }
    }
    expect(broken).toEqual([])
  })

  it('redirects merged question pages straight to a live one', async () => {
    const redirects = await nextConfig.redirects!()
    const merged = redirects.filter((r) => r.source.startsWith('/questions/'))
    expect(merged.length).toBeGreaterThan(0)
    for (const r of merged) {
      expect(r.permanent).toBe(true)
      expect(fs.existsSync(path.join('content', `${r.source}.md`))).toBe(false)
      expect(fs.existsSync(path.join('content', `${r.destination}.md`))).toBe(true)
    }
  })
})
