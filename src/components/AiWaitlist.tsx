'use client'

import { useEffect, useRef } from 'react'
import SampleSignup from '@/components/SampleSignup'
import { safeTrack } from '@/lib/analytics'

const SOURCE = 'ai-infra-waitlist'
const VISIBLE = 0.6

/**
 * Asks readers whether they want AI infrastructure covered. `waitlist_seen` counts
 * readers who had the email field on screen for a second, so signups can be compared
 * with how many saw it.
 */
export default function AiWaitlist({ placement, className = '' }: { placement: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    let timer: ReturnType<typeof setTimeout> | undefined
    const observer = new IntersectionObserver(
      (entries) => {
        clearTimeout(timer)
        if (document.hidden || entries[entries.length - 1].intersectionRatio < VISIBLE) return
        timer = setTimeout(() => {
          stop()
          safeTrack('waitlist_seen', { source: SOURCE, placement })
        }, 1000)
      },
      { threshold: VISIBLE },
    )
    // Switching tabs restarts the second; observing again reports where the form is now.
    const restart = () => {
      clearTimeout(timer)
      observer.unobserve(el)
      if (!document.hidden) observer.observe(el)
    }
    const stop = () => {
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('visibilitychange', restart)
    }
    observer.observe(el)
    document.addEventListener('visibilitychange', restart)
    return stop
  }, [placement])

  return (
    <aside id="ai-waitlist" className={`border-l-[6px] border-ink bg-paper py-6 pr-5 pl-5 sm:pr-7 sm:pl-7 ${className}`}>
      <h2 className="text-[22px] font-bold leading-snug">Want more AI infrastructure questions like these?</h2>
      <p className="mt-2.5 mb-5 text-[16px] leading-relaxed text-subtle">
        We&apos;re deciding whether to add GPUs, model serving, MLOps pipelines and LLM operations to our interview
        books. If you&apos;d use that, leave your email. We only go ahead if enough people ask.
      </p>
      <div ref={ref} className="max-w-xl">
        <SampleSignup
          source={SOURCE}
          className=""
          ctaLabel="Yes, I'd use it"
          helperText="One email if we go ahead. Nothing else."
          successMessage="Thanks, you're on the list. We'll email you once if we go ahead."
          successNote={null}
        />
      </div>
    </aside>
  )
}
