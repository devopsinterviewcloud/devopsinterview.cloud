---
title: SBOM Example: Generate and Read a Container Inventory
description: Generate an SBOM for a real container image with Syft, read what's in it, scan it with Grype, and see why 98 components doesn't mean 98 dependencies.
date: 2026-10-22
updated: 2026-12-17
keywords: sbom example, software bill of materials, sbom explained, syft sbom, cyclonedx example, software supply chain security, devsecops interview questions
category: compliance
youtube: dxJL91-yJBg
---

A software bill of materials (SBOM) is a machine-readable list of what's inside a piece of software: each component, its version and usually its license. It's easier to understand by making one, so here is a real one for a small container image.

## The answer interviewers want

An SBOM answers "what exactly did we ship?" You generate it in CI from the finished image, store it next to that image, and query it when a new vulnerability comes out. SPDX and CycloneDX are the two common formats.

Having one doesn't make anything safer. It saves you the hours of working out which of your 200 images contain the bad version of a library.

## Make one

```bash
syft alpine:3.22 -o cyclonedx-json=sbom.json
jq '[.components[].type] | group_by(.) | map({(.[0]): length}) | add' sbom.json
```

We ran this on 17 December 2026 with Syft 1.58.0:

```json
{
  "file": 81,
  "library": 16,
  "operating-system": 1
}
```

That's the first lesson. The SBOM has 98 components, but only 16 are packages. The rest are individual files and the operating system entry. Reporting "98 packages" would be wrong by a factor of six.

Here's one component, shortened:

```json
{
  "type": "library",
  "name": "busybox",
  "version": "1.37.0-r20",
  "licenses": [{ "license": { "id": "GPL-2.0-only" } }],
  "purl": "pkg:apk/alpine/busybox@1.37.0-r20?arch=x86_64&distro=alpine-3.22.8"
}
```

The `purl` (package URL) is the part other tools rely on. It says which ecosystem the package came from, so a scanner knows that this is Alpine's build of busybox, with Alpine's patches, and not the upstream one.

## Use it

Scan the SBOM without pulling the image again:

```bash
grype sbom:sbom.json
```

| Package | Installed | Finding | Severity | Fixed in |
|---|---|---|---|---|
| busybox | 1.37.0-r20 | CVE-2026-140044 | High | 1.37.0-r21 |
| libcrypto3, libssl3 | 3.5.9-r0 | CVE-2026-124709 | High | 3.5.9-r2 |
| libcrypto3, libssl3 | 3.5.9-r0 | CVE-2026-84785 | Medium | 3.5.10-r0 |

These are some of the results from that day. Run it again and the list will be different even though the image hasn't changed, because new vulnerabilities get published against old packages. That's why you keep the SBOM and scan it on a schedule instead of once at build time.

When the next big one lands, the question becomes a query:

```bash
jq -r '.components[] | select(.name == "libssl3") | "\(.name) \(.version)"' sbom.json
```

## Where it goes in the pipeline

1. Build the image and push it under a candidate tag.
2. Generate the SBOM from the image digest, not the source repository, so it includes the base image.
3. Attach it to the image as a signed attestation, for example with `cosign attest --type cyclonedx`.
4. Scan it, and release that same digest only if it passes your policy.
5. Keep it for as long as that version is in use anywhere, and scan it again on a schedule.

## What an SBOM misses

- **Code copied into your source tree.** A vendored C library has no package metadata, so most tools won't list it.
- **Whether you're affected.** An SBOM lists the component. It doesn't say whether your code ever reaches the vulnerable part of it. VEX documents exist to record that decision.
- **What happened during the build.** A compromised build server can produce a perfectly accurate SBOM of a tampered image. Provenance from a builder you trust, checked against a policy before you deploy, covers part of that. See [signed container images](/questions/signed-container-images-verify-before-deploy).

## Do you have to have one?

It depends on who you sell to. US federal buyers can ask for one, and large customers increasingly do. The EU Cyber Resilience Act will require manufacturers of products with digital elements to draw one up covering at least their top-level dependencies, with its main obligations applying from December 2027. Check with whoever owns compliance before you tell anyone it's mandatory.

## Why interviewers ask this

They want to know if you've used one. Someone who has will talk about finding an affected image quickly, or about the noise in the output. Someone who hasn't will give the definition and stop.

## Follow-ups to expect

**SPDX or CycloneDX?** Either works, and most tools read both. Use whichever your customer or scanner asks for.

**Who looks at it?** Mostly machines. People look when there's an incident or an audit.

**Why do attackers go after dependencies in the first place?** One compromised package reaches everyone who installs it, and it arrives through a channel they already trust. [Dependency confusion](/questions/dependency-confusion-attack-how-it-works-and-prevention) is one example.

## The common wrong answer

"It's a document for the auditors." If it's only produced when somebody asks, it describes whatever was running that day, and it won't help the morning a new vulnerability is announced.
