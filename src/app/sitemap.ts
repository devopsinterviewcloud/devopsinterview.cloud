import { MetadataRoute } from 'next'
import ebooksData from '@/data/ebooks.json'
import { getAllPosts } from '@/lib/blog'
import { getAllQuestions } from '@/lib/questions'
import { getAllTopics, topicHref } from '@/lib/topics'
import { siteConfig } from '@/config/site'

// Last real change of the pages that have no frontmatter date. Change one only when
// the page's text, links or structured data change.
const CHANGED = {
  home: '2026-11-13',
  ebooks: '2026-12-17',
  product: '2026-11-18',
  samples: '2026-09-14',
  labs: '2026-10-24',
  tokenCost: '2026-12-17',
  contact: '2026-10-24',
  shipping: '2026-07-19',
  podcast: '2026-10-24',
  aiInfrastructure: '2026-12-17',
  questions: '2026-12-17',
  // Every article and question page got new related links and breadcrumbs.
  articleLayout: '2026-12-17',
}

const latest = (...dates: string[]) => new Date(Math.max(...dates.map((d) => Date.parse(d))))

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = siteConfig.url

  // Static pages
  const staticPages = [
    {
      url: baseUrl,
      lastModified: new Date(CHANGED.home),
      changeFrequency: 'weekly' as const,
      priority: 1.0,
    },
    {
      url: `${baseUrl}/ebooks`,
      lastModified: new Date(CHANGED.ebooks),
      changeFrequency: 'weekly' as const,
      priority: 0.9,
    },
    {
      url: `${baseUrl}/labs`,
      lastModified: new Date(CHANGED.labs),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    },
    {
      // Full-page interactive content served by the static SPA rewrite.
      url: `${baseUrl}/labs/token-cost`,
      lastModified: new Date(CHANGED.tokenCost),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: new Date('2026-06-15'),
      changeFrequency: 'yearly' as const,
      priority: 0.2,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: new Date('2026-06-15'),
      changeFrequency: 'yearly' as const,
      priority: 0.2,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: new Date(CHANGED.contact),
      changeFrequency: 'monthly' as const,
      priority: 0.4,
    },
    {
      url: `${baseUrl}/refunds`,
      lastModified: new Date('2026-06-15'),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    {
      url: `${baseUrl}/shipping`,
      lastModified: new Date(CHANGED.shipping),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    {
      url: `${baseUrl}/podcast`,
      lastModified: new Date(CHANGED.podcast),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    {
      url: `${baseUrl}/ai-infrastructure-interview-questions`,
      lastModified: new Date(CHANGED.aiInfrastructure),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    },
    // /checkout is a transactional page; intentionally NOT in the sitemap (and noindex on the page).
  ]

  // Ebook pages. The Interview-Day Playbook is a free bonus, not a listed product,
  // so it is excluded here to match the storefront and structured data.
  const ebookPages = ebooksData
    .filter((ebook) => ebook.slug !== 'interview-day-playbook')
    .map((ebook) => ({
      url: `${baseUrl}/ebooks/${ebook.slug}`,
      lastModified: new Date(CHANGED.product),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    }))

  // One verified sample question per single book (HTML, indexable, canonical).
  const samplePages = ebooksData
    .filter((ebook) => ebook.slug !== 'interview-day-playbook' && !('isBundle' in ebook && ebook.isBundle))
    .map((ebook) => ({
      url: `${baseUrl}/samples/${ebook.slug}`,
      lastModified: new Date(CHANGED.samples),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }))

  // Blog: the index plus every post, dated from the post frontmatter so Google
  // sees real lastModified values instead of a moving build timestamp.
  const posts = getAllPosts()
  const blogPages = [
    {
      url: `${baseUrl}/blog`,
      ...(posts.length ? { lastModified: new Date(posts[0].date) } : {}),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    },
    ...posts.map((post) => ({
      url: `${baseUrl}/blog/${post.slug}`,
      lastModified: latest(post.updated, CHANGED.articleLayout),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ]

  // Interview Q&A: the index plus every question page.
  const questions = getAllQuestions()
  const questionPages = [
    ...(questions.length
      ? [{
          url: `${baseUrl}/questions`,
          lastModified: new Date(CHANGED.questions),
          changeFrequency: 'weekly' as const,
          priority: 0.7,
        }]
      : []),
    ...getAllTopics().map((t) => ({
      url: `${baseUrl}${topicHref(t.category)}`,
      lastModified: new Date(t.updated),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    ...questions.map((q) => ({
      url: `${baseUrl}/questions/${q.slug}`,
      lastModified: latest(q.updated, CHANGED.articleLayout),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
  ]

  return [...staticPages, ...ebookPages, ...samplePages, ...blogPages, ...questionPages]
}
