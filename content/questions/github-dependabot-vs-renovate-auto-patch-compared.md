---
title: Renovate vs Dependabot: Grouping, Updates and CI
description: Renovate vs Dependabot with a working config for each: group minor updates, keep majors separate, set a weekly schedule, and decide which one fits your repos.
date: 2026-10-22
updated: 2026-12-17
keywords: renovate vs dependabot, dependabot vs renovate, dependabot grouping, renovate config example, dependabot groups, devsecops interview questions
category: devsecops
youtube: ztT7Xgk4Bhg
---

On GitHub with a handful of repositories, start with Dependabot, because it's already there. Choose Renovate when you need the same rules across many repositories, finer control over grouping, or support for another Git host. Either one fails the same way: too many pull requests, and people stop reading them.

## The answer interviewers want

Both open pull requests when a dependency has a newer version. What matters is how many they open, how they're grouped, and whether your tests are good enough to trust the result.

So the answer starts with a policy, and the tool comes second. A sensible one: group minor and patch updates into one weekly pull request, keep major versions separate because they need a person, and let security fixes arrive whenever they're published.

## The same policy in both tools

**Dependabot**, in `.github/dependabot.yml`:

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: "/"
    schedule:
      interval: weekly
      day: monday
    groups:
      minor-and-patch:
        update-types: ["minor", "patch"]
```

Major updates aren't in the group, so each still gets its own pull request. Version updates are capped at five open pull requests per ecosystem entry unless you raise `open-pull-requests-limit`. Security updates are switched on separately, in the repository settings.

**Renovate**, in `renovate.json`:

```json
{
  "$schema": "https://docs.renovatebot.com/renovate-schema.json",
  "extends": ["config:recommended"],
  "ignorePresets": ["group:monorepos", "group:recommended"],
  "enabledManagers": ["npm"],
  "schedule": ["before 9am on monday"],
  "packageRules": [
    {
      "matchUpdateTypes": ["minor", "patch"],
      "groupName": "minor and patch"
    }
  ]
}
```

`ignorePresets` switches off the grouping Renovate does for related packages, so each major update gets its own pull request, as with Dependabot. Many teams leave that grouping on. The schedule is a window in which Renovate may open pull requests, in UTC unless you set a time zone, and the bot still has to run during it. On GitHub it can also raise fixes for known vulnerabilities outside the schedule, as long as Dependabot alerts are enabled and the app may read them.

## Side by side

| | Dependabot | Renovate |
|---|---|---|
| Where it runs | Built into GitHub | Hosted app, or self-hosted on GitHub, GitLab, Bitbucket, Azure DevOps and others |
| Setup | Short YAML file per repository | JSON config, with more to learn |
| Shared rules for many repositories | Copy the file to each one | Presets that every repository extends |
| Grouping | By name pattern, dependency type or update type | The same, plus most other attributes |
| Merging by itself | Needs a workflow or GitHub auto-merge | Built in with `automerge` |
| Overview of what's waiting | The list of pull requests | A dashboard issue with pending and held updates |

## The arithmetic that decides it

Take 20 services with one npm project each. With defaults and no grouping, Dependabot can have five version updates open in each, which is 100 pull requests. At ten minutes each to read, test and merge, that's over 16 hours.

Group minor and patch updates and it's closer to 20 pull requests plus the majors. That's a change of policy, and it works in either tool.

## When to merge automatically

Patch updates to development dependencies are the usual place to start, once the test suite would really catch a break. Add a waiting period of a few days for new releases, because many malicious packages are found and pulled within days, though some last much longer. Renovate calls this `minimumReleaseAge` and Dependabot calls it `cooldown`. Dependabot's security updates skip the wait.

Don't merge major versions automatically, or anything your tests never exercise.

## Why interviewers ask this

They're listening for whether you've lived with one of these for a year. People who have talk about noise, grouping and merge rate. People who haven't compare feature lists.

## Follow-ups to expect

**How would you know it's working?** Measure how old your open update pull requests are and how long a security fix takes to reach production. The number opened tells you nothing.

**A grouped pull request fails CI. Now what?** Find the package that broke it, exclude it from the group or pin it, and let the rest through. This is the real cost of big groups, and a reason not to put everything into one.

**Does this replace a vulnerability scanner?** No. It updates what your manifests declare. It doesn't look at operating system packages in your images. See [Trivy vs Grype vs Snyk](/questions/trivy-vs-grype-vs-snyk-which-scanner-wins).

## The common wrong answer

"Renovate, because it's more configurable." That's a reason to consider it. If nobody merges what it opens, the best-configured bot in the company has patched nothing.
