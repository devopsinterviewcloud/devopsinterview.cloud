/**
 * Related links for question pages and blog posts, worked out at build time from
 * titles and keywords. Words that appear on many pages count for less, so
 * "docker" alone doesn't decide a match but "karpenter" does.
 */
export type Linkable = { slug: string; title: string; keywords: string[]; category?: string }

const STOP = new Set(
  ('a an and are as at be by do does for from how in into is it its of on or that the to vs when what which why ' +
    'with without you your interview interviews question questions answer answers answered explained guide devops ' +
    'engineer engineers experienced senior real use using need difference compared scenario based design build ' +
    'production optimization platform best practices 2026').split(' '),
)

function terms(item: Linkable): Set<string> {
  const words = `${item.title} ${item.keywords.join(' ')}`.toLowerCase().match(/[a-z0-9]+/g) ?? []
  return new Set(words.filter((w) => w.length > 1 && !STOP.has(w)))
}

const weightCache = new WeakMap<Linkable[], Map<string, number>>()

function weights(pool: Linkable[]): Map<string, number> {
  const cached = weightCache.get(pool)
  if (cached) return cached
  const counts = new Map<string, number>()
  for (const item of pool) for (const t of terms(item)) counts.set(t, (counts.get(t) ?? 0) + 1)
  const out = new Map([...counts].map(([t, n]) => [t, Math.log(1 + pool.length / n)]))
  weightCache.set(pool, out)
  return out
}

/** The closest items in the pool, best first. Items scoring at or under `minScore` are left out. */
export function closest<T extends Linkable>(item: Linkable, pool: T[], limit: number, minScore = 0): T[] {
  const w = weights(pool)
  const own = terms(item)
  return pool
    .filter((other) => other.slug !== item.slug)
    .map((other) => {
      const theirs = terms(other)
      let shared = 0
      let total = 0
      for (const t of theirs) {
        const weight = w.get(t) ?? 0
        total += weight
        if (own.has(t)) shared += weight
      }
      const sameCategory = item.category !== undefined && item.category === other.category
      return { other, score: shared === 0 ? 0 : shared / Math.sqrt(total || 1) + (sameCategory ? 1 : 0) }
    })
    .filter((x) => x.score > minScore)
    .sort((a, b) => b.score - a.score || a.other.slug.localeCompare(b.other.slug))
    .slice(0, limit)
    .map((x) => x.other)
}
