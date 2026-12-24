import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createPageMetadata } from '@/config/site'
import { bundle, getContents, getEbook, practiceTopics, singleBooks } from '@/lib/catalog'
import { bookStyle, topicLine } from '@/lib/book-style'
import PracticeRound from '@/components/PracticeRound'

// The round uses the same question as the book's sample page, so it stays out of the
// index rather than compete with it.
export const dynamicParams = false

export function generateStaticParams() {
  return singleBooks.filter((b) => getContents(b.slug) && practiceTopics[b.slug]).map((b) => ({ slug: b.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const ebook = getEbook(slug)
  if (!ebook || !getContents(slug) || !practiceTopics[slug]) return {}
  return createPageMetadata({
    title: `Practice One ${practiceTopics[slug]} Interview Round`,
    description: 'Answer one real interview question and its follow-ups out loud against a 30-second timer, then compare with the book.',
    path: `/practice/${slug}`,
    image: ebook.coverUrl,
    imageAlt: `Cover of ${ebook.title}`,
    robots: { index: false, follow: true },
  })
}

export default async function PracticePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const ebook = getEbook(slug)
  const contents = getContents(slug)
  if (!ebook || !contents || !practiceTopics[slug]) notFound()
  const style = bookStyle(ebook.id)
  const others = singleBooks.filter((b) => b.slug !== slug && getContents(b.slug) && practiceTopics[b.slug])

  return (
    <main id="main" className="bg-sheet text-[17px]">
      <div className="wrap pt-5 pb-16 sm:pb-20">
        <div className="mx-auto max-w-[680px]">
          <nav className="text-[14px] font-medium" aria-label="Breadcrumb">
            <Link href="/" className="underline-offset-4 hover:underline">Home</Link>
            <span className="mx-2 text-subtle" aria-hidden="true">/</span>
            <Link href={`/ebooks/${slug}`} className="underline-offset-4 hover:underline">{ebook.title}</Link>
            <span className="mx-2 text-subtle" aria-hidden="true">/</span>
            <span className="text-subtle">Practice round</span>
          </nav>

          <header className="pt-8 pb-8 sm:pt-12">
            <span className={`chip ${style.fill}`}>{style.label} · {contents.excerpt.meta}</span>
            <h1 className="display-2 mt-5 text-[40px] sm:text-[56px]">Practice one {practiceTopics[slug]} interview round</h1>
          </header>

          <PracticeRound
            book={{ id: ebook.id, title: ebook.title }}
            excerpt={contents.excerpt}
            questionCount={contents.questionCount}
            bookHref={`/ebooks/${slug}`}
            bundleHref={`/ebooks/${bundle.slug}`}
          />

          <section className="mt-16">
            <h2 className="display-3 border-t-2 border-ink pt-3.5">Practice another round</h2>
            <ul className="mt-3 text-[16px] leading-snug">
              {others.map((b) => (
                <li key={b.slug} className="flex gap-3 border-b border-hair py-3">
                  <span className={`mt-[5px] size-3 shrink-0 ${bookStyle(b.id).square}`} aria-hidden="true" />
                  <span className="min-w-0">
                    <Link href={`/practice/${b.slug}`} className="font-semibold underline-offset-4 hover:underline">
                      {practiceTopics[b.slug]} round
                    </Link>
                    <span className="text-[14px] text-subtle"> · {topicLine(b.title)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  )
}
