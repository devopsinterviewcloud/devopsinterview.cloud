---
title: Docker Interview Questions and Troubleshooting Practice
heading: Docker interview questions and troubleshooting practice
description: Practise a real Docker networking failure with the actual error messages, check your answer against a rubric, then work through 22 answered Docker questions in order.
date: 2026-12-17
keywords: docker interview questions, docker interview questions and answers, docker troubleshooting questions, docker scenario based interview questions, docker networking interview questions
---

Docker rounds usually start with something that doesn't work. Try the exercise below before you read the answers, then use the question list to fill the gaps it shows you.

## Exercise: the container can't reach its host

> An API runs on a Linux server, on port 18080. From the server itself, `curl http://localhost:18080` works. A teammate has moved a client of that API into a container on the same server, and now it can't connect. They've tried three things and got three errors. What does each one tell you, and how would you fix it?

These are the messages from a run we did with Docker 28 on Linux:

```text
# 1. the address that worked before
$ docker run --rm alpine:3.22 wget -qO- -T 3 http://localhost:18080
wget: can't connect to remote host: Connection refused

# 2. the name that works on their laptop
$ docker run --rm alpine:3.22 wget -qO- -T 3 http://host.docker.internal:18080
wget: bad address 'host.docker.internal:18080'

# 3. the same name, mapped by hand
$ docker run --rm --add-host=host.docker.internal:host-gateway \
    alpine:3.22 wget -qO- -T 3 http://host.docker.internal:18080
wget: can't connect to remote host (172.17.0.1): Connection refused
```

And on the server:

```text
$ ss -ltn | grep 18080
LISTEN 0      5          127.0.0.1:18080      0.0.0.0:*
```

Say your answer out loud, then compare.

### What a good answer covers

1. **Error 1 is about namespaces.** Inside the container, `localhost` is the container. Nothing is listening there, so the connection is refused straight away.
2. **Error 2 is a name that doesn't resolve.** `host.docker.internal` works by default on Docker Desktop. On Docker Engine for Linux you have to add it.
3. **Error 3 is progress.** The name now resolves to 172.17.0.1, the host's address on the default bridge, and the host answered. It refused because nothing is listening on *that* address.
4. **The `ss` line explains it.** The API is bound to 127.0.0.1, which only the host itself can reach.
5. **The fix.** Bind the API to an address the container can reach, keep the `--add-host` mapping, and try again. With the API on 172.17.0.1, the third command returned the page.
6. **The risk.** Binding to 0.0.0.0 also works, and puts the API on every network interface. Say that you'd check the firewall first.

### How it's usually marked

| Level | What the interviewer hears |
|---|---|
| Weak | "Use `--network host`", with no explanation of the three errors |
| Good | Explains why `localhost` fails and knows the `--add-host` flag |
| Strong | Reads the second "refused" as a different problem from the first, checks the bind address, and raises the exposure risk |

**Likely follow-up:** "What if it had timed out instead of being refused?" A refusal means something answered. A timeout means nothing did. A firewall dropping the packet is the usual cause, so you'd look at the host's firewall rules next, then the routing.

## Build an image

Start here if your Dockerfiles work but you've never looked inside the result.

- [Multi-stage builds](/questions/multi-stage-builds-shrink-and-secure-your-images): one service measured before and after, 995 MB to 5.86 MB
- [Alpine vs distroless vs scratch](/questions/alpine-vs-distroless-vs-scratch-base-image-showdown): choosing the image you ship on
- [ENTRYPOINT vs CMD](/questions/entrypoint-vs-cmd-the-difference-that-bites): what runs when someone adds arguments
- [Build secrets](/questions/docker-build-secrets-don-t-leak-credentials): watch a token leak through `ARG`, then fix it
- [BuildKit vs the legacy builder](/questions/buildkit-vs-legacy-builder-10x-faster-docker-builds): what changed and why builds got faster
- [Parallel stages in BuildKit](/questions/docker-buildkit-faster-builds-with-parallel-stages): shortening a slow build

## Run containers safely

- [Volumes vs bind mounts](/questions/docker-volumes-vs-bind-mounts-when-to-use-each): where data lives when the container goes
- [Docker Compose](/questions/docker-compose-multi-container-apps-made-easy): running several containers as one app
- [Why one container isn't enough](/questions/why-your-app-needs-more-than-one-container): splitting an app sensibly
- [Healthchecks](/questions/docker-healthcheck-catch-dead-containers-early): when "running" doesn't mean working
- [Running as non-root](/questions/docker-run-as-non-root-stop-this-bad-practice): the one-line change people skip
- [Rootless Docker](/questions/rootless-docker-run-containers-without-root): taking root away from the daemon as well
- [The Docker socket](/questions/docker-socket-exposed-why-that-s-dangerous): why mounting it hands over the host
- [Secrets vs environment variables](/questions/docker-secrets-vs-env-vars-stop-leaking-credentials): credentials at runtime
- [Image hardening checklist](/questions/docker-image-hardening-security-checklist): what to check before production
- [Docker vs Podman vs containerd](/questions/docker-vs-podman-vs-containerd-container-runtimes): which tool does which job

## Fix what's broken

- [A container that won't start](/questions/docker-container-won-t-start-5-debug-steps): logs, exit code, then a shell
- [Network modes](/questions/docker-networking-bridge-host-none-overlay): bridge, host, none and overlay, with three traps
- [Container can't reach the host](/questions/docker-networking-issues-container-can-t-reach-host): the exercise above in more detail
- [Disk full](/questions/docker-disk-full-clean-up-images-volumes-layers): what's safe to delete
- [Missing logs](/questions/docker-logs-missing-fix-container-log-rotation): log rotation and where the lines went
- [An image with 500 CVEs](/questions/docker-image-has-500-cves-fix-your-base-image): where to start

## What to practise next

Once containers on one host feel comfortable, interviews move on to running them on many. Read [a sample Kubernetes answer](/samples/container-orchestration-journey) to see how deep a senior question goes, or work through [25 Kubernetes interview questions](/blog/kubernetes-interview-questions-2026).
