---
title: Docker Build Secrets: Using BuildKit Secret Mounts
description: See a token leak through a Docker build ARG, fix it with a BuildKit secret mount, then check the image history and every layer to prove it's gone.
date: 2026-10-22
updated: 2026-12-17
keywords: docker build secrets, buildkit secrets, docker mount type secret, docker build arg secret, docker build credentials leak, docker interview questions
category: docker
youtube: uoRIYXL6NoQ
---

To use a token during `docker build` without leaving it in the image, mount it with `RUN --mount=type=secret`. Build arguments, environment variables and copied files all leave a trace that anyone who can pull the image can read.

## The answer interviewers want

An image is a stack of layers plus a record of how each was made. Whatever is on disk at the end of a step stays in that layer, even if a later step deletes it. Build arguments used by a `RUN` step are written into the history.

A BuildKit secret mount avoids both. The secret appears as a file for the length of one `RUN` instruction and is never written to a layer. Use it in a build stage, then copy only the finished artifact into a clean final stage.

## The leak, in three lines

```dockerfile
FROM alpine:3.22
ARG API_TOKEN
RUN echo "$API_TOKEN" | wc -c > /token-length.txt
```

This never saves the token to a file. Build it with a dummy value and look at the history:

```bash
docker build --build-arg API_TOKEN=dummy-token-123 -t arg-demo .
docker history --no-trunc arg-demo
# |1 API_TOKEN=dummy-token-123 /bin/sh -c echo "$API_TOKEN" | wc -c > /token-length.txt
```

There it is in plain text, for anyone with the image.

## The fix

```dockerfile
# syntax=docker/dockerfile:1
FROM alpine:3.22
RUN --mount=type=secret,id=api_token wc -c < /run/secrets/api_token > /token-length.txt
```

```bash
docker build --secret id=api_token,src=token.txt -t secret-demo .
```

The step reads the file at `/run/secrets/api_token`, the default path for that id. We ran both builds on 17 December 2026. The ARG image had the token in its history and its image config. The secret-mount image had no match in the history or in any layer, and its `/token-length.txt` held 16, so the step really did read the token (15 characters and a newline).

A more typical case is a private npm registry:

```dockerfile
# syntax=docker/dockerfile:1
FROM node:24 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc,required=true npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine
COPY --from=build /app/dist /usr/share/nginx/html
```

Build it with `docker build --secret id=npmrc,src=$HOME/.npmrc .`, and list `.npmrc` in `.dockerignore`. If a copy with a token sits in the project folder, `COPY . .` puts it in the build stage and undoes the work.

For private Git repositories over SSH, `--mount=type=ssh` does the same job with your SSH agent.

## Check that the secret isn't in the image

Search the history and every layer for the dummy token, in both images:

```bash
check() {
  docker history --no-trunc "$1" | grep dummy-token-123
  dir=$(mktemp -d)
  docker save "$1" | tar -x -C "$dir"
  find "$dir" -type f -exec sh -c \
    'gzip -dcf "$1" | grep -aq dummy-token-123 && echo "found in $1"' _ {} \;
}

check arg-demo      # finds the token, so the check works
check secret-demo   # prints nothing
```

This looks for one known string. It can't read layers compressed with zstd, and it doesn't cover build logs or the provenance published next to an image, so check those separately.

## What each approach leaves behind

| Approach | What remains |
|---|---|
| `ARG` | The value, in the history when a `RUN` step uses it, and possibly in build provenance |
| `ENV` | The value, in the image config and in every container started from it |
| `COPY`, then `rm` in a later step | The whole file, in the earlier layer |
| `ARG` in an earlier stage only | Nothing in a final image that only copies clean files from that stage, but the value can stay in the build cache and provenance |
| Secret mount | Nothing, unless your command prints it or writes it to a file |

That last exception matters. `npm config set` or `git clone https://user:token@...` can write the token to disk on their own, and then it's in the layer again.

## Why interviewers ask this

It checks whether you know what a layer is. If you do, you can work out on the spot why deleting the file doesn't help.

## Follow-ups to expect

**The build fails with an error about `--mount` or `--secret`. Why?** The builder isn't BuildKit. Docker Engine on Linux has used it by default since version 23.0, but a machine without the buildx component falls back to the old builder. Fix the builder. Don't go back to `ARG`.

**A token already went out in an image. What now?** Revoke it first. Rebuilding or deleting the tag doesn't help anyone who already pulled it.

**How does CI pass the secret?** From the CI system's secret store to `--secret id=...,env=VAR`, which reads an environment variable on the runner without writing a file.

**What about secrets the app needs at runtime?** They don't belong in the build at all. See [Docker secrets vs environment variables](/questions/docker-secrets-vs-env-vars-stop-leaking-credentials).

## The common wrong answer

"Copy it in, use it, then delete it in the next step." The delete only hides the file in the final view. The layer that added it still ships with the image.
