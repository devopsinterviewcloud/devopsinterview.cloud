---
title: Multi-Stage Docker Builds: Smaller, Safer Images
description: One Go service measured before and after a multi-stage build, 995 MB to 5.86 MB, plus what scratch leaves out and how to choose the runtime image.
date: 2026-10-22
updated: 2026-12-17
keywords: docker multi-stage build, multi-stage docker builds, reduce docker image size, docker from scratch image, dockerfile best practices, docker interview questions
category: docker
youtube: L0uRVOFqREA
---

A multi-stage build compiles your app in one image and ships it in another. The compiler, package manager and source stay behind. For the small Go service below, that took the image from 995 MB to 5.86 MB.

## The answer interviewers want

A Dockerfile can have more than one `FROM`. Each starts a new stage with its own filesystem. You build in a stage that has every tool you need, then start again from a small base and use `COPY --from` to bring over only the result. The last stage is the image you ship.

Size is half of the reason. The other half is that build tools are software you'd otherwise have to patch in production. An image with no compiler, package manager or shell gives a scanner less to report and an attacker less to use.

## A measured example

```dockerfile
FROM golang:1.27 AS build
WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /app .

FROM scratch
COPY --from=build /app /app
USER 65532:65532
ENTRYPOINT ["/app"]
```

We built a hello-world HTTP server this way on 17 December 2026 and measured each stage:

| Image | Size |
|---|---|
| `golang:1.27` base | 904 MB |
| Build stage, with source and build cache | 995 MB |
| Final image from `scratch` | 5.86 MB |

Your numbers will differ. An interpreted app shrinks much less, because the runtime has to ship too. (A project with dependencies also copies `go.sum` next to `go.mod`.)

Two details do the work here. `CGO_ENABLED=0` makes a static binary, which matters because `scratch` has no C library to link against. Copying `go.mod` before the rest of the source keeps the dependency layer cached until your dependencies change.

## What `scratch` leaves out

`scratch` is an empty filesystem, so everything you forgot is missing:

- **CA certificates.** HTTPS calls to public sites fail with `certificate signed by unknown authority`, because the image has no root certificates to check against.
- **Time zone data.** `time.LoadLocation("Europe/London")` fails unless you copy the zone files in or embed Go's `time/tzdata` package.
- **A shell.** `docker exec ... sh` won't work, so plan to debug with `docker debug`, an ephemeral container in Kubernetes, or a separate debug build.
- **User names.** Use a numeric `USER`, as above.

A distroless static image includes certificates and time zone data, runs as a non-root user if you pick the `:nonroot` tag, and costs a couple of megabytes. For most services that's the better default. [Alpine vs distroless vs scratch](/questions/alpine-vs-distroless-vs-scratch-base-image-showdown) compares them in detail.

## The same idea for a frontend

```dockerfile
FROM node:24 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine
COPY --from=build /app/dist /usr/share/nginx/html
```

Node and npm build the files, and nginx serves them. A Node server would use a slim Node image as its last stage instead, with only production dependencies installed.

## Why interviewers ask this

Most people can write a Dockerfile that works. This shows whether you think about what's in the image after it works: how long a new node takes to pull it, and how many packages you're responsible for patching.

## Follow-ups to expect

**Why not just delete the build tools in a later step?** The earlier layer still contains them, so the image doesn't get smaller. A new stage starts without those layers.

**Is everything in the build stage private?** It isn't in the final image, but it can be in the build cache, and a cache pushed with `mode=max` includes those layers for anyone who can pull it. Pass credentials with a [secret mount](/questions/docker-build-secrets-don-t-leak-credentials), not a build argument.

**How do you build only one stage?** `docker build --target build .` stops there, which is useful for running tests in CI with the full toolchain.

**Does a smaller image mean fewer vulnerabilities?** Fewer packages usually means fewer findings. Your own dependencies come along in the binary, though, so keep scanning.

## The common wrong answer

"Use Alpine." A smaller base helps, but if the compiler is still in the image you've made a smaller version of the same problem.
