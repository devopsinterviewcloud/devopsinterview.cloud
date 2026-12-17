/**
 * File-based interview Q&A pages: one question per content/questions/<slug>.md
 * with the same minimal frontmatter format as the blog (see lib/blog.ts). Same
 * trust boundary applies: repo-committed, code-reviewed markdown only.
 */
import fs from 'fs'
import path from 'path'
import { getEbook, BUNDLE_SLUG, type CatalogEbook } from '@/lib/catalog'
import { renderMarkdown } from '@/lib/markdown'
import { closest } from '@/lib/related'

const QUESTIONS_DIR = path.join(process.cwd(), 'content', 'questions')

export type Question = {
  slug: string
  title: string
  description: string
  date: string // ISO yyyy-mm-dd
  updated: string // last real content change, defaults to date
  keywords: string[]
  category: string
  youtubeId: string | null
  readingMinutes: number
  html: string
}

export const categoryLabels: Record<string, string> = {
  aws: 'AWS',
  azure: 'Azure',
  career: 'Career',
  cicd: 'CI/CD',
  compliance: 'Compliance',
  config_mgmt: 'Configuration Management',
  devsecops: 'DevSecOps',
  docker: 'Docker',
  finops: 'FinOps',
  gcp: 'GCP',
  gitops: 'GitOps',
  iac: 'Infrastructure as Code',
  kubernetes: 'Kubernetes',
  linux: 'Linux',
  microservices: 'Microservices',
  mlops: 'MLOps',
  networking: 'Networking',
  observability: 'Observability',
  platform_eng: 'Platform Engineering',
  scenario: 'Scenario-Based',
  sre: 'SRE',
  terraform: 'Terraform',
}

export function categoryLabel(category: string): string {
  return categoryLabels[category] ?? category
}

// Which book a category's CTA points at. Categories outside any single book's
// scope get the senior handbook; the index page itself pitches the bundle.
const categoryProducts: Record<string, string> = {
  kubernetes: 'container-orchestration-journey',
  docker: BUNDLE_SLUG,  // no book is about Docker; the series covers what follows it
  microservices: 'container-orchestration-journey',
  aws: 'cloud-interview-mastery',
  azure: 'cloud-interview-mastery',
  gcp: 'cloud-interview-mastery',
  networking: 'cloud-interview-mastery',
  finops: 'cloud-interview-mastery',
  terraform: 'infrastructure-automation-mastery',
  iac: 'infrastructure-automation-mastery',
  config_mgmt: 'infrastructure-automation-mastery',
  cicd: 'modern-cicd-gitops',
  gitops: 'modern-cicd-gitops',
  devsecops: 'modern-cicd-gitops',
  compliance: 'modern-cicd-gitops',
  sre: 'senior-devops-handbook',
  observability: 'senior-devops-handbook',
  platform_eng: 'senior-devops-handbook',
  linux: 'senior-devops-handbook',
  scenario: 'senior-devops-handbook',
  career: BUNDLE_SLUG,
  mlops: 'senior-devops-handbook',
}

export function productForCategory(category: string): CatalogEbook | undefined {
  const slug = categoryProducts[category]
  return slug ? getEbook(slug) : undefined
}

type Frontmatter = Record<string, string>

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

function loadQuestion(file: string): Question {
  const slug = file.replace(/\.md$/, '')
  const raw = fs.readFileSync(path.join(QUESTIONS_DIR, file), 'utf8')
  const { fm, body } = parseFrontmatter(raw)
  const words = body.split(/\s+/).length
  return {
    slug,
    title: fm.title ?? slug,
    description: fm.description ?? '',
    date: fm.date ?? '2026-01-01',
    updated: fm.updated ?? fm.date ?? '2026-01-01',
    keywords: (fm.keywords ?? '').split(',').map((k) => k.trim()).filter(Boolean),
    category: fm.category ?? 'scenario',
    youtubeId: fm.youtube ?? null,
    readingMinutes: Math.max(1, Math.round(words / 220)),
    html: renderMarkdown(body),
  }
}

export function getAllQuestions(): Question[] {
  if (!fs.existsSync(QUESTIONS_DIR)) return []
  return fs
    .readdirSync(QUESTIONS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map(loadQuestion)
    .sort((a, b) => a.title.localeCompare(b.title))
}

export function getQuestion(slug: string): Question | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return null
  const file = path.join(QUESTIONS_DIR, `${slug}.md`)
  if (!fs.existsSync(file)) return null
  return loadQuestion(`${slug}.md`)
}

const CLOSEST = 3
const FILL = 2

/**
 * Three closest pages by topic, then two from the same category (or the next
 * closest, where the category is small) that have the fewest links so far, so
 * every page gets linked from somewhere other than the index.
 */
export function buildQuestionLinks(all: Question[]): Map<string, Question[]> {
  const ordered = [...all].sort((a, b) => a.slug.localeCompare(b.slug))
  const links = new Map(ordered.map((q) => [q.slug, closest(q, ordered, CLOSEST)]))
  const incoming = new Map(ordered.map((q) => [q.slug, 0]))
  const count = (q: Question) => incoming.set(q.slug, (incoming.get(q.slug) ?? 0) + 1)
  for (const list of links.values()) list.forEach(count)
  for (const q of ordered) {
    const list = links.get(q.slug)!
    const peers = ordered.filter((o) => o.category === q.category)
    const pool = peers.length > CLOSEST + FILL ? peers : [...new Set([...peers, ...closest(q, ordered, 12)])]
    const fill = pool
      .filter((o) => o.slug !== q.slug && !list.includes(o))
      .sort((a, b) => incoming.get(a.slug)! - incoming.get(b.slug)! || a.slug.localeCompare(b.slug))
      .slice(0, FILL)
    fill.forEach(count)
    list.push(...fill)
  }
  return links
}

let questionLinks: Map<string, Question[]> | undefined

export function relatedQuestions(q: Question): Question[] {
  questionLinks ??= buildQuestionLinks(getAllQuestions())
  return questionLinks.get(q.slug) ?? []
}
