---
title: Docker Image Has 500 CVEs - Fix Your Base Image
description: Why a single FROM line can cause 500 CVEs in a Docker image, which ones to fix first, and how to gate CI without blocking every build.
date: 2026-10-22
updated: 2026-12-27
keywords: docker, devops interview questions, docker image vulnerabilities fix, docker base image best practices, reduce docker image CVEs, docker security interview questions
category: docker
youtube: K__dTTQzZ00
---

A scan comes back with 500 CVEs and nobody touched the application code. This shows up in interviews because it's a quick way to check whether a candidate actually understands where container vulnerabilities come from, or just knows how to run `trivy image` and read the output.

## The answer interviewers want

When nobody touched the code, look at the base image first. That's usually where most of the findings are. Something like `FROM python:3` pulls in hundreds of packages your app never uses. In December 2026 the default `python:3.15` image listed 472 Debian packages, including gcc, git and ImageMagick. The slim version listed 88. You inherit any unpatched CVE in those packages on day one.

So start by splitting the list: which of these have a fix? `trivy image --ignore-unfixed app` shows only those. Rebuild with `docker build --pull --no-cache -t app .` to pick up a patched base, or upgrade the dependency, then scan again. The rest have no patch yet, and some never will, so running `apt-get upgrade` can't clear them.

Then switch the base image to something minimal, such as a slim, distroless or Alpine variant, and the count usually drops to a small fraction of what you started with. If you need a compiler, build in the big image and copy the result into the small one. Alpine uses musl instead of glibc, so test your app on it first. Scan the new image to confirm rather than promising a number.

The part most people miss is when you scan. Scanning only right before deploy means you find out late, after the image is already built and pushed. Scan in CI, on every build, with a tool like Trivy or Docker Scout. Fail the build on high and critical CVEs that have a fix:

```bash
trivy image --scanners vuln --ignore-unfixed --severity HIGH,CRITICAL --exit-code 1 app
```

Without `--exit-code 1`, Trivy exits 0 even when it finds something. If you fail on every critical CVE, one with no patch blocks every release until somebody switches the gate off. Review the serious ones with no fix in a second scan that doesn't block the build. Write down why you accept each one and set a review date. In `.trivyignore`, an entry like `CVE-2026-0000 exp:2027-05-31` stops being ignored after that date.

## Why interviewers ask this

This question separates people who treat container security as a checkbox scan from people who understand supply chain risk. An interviewer wants to know if you think about what's actually in the image, not just whether a scanner ran. They're also checking if you build enforcement into the pipeline instead of relying on someone reading a report after the fact.

## Follow-ups to expect

**Why not just patch the packages in the base image instead of switching?** You can, but you're still carrying packages you don't need. You'll keep re-patching them every release, and packages with no fix stay vulnerable whatever you run. Switching to a minimal base removes those packages once, so you only have to keep the few that are left up to date.

**What if distroless breaks our debugging workflow?** Distroless images have no shell by default. On Kubernetes, `kubectl debug` can add a temporary container with one to the running pod, so production keeps the small image.

**Where exactly in CI should the scan run?** As part of the build stage, right after the image is built and before it's pushed to a registry, so a failing scan blocks the image from ever reaching a place it could get deployed.

**Nothing changed in our image. Why does it have new CVEs this week?** An image is a snapshot, and new CVEs get published for packages already inside it. Rescan the images you're running on a schedule, and rebuild regularly, because a patched base only reaches you when you rebuild.

## The common wrong answer

The common mistake is treating this as purely an application-layer problem: auditing dependencies in `package.json` or `requirements.txt` while ignoring the base image entirely. Candidates will also say "we scan our images" without saying when, or what happens to a finding that has no fix.
