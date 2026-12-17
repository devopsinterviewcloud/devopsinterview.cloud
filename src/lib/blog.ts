/**
 * File-based blog: posts live in content/blog/<slug>.md with a small YAML-ish
 * frontmatter block. Everything is read at build time (SSG), so there is no
 * runtime fs access and no client-side markdown parsing.
 *
 * TRUST BOUNDARY: post markdown is repo-committed content authored by us and
 * rendered without HTML sanitisation (marked passes raw HTML through). That is
 * fine ONLY while every .md here goes through code review. If posts ever come
 * from a CMS, user input, or any external source, add an allowlist sanitiser
 * (e.g. sanitize-html) over the rendered output before shipping that change.
 */
import fs from 'fs'
import path from 'path'
import { articleProducts } from '@/lib/catalog'
import { renderMarkdown } from '@/lib/markdown'
import { closest, type Linkable } from '@/lib/related'

const BLOG_DIR = path.join(process.cwd(), 'content', 'blog')

export type BlogPost = {
  slug: string
  title: string
  description: string
  date: string // ISO yyyy-mm-dd (publish date, shown + used in sitemap/JSON-LD)
  updated: string // last real content change, defaults to date
  keywords: string[]
  readingMinutes: number
  html: string
}

type Frontmatter = Record<string, string>

/**
 * Minimal frontmatter parser: `key: value` lines between --- fences. Values are
 * plain strings; `keywords` is comma-separated. Deliberately not full YAML.
 */
function parseFrontmatter(raw: string): { fm: Frontmatter; body: string } {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/)
  if (!m) return { fm: {}, body: raw }
  const fm: Frontmatter = {}
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return { fm, body: raw.slice(m[0].length) }
}

function loadPost(file: string): BlogPost {
  const slug = file.replace(/\.md$/, '')
  const raw = fs.readFileSync(path.join(BLOG_DIR, file), 'utf8')
  const { fm, body } = parseFrontmatter(raw)
  const words = body.split(/\s+/).length
  return {
    slug,
    title: fm.title ?? slug,
    description: fm.description ?? '',
    date: fm.date ?? '2026-01-01',
    updated: fm.updated ?? fm.date ?? '2026-01-01',
    keywords: (fm.keywords ?? '').split(',').map((k) => k.trim()).filter(Boolean),
    readingMinutes: Math.max(1, Math.round(words / 220)),
    html: renderMarkdown(body),
  }
}

export function getAllPosts(): BlogPost[] {
  return fs
    .readdirSync(BLOG_DIR)
    .filter((f) => f.endsWith('.md'))
    .map(loadPost)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

export function getPost(slug: string): BlogPost | null {
  // Slugs come from generateStaticParams, but guard against path tricks anyway.
  if (!/^[a-z0-9-]+$/.test(slug)) return null
  const file = path.join(BLOG_DIR, `${slug}.md`)
  if (!fs.existsSync(file)) return null
  return loadPost(`${slug}.md`)
}

/** Articles that ask readers whether they want AI infrastructure in the books. */
export const aiArticles = new Set([
  'ai-infrastructure-engineer-interview-questions',
  'kubernetes-gpu-sharing-mig-time-slicing-mps',
  'llm-inference-optimization',
  'mlops-interview-questions',
])

/** Splits an article before its second h2, so something can sit after the first section. */
export function splitAfterFirstSection(html: string): [string, string] {
  const at = html.indexOf('<h2', html.indexOf('<h2') + 1)
  return at > 0 ? [html.slice(0, at), html.slice(at)] : [html, '']
}

const asLinkable = (post: BlogPost) => ({ ...post, category: articleProducts[post.slug] })

/** Posts closest in topic, favouring the ones that share a book. */
export function relatedPosts(post: BlogPost, limit = 3): BlogPost[] {
  const all = getAllPosts().map(asLinkable)
  const own = asLinkable(post)
  const sameBook = all.filter((p) => own.category && p.category === own.category && p.slug !== post.slug)
  return [...new Set([...closest(own, all, limit), ...sameBook])].slice(0, limit)
}

// The broad article for each question category, so the main guides are one click
// from every question on their topic.
const categoryArticles: Record<string, string> = {
  aws: 'aws-vpc-interview-questions',
  azure: 'aws-azure-gcp-which-certification-first',
  career: 'devops-interview-preparation-roadmap',
  cicd: 'argo-cd-interview-questions',
  compliance: 'devsecops-pipeline-from-scratch',
  config_mgmt: 'terraform-interview-questions',
  devsecops: 'devsecops-pipeline-from-scratch',
  docker: 'docker-image-optimization-multi-stage-builds',
  finops: 'kubernetes-cost-optimization-200-node-cluster',
  gcp: 'aws-azure-gcp-which-certification-first',
  gitops: 'argo-cd-interview-questions',
  iac: 'terraform-interview-questions',
  kubernetes: 'kubernetes-interview-questions-2026',
  linux: 'devops-interview-preparation-roadmap',
  microservices: 'kubernetes-networking-interview-questions',
  mlops: 'mlops-interview-questions',
  networking: 'kubernetes-networking-interview-questions',
  observability: 'sre-interview-questions',
  platform_eng: 'kubernetes-multi-tenancy-shared-cluster-design',
  scenario: 'kubernetes-production-debugging-walkthrough',
  sre: 'sre-interview-questions',
  terraform: 'terraform-interview-questions',
}

let postsCache: BlogPost[] | undefined

/**
 * Articles for a question page: posts that already link to it, then a close match
 * on the same book's topic, then the category's broad article.
 */
export function postsForQuestion(question: Linkable & { category: string; productSlug?: string }, limit = 2): BlogPost[] {
  const posts = (postsCache ??= getAllPosts())
  const citing = posts.filter((p) => p.html.includes(`href="/questions/${question.slug}"`))
  const sameTopic = posts.map(asLinkable).filter((p) => p.category === question.productSlug)
  const picks = [
    ...citing.map((p) => p.slug),
    ...closest({ ...question, category: question.productSlug }, sameTopic, limit, 2).map((p) => p.slug),
    categoryArticles[question.category],
  ]
  return [...new Set(picks)]
    .map((slug) => posts.find((p) => p.slug === slug))
    .filter((p): p is BlogPost => p !== undefined)
    .slice(0, limit)
}
