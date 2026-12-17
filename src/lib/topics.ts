/**
 * Topic pages: a worked exercise plus an ordered path through a category's
 * questions, one content/topics/<category>.md per topic. Same frontmatter format
 * and trust boundary as lib/questions.ts.
 */
import fs from 'fs'
import path from 'path'
import { renderMarkdown } from '@/lib/markdown'

const TOPICS_DIR = path.join(process.cwd(), 'content', 'topics')

export type Topic = {
  category: string // also the URL slug
  title: string
  heading: string
  description: string
  date: string // ISO yyyy-mm-dd
  updated: string
  keywords: string[]
  html: string
}

function loadTopic(file: string): Topic {
  const raw = fs.readFileSync(path.join(TOPICS_DIR, file), 'utf8')
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/)
  const fm: Record<string, string> = {}
  for (const line of m?.[1].split('\n') ?? []) {
    const i = line.indexOf(':')
    if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return {
    category: file.replace(/\.md$/, ''),
    title: fm.title,
    heading: fm.heading,
    description: fm.description,
    date: fm.date,
    updated: fm.updated ?? fm.date,
    keywords: (fm.keywords ?? '').split(',').map((k) => k.trim()).filter(Boolean),
    html: renderMarkdown(raw.slice(m?.[0].length ?? 0)),
  }
}

export function getAllTopics(): Topic[] {
  return fs.readdirSync(TOPICS_DIR).filter((f) => f.endsWith('.md')).sort().map(loadTopic)
}

export function getTopic(category: string): Topic | undefined {
  return getAllTopics().find((t) => t.category === category)
}

export function topicHref(category: string): string {
  return `/questions/topic/${category}`
}
