---
title: Docker Network Modes: Bridge, Host, None, Overlay
description: What each Docker network mode does, why -p does nothing in host mode, why names don't resolve on the default bridge, and which mode to choose.
date: 2026-10-22
updated: 2026-12-17
keywords: docker network modes, docker bridge vs host, docker networking modes, docker overlay network, docker network host port mapping, docker interview questions
category: docker
youtube: 9hfSLPZY8QI
---

Use a bridge network you created yourself unless you have a reason not to. Host mode is for measured network bottlenecks and monitoring agents, none is for jobs that must not touch the network, and overlay connects containers on different hosts. The modes are easy to list. What gets asked is what breaks in each one.

## The answer interviewers want

**Bridge** is the default. Each container gets its own network namespace, a virtual interface and a private IP. Traffic leaves the host through NAT, and you publish ports with `-p`.

**Host** skips the separate namespace. On Linux the container uses the host's network stack directly, so there's no NAT and no port mapping. You gain a little performance and lose isolation. Two containers can't both listen on port 80 of the same address.

**None** gives the container a loopback interface and nothing else.

**Overlay** puts containers on several Docker hosts onto one network. It's what Swarm services use.

Docker also has macvlan and ipvlan, which put containers directly on your physical network. They come up less often.

## Side by side

| | bridge | host | none | overlay |
|---|---|---|---|---|
| Network namespace | Its own | The host's | Its own, loopback only | Its own, on a network that spans hosts |
| Container IP | From the bridge subnet (172.17.0.0/16 on the default bridge) | The host's addresses | None | From the overlay subnet |
| Reached from outside by | Ports published with `-p` | The host's ports directly (`-p` is ignored) | Nothing | Ports published through the Swarm routing mesh, or directly on each node with `mode=host` |
| DNS by container name | Only on user-defined bridge networks | Not applicable | Not applicable | Yes, by service name, or container name on an attachable overlay |
| Typical use | Most single-host apps | Measured network bottlenecks, host monitoring agents | Jobs that must not touch the network | Swarm services across hosts |

## Trap 1: `-p` does nothing in host mode

```bash
docker run -d --network host -p 8080:80 nginx
# WARNING: Published ports are discarded when using host network mode
```

The container starts. `curl localhost:8080` fails, because nothing is listening there. `curl localhost:80` works, because nginx bound port 80 on the host itself. In a pipeline log that warning is easy to miss, and the container looks dead when it's fine.

## Trap 2: names don't resolve on the default bridge

Containers on the default `bridge` network can't find each other by name. Containers on a network you create can. Docker Compose creates one for each project, which is why names work there and then fail when someone runs the same containers by hand:

```bash
docker network create app-net
docker run -d --name db --network app-net -e POSTGRES_PASSWORD=example postgres:16

# a few seconds later
docker run --rm --network app-net postgres:16 pg_isready -h db
# db:5432 - accepting connections

docker run --rm postgres:16 pg_isready -h db
# db:5432 - no response   (default bridge: the name doesn't resolve)
```

## Trap 3: published ports can bypass your firewall

`-p 8080:80` listens on every interface, and Docker's own firewall rules can bypass UFW, so the port can be reachable from outside even when UFW says it's closed. Bind to localhost with `-p 127.0.0.1:8080:80` when only a local reverse proxy needs it. (Before Docker 28, other machines on the same local network could still reach such a port.) With Docker's default iptables backend, put your own filtering rules in the `DOCKER-USER` chain.

If the problem is the other direction, a container that can't reach something on its host, see [container can't reach the host](/questions/docker-networking-issues-container-can-t-reach-host).

## Why interviewers ask this

Reciting four names takes a minute of study. Explaining why a container in host mode ignores its port flag means you understand that the port mapping was NAT all along, and that host mode has none.

## Follow-ups to expect

**When would you actually use host mode in production?** When you've measured overhead from NAT on a busy proxy, or for an agent that has to see the host's own interfaces. You accept port conflicts and less isolation in return.

**Is there a security cost to host mode?** Yes. A compromised container can reach services listening only on the host's localhost, which bridge mode keeps out of reach.

**How does this relate to Kubernetes?** Kubernetes doesn't use these modes. Each pod gets an IP from a CNI plugin, which solves the same cross-host problem as overlay in its own way. The nearest equivalent to host mode is `hostNetwork: true` on a pod.

**When does none make sense?** A job that reads a mounted file, transforms it and writes the result. If it's ever compromised, it has no network of its own to send data out on. Mounting the Docker socket into it would undo that.

## The common wrong answer

Listing all four correctly and stopping there, or saying "host is faster" without saying what was removed to make it faster. Follow that with "so what happens to `-p`?" and a memorised answer runs out.
