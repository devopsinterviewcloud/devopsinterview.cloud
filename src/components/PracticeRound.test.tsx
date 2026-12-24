import '@testing-library/jest-dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import PracticeRound from '@/components/PracticeRound'
import { getContents, singleBooks } from '@/lib/catalog'
import { safeTrack } from '@/lib/analytics'

jest.mock('@/lib/analytics', () => ({ safeTrack: jest.fn() }))

const book = singleBooks[1]
const contents = getContents(book.slug)!
const ex = contents.excerpt

function renderRound() {
  render(
    <PracticeRound
      book={{ id: book.id, title: book.title }}
      excerpt={ex}
      questionCount={contents.questionCount}
      bookHref={`/ebooks/${book.slug}`}
      bundleHref="/ebooks/complete-devops-mastery-bundle"
    />,
  )
}

const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))

describe('practice round', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.clearAllMocks()
  })
  afterEach(() => jest.useRealTimers())

  it('hides each answer until the reader has had a go, then walks every follow-up', () => {
    renderRound()
    expect(screen.queryByText(ex.question)).toBeNull()
    click(/start the round/i)
    expect(safeTrack).toHaveBeenCalledWith('practice_started', { product: book.id })

    expect(screen.getByRole('heading', { name: ex.question })).toHaveFocus()
    expect(screen.getByRole('heading', { name: ex.question })).toHaveAccessibleDescription(/in about 30 seconds/)
    expect(screen.queryByText(ex.answer30s)).toBeNull()
    click(/done\. show/i)
    expect(screen.getByText(ex.answer30s)).toBeInTheDocument()
    expect(screen.getByText(ex.lens)).toBeInTheDocument()

    ex.followups.forEach((fu) => {
      click(/next: the follow-up/i)
      expect(screen.getByRole('heading', { name: fu.q })).toBeInTheDocument()
      expect(screen.queryByText(fu.a)).toBeNull()
      click(/show the book/i)
      expect(screen.getByText(fu.a)).toBeInTheDocument()
    })
    expect(screen.queryByRole('button', { name: /next: the follow-up/i })).toBeNull()

    click(/finish the round/i)
    expect(screen.getByText(new RegExp(ex.recallHook.slice(0, 20)))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /five-book bundle/i })).toHaveAttribute('href', '/ebooks/complete-devops-mastery-bundle')
    expect(screen.getByRole('link', { name: /what's in this book/i })).toHaveAttribute('href', `/ebooks/${book.slug}`)
    expect(safeTrack).toHaveBeenCalledWith('practice_completed', { product: book.id })
    expect(safeTrack).toHaveBeenCalledTimes(2 + ex.followups.length + 1)
  })

  it('counts down from 30 seconds and restarts for each follow-up', () => {
    renderRound()
    click(/start the round/i)
    expect(screen.getByText('0:30')).toBeInTheDocument()
    act(() => { jest.advanceTimersByTime(12000) })
    expect(screen.getByText('0:18')).toBeInTheDocument()
    act(() => { jest.advanceTimersByTime(60000) })
    expect(screen.getByText('0:00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /time\. show/i })).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveAccessibleName('0 seconds left')

    click(/time\. show/i)
    click(/next: the follow-up/i)
    expect(screen.getByText('0:30')).toBeInTheDocument()
  })
})
