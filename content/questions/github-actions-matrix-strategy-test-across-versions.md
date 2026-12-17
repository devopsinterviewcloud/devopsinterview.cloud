---
title: GitHub Actions Matrix Strategy: A Worked YAML Example
description: One GitHub Actions matrix, expanded job by job: how os and node values multiply, what exclude and include do, and why fail-fast can hide the real failure.
date: 2026-10-22
updated: 2026-12-17
keywords: github actions matrix, github actions matrix strategy, github actions matrix include exclude, github actions fail-fast, github actions matrix example, cicd interview questions
category: cicd
---

A matrix runs one job definition once for each combination of values you list, in parallel. Most confusion is about what `include` and `exclude` do to those combinations, so here's a complete workflow and the exact jobs it creates.

## The answer interviewers want

You define variables under `strategy.matrix`, and GitHub Actions creates a job for every combination. `exclude` removes combinations. `include` either adds fields to an existing combination or adds a new one. Jobs run at the same time when there are enough free runners, so you usually wait for the slowest one instead of the total.

Then mention the default that catches people: `fail-fast` is on, so one failing job cancels the rest.

## A complete workflow

It needs a `package-lock.json` and npm scripts called `test` and `coverage`.

```yaml
name: test
on: [pull_request]

jobs:
  test:
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
        node: [24, 26]
        exclude:
          - os: windows-latest
            node: 24
        include:
          - os: ubuntu-latest
            node: 26
            coverage: true
          - os: macos-latest
            node: 26
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: ${{ matrix.node }}
          cache: npm
      - run: npm ci
      - run: npm test
      - if: ${{ matrix.coverage }}
        run: npm run coverage
```

## The jobs it creates

| Combination | Result | Why |
|---|---|---|
| ubuntu, 24 | Runs | From the matrix |
| ubuntu, 26 | Runs, with coverage | From the matrix, and the first `include` adds `coverage: true` |
| windows, 24 | Doesn't run | Removed by `exclude` |
| windows, 26 | Runs | From the matrix |
| macos, 26 | Runs | Added by the second `include` |

Two values times two values gives four combinations. Take one away, add one, and you have four jobs.

The rule for `include`: if an entry fits an existing combination without changing any of its original values, its extra fields are added there. If it doesn't fit any, it becomes a new job. That's why the first entry didn't create a duplicate and the second created a macOS job.

## Time and cost

If each job takes about six minutes, running four in sequence takes 24. In parallel you wait about six, if enough runners are free. You still use all 24 runner minutes. On private repositories Windows and macOS minutes cost more than Linux ones, so test every version on Linux and only the newest on the others, as this workflow does.

## Settings worth knowing

**`fail-fast: false`** lets every job finish. With the default, a flaky Windows test can cancel the Linux job that would have shown you the real bug. Leave the default on when you only need to know whether everything passed and want to save minutes.

**`max-parallel`** limits how many run at once, for example when they share a test database.

**One required check.** Each matrix job has its own check name, such as `test (ubuntu-latest, 24)`. If branch protection lists those names, changing the matrix breaks it. Add one job that depends on all of them and require only that:

```yaml
  tests-passed:
    if: ${{ always() }}
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: test "${{ needs.test.result }}" = "success"
```

The `always()` matters. Without it, this job is skipped when a test fails, and GitHub counts a skipped required check as passing.

## A matrix built at run time

The list can come from an earlier job, which is useful in a monorepo where you only test the packages that changed:

```yaml
    strategy:
      matrix:
        package: ${{ fromJSON(needs.detect.outputs.packages) }}
```

A matrix with no values is an error, so guard against an empty list with an `if` on the job, such as `if: needs.detect.outputs.packages != '[]'`. That comparison is on text, so have the first job print compact JSON, as `jq -c` does. GitHub checks the `if` before expanding the matrix. The job also needs `needs: detect`. A matrix can also create at most 256 jobs per workflow run.

## Why interviewers ask this

It's a small feature that shows whether you've run CI for a real project. The syntax is in the docs. Knowing about cancelled jobs, minute costs and required checks comes from having been bitten.

## Follow-ups to expect

**How do you let one combination fail without failing the run?** Set `continue-on-error: ${{ matrix.experimental || false }}` and add `experimental: true` to that entry with `include`. It's useful for testing against a prerelease version.

**How do you avoid repeating this in 30 repositories?** Put the job in a [reusable workflow](/questions/github-actions-reusable-workflows-explained) and pass the versions as inputs.

**Would you use a matrix for deployments?** For several regions, sometimes. Set `max-parallel: 1` and keep `fail-fast` on, so a bad release stops at the first region that fails. If one region should always go first, give it its own job and have the matrix depend on it.

## The common wrong answer

"It lets you test several versions." True, and it leaves out everything that affects your day: they run in parallel, one failure cancels the rest by default, and every extra value multiplies the bill.
