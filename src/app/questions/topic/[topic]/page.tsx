import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createPageMetadata, siteConfig } from '@/config/site'
import { bundle, getContents, sampleHrefFor, totalQuestions } from '@/lib/catalog'
import { categoryLabel, getAllQuestions, productForCategory } from '@/lib/questions'
import { getAllTopics, getTopic, topicHref } from '@/lib/topics'
import { bookStyle } from '@/lib/book-style'
import BookCallout from '@/components/BookCallout'
import SampleSignupSection from '@/components/SampleSignupSection'
import TrackedLink from '@/components/TrackedLink'

const inlineLink = 'font-semibold text-ink underline underline-offset-4 hover:decoration-2'

export const dynamicParams = false

export function generateStaticParams() {
  return getAllTopics().map((t) => ({ topic: t.category }))
}

export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }): Promise<Metadata> {
  const topic = getTopic((await params).topic)
  if (!topic) return {}
  return createPageMetadata({
    title: topic.title,
    description: topic.description,
    path: topicHref(topic.category),
    keywords: topic.keywords,
  })
}

export default async function TopicPage({ params }: { params: Promise<{ topic: string }> }) {
  const topic = getTopic((await params).topic)
  if (!topic) notFound()
  const label = categoryLabel(topic.category)
  const product = productForCategory(topic.category) ?? bundle
  const contents = getContents(product.slug)
  const style = bookStyle(product.id)
  const count = getAllQuestions().filter((q) => q.category === topic.category).length

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.url },
      { '@type': 'ListItem', position: 2, name: 'Interview Questions', item: `${siteConfig.url}/questions` },
      { '@type': 'ListItem', position: 3, name: label, item: `${siteConfig.url}${topicHref(topic.category)}` },
    ],
  }

  return (
    <main id="main" className="bg-sheet text-[17px]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, '\\u003c') }}
      />

      <div className="wrap pt-5 pb-16 sm:pb-20">
        <div className="mx-auto max-w-[680px]">
          <nav className="text-[14px] font-medium" aria-label="Breadcrumb">
            <Link href="/" className="underline-offset-4 hover:underline">Home</Link>
            <span className="mx-2 text-subtle" aria-hidden="true">/</span>
            <Link href="/questions" className="underline-offset-4 hover:underline">Interview Questions</Link>
            <span className="mx-2 text-subtle" aria-hidden="true">/</span>
            <span className="text-subtle">{label}</span>
          </nav>

          <header className="pt-8 pb-9 sm:pt-12 sm:pb-10">
            <span className={`chip ${style.fill}`}>{label}</span>
            <h1 className="display-2 mt-5 text-[40px] sm:text-[56px]">{topic.heading}</h1>
            <p className="meta mt-5 text-subtle">One exercise, {count} answered questions</p>
          </header>

          <div className="prose-article" dangerouslySetInnerHTML={{ __html: topic.html }} />

          <BookCallout book={product} className="mt-12 bg-paper">
            <span className="chip">{style.label}</span>
            {contents ? (
              <>
                <h2 className="mt-3 text-[22px] font-bold leading-snug">Going deeper: {product.title}</h2>
                <p className="mt-2.5 text-[16px] leading-relaxed text-subtle">
                  {contents.questionCount} questions in {contents.chapters.length} chapters, each with a 30-second answer,
                  the deep dive, the tradeoffs and the follow-ups. Read a sample answer free before deciding.
                </p>
              </>
            ) : (
              <>
                <h2 className="mt-3 text-[22px] font-bold leading-snug">Preparing across the whole DevOps stack?</h2>
                <p className="mt-2.5 text-[16px] leading-relaxed text-subtle">
                  The five-book series covers cloud, Kubernetes, Terraform, CI/CD and SRE with {totalQuestions} interview
                  questions and worked answers. Every purchase includes the free Interview-Day Playbook.
                </p>
              </>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              <TrackedLink href={`/ebooks/${product.slug}`} eventName="questions_cta_clicked" eventProperties={{ destination: 'product', product: product.id, page: `topic-${topic.category}` }} className="btn-primary">
                {contents ? `See the ${contents.questionCount} questions` : 'See the five-book bundle'}
              </TrackedLink>
              <TrackedLink href={sampleHrefFor(contents ? product.slug : 'container-orchestration-journey')} eventName="questions_cta_clicked" eventProperties={{ destination: 'sample', product: product.id, page: `topic-${topic.category}` }} className={inlineLink}>
                Read a free sample question
              </TrackedLink>
            </div>
          </BookCallout>

          <SampleSignupSection source="question-sample" className="mt-14" />
        </div>
      </div>
    </main>
  )
}
