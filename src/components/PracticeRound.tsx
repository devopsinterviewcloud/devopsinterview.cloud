'use client'

import { useEffect, useRef, useState } from 'react'
import TrackedLink from '@/components/TrackedLink'
import { safeTrack } from '@/lib/analytics'
import type { BookExcerpt } from '@/lib/catalog'

const ANSWER_SECONDS = 30
const inlineLink = 'font-semibold text-ink underline underline-offset-4 hover:decoration-2'

type Step =
  | { kind: 'intro' }
  | { kind: 'ask'; index: number } // 0 is the main question, then each follow-up
  | { kind: 'reveal'; index: number }
  | { kind: 'end' }

/**
 * One interview round from a book's free sample: answer out loud against a 30-second
 * timer, compare with the book's answer, then take the follow-ups the same way.
 * The text is the book's own; nothing here is written for the exercise.
 */
export default function PracticeRound({
  book,
  excerpt,
  questionCount,
  bookHref,
  bundleHref,
}: {
  book: { id: string; title: string }
  excerpt: BookExcerpt
  questionCount: number
  bookHref: string
  bundleHref: string
}) {
  const [step, setStep] = useState<Step>({ kind: 'intro' })
  const [left, setLeft] = useState(ANSWER_SECONDS)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const rounds = 1 + excerpt.followups.length
  const asking = step.kind === 'ask'

  // Count down from a fixed end time: intervals run late in background tabs.
  useEffect(() => {
    if (!asking) return
    const end = Date.now() + ANSWER_SECONDS * 1000
    const tick = () => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) clearInterval(timer)
    }
    const timer = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [asking, step])

  // Move focus with the step so keyboard and screen-reader users land on the new question.
  useEffect(() => {
    if (step.kind !== 'intro') headingRef.current?.focus()
  }, [step])

  const go = (next: Step) => {
    if (next.kind === 'ask' && next.index === 0) safeTrack('practice_started', { product: book.id })
    if (next.kind === 'reveal') safeTrack('practice_step', { product: book.id, step: next.index + 1 })
    if (next.kind === 'end') safeTrack('practice_completed', { product: book.id })
    if (next.kind === 'ask') setLeft(ANSWER_SECONDS)
    setStep(next)
  }

  const question = (i: number) => (i === 0 ? excerpt.question : excerpt.followups[i - 1].q)
  const label = (i: number) => (i === 0 ? 'The question' : `Follow-up ${i} of ${excerpt.followups.length}`)

  if (step.kind === 'intro') {
    return (
      <section className="bg-paper px-5 py-6 sm:px-7">
        <p className="text-[18px] leading-relaxed">
          One question and its {excerpt.followups.length} follow-ups, about three minutes. Answer each one out loud, as
          you would to an interviewer, then compare with the book&apos;s answer. Nothing is recorded.
        </p>
        <button type="button" className="btn-primary mt-5" onClick={() => go({ kind: 'ask', index: 0 })}>
          Start the round
        </button>
      </section>
    )
  }

  if (step.kind === 'end') {
    return (
      <section>
        <h2 ref={headingRef} tabIndex={-1} className="display-3 border-t-2 border-ink pt-3.5 outline-none">
          The line to remember
        </h2>
        <p className="mt-4 text-[20px] font-semibold leading-normal">
          <span className="bg-highlight px-1.5 py-0.5 [box-decoration-break:clone]">&ldquo;{excerpt.recallHook}&rdquo;</span>
        </p>
        <p className="mt-3 text-[18px] leading-relaxed">{excerpt.recallExpansion}</p>
        <div className="mt-10 bg-paper px-5 py-6 sm:px-7">
          <h3 className="text-[22px] font-bold leading-snug">That was 1 of {questionCount} questions in {book.title.split(':')[0]}</h3>
          <p className="mt-2.5 text-[16px] leading-relaxed text-subtle">
            In the book, every question also gets a deep dive with a diagram, a decision framework and a table of
            pitfalls and the signals interviewers listen for. The bundle has all five books and the free
            Interview-Day Playbook.
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
            <TrackedLink href={bundleHref} eventName="practice_cta_clicked" eventProperties={{ product: book.id, destination: 'bundle' }} className="btn-primary">
              See the five-book bundle
            </TrackedLink>
            <TrackedLink href={bookHref} eventName="practice_cta_clicked" eventProperties={{ product: book.id, destination: 'product' }} className={inlineLink}>
              See what&apos;s in this book
            </TrackedLink>
          </div>
        </div>
      </section>
    )
  }

  const i = step.index
  const last = i === rounds - 1
  return (
    <section>
      <p className="meta text-subtle">
        {label(i)} · round {i + 1} of {rounds}
      </p>
      <h2
        ref={headingRef}
        tabIndex={-1}
        aria-describedby={step.kind === 'ask' ? 'practice-instructions' : undefined}
        className="mt-3 text-[26px] font-bold leading-snug outline-none sm:text-[30px]"
      >
        {question(i)}
      </h2>

      {step.kind === 'ask' ? (
        <div className="mt-6">
          <p id="practice-instructions" className="text-[17px] leading-relaxed text-subtle">Answer out loud now, in about 30 seconds. When you&apos;re done, compare.</p>
          <p role="timer" aria-label={`${left} seconds left`} className="mt-4 font-mono text-[40px] font-semibold tabular-nums leading-none">
            0:{String(left).padStart(2, '0')}
          </p>
          <p className="sr-only" aria-live="polite">{left === 0 ? 'Time is up.' : ''}</p>
          <button type="button" className="btn-primary mt-6" onClick={() => go({ kind: 'reveal', index: i })}>
            {left === 0 ? 'Time. Show the book\u2019s answer' : 'Done. Show the book\u2019s answer'}
          </button>
        </div>
      ) : (
        <div className="mt-6">
          {i === 0 && (
            <div className="bg-paper px-5 py-5 sm:px-6">
              <h3 className="meta text-subtle">What the interviewer is listening for</h3>
              <p className="mt-2 text-[18px] leading-relaxed">{excerpt.lens}</p>
            </div>
          )}
          <h3 className="mt-8 meta text-subtle">{i === 0 ? 'The book\u2019s 30-second answer' : 'The book\u2019s answer'}</h3>
          <p className="mt-2 text-[18px] leading-relaxed">{i === 0 ? excerpt.answer30s : excerpt.followups[i - 1].a}</p>
          <button
            type="button"
            className="btn-primary mt-8"
            onClick={() => go(last ? { kind: 'end' } : { kind: 'ask', index: i + 1 })}
          >
            {last ? 'Finish the round' : 'Next: the follow-up'}
          </button>
        </div>
      )}
    </section>
  )
}
