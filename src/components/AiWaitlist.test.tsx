import { act, render } from '@testing-library/react'
import AiWaitlist from '@/components/AiWaitlist'
import { aiArticles, getAllPosts, splitAfterFirstSection } from '@/lib/blog'
import { safeTrack } from '@/lib/analytics'

jest.mock('@/lib/analytics', () => ({ safeTrack: jest.fn() }))

describe('AI waitlist', () => {
  let show: (ratio: number) => void
  const disconnect = jest.fn()

  beforeEach(() => {
    jest.useFakeTimers()
    jest.clearAllMocks()
    global.IntersectionObserver = jest.fn((cb) => {
      show = (ratio) => cb([{ isIntersecting: ratio > 0, intersectionRatio: ratio }])
      return { observe: jest.fn(), unobserve: jest.fn(), disconnect }
    }) as unknown as typeof IntersectionObserver
  })
  afterEach(() => jest.useRealTimers())

  it('counts a reader once, after most of the form has been on screen for a second', () => {
    render(<AiWaitlist placement="ai-page" />)
    act(() => { show(0.2); jest.advanceTimersByTime(5000) })
    expect(safeTrack).not.toHaveBeenCalled()
    act(() => { show(0.8); jest.advanceTimersByTime(600); show(0.5); jest.advanceTimersByTime(5000) })
    expect(safeTrack).not.toHaveBeenCalled()
    act(() => { show(0.6); jest.advanceTimersByTime(1000) })
    expect(safeTrack).toHaveBeenCalledTimes(1)
    expect(safeTrack).toHaveBeenCalledWith('waitlist_seen', { source: 'ai-infra-waitlist', placement: 'ai-page' })
    expect(disconnect).toHaveBeenCalled()
  })

  it('does not count a reader who switches tabs before the second is up', () => {
    render(<AiWaitlist placement="ai-page" />)
    act(() => {
      show(1)
      jest.advanceTimersByTime(300)
      document.dispatchEvent(new Event('visibilitychange'))
      jest.advanceTimersByTime(5000)
    })
    expect(safeTrack).not.toHaveBeenCalled()
  })
})

describe('AI articles', () => {
  it('exist, and each has a first section to put the form after', () => {
    const posts = new Map(getAllPosts().map((p) => [p.slug, p]))
    for (const slug of aiArticles) {
      const html = posts.get(slug)!.html
      const [first, rest] = splitAfterFirstSection(html)
      expect(first + rest).toBe(html)
      expect(first.match(/<h2/g)).toHaveLength(1)
      expect(rest.startsWith('<h2')).toBe(true)
    }
  })

  it('leaves an article without a second section whole', () => {
    expect(splitAfterFirstSection('<p>a</p><h2>b</h2><p>c</p>')).toEqual(['<p>a</p><h2>b</h2><p>c</p>', ''])
  })
})
