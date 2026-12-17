---
title: API Gateway vs Service Mesh: When to Use Which
description: Follow one request through an API gateway and a service mesh, see what each one handles, and decide when you need a gateway, a mesh, both or neither.
date: 2026-10-22
updated: 2026-12-17
keywords: api gateway vs service mesh, service mesh vs api gateway, do i need a service mesh, north-south vs east-west traffic, microservices interview questions
category: networking
youtube: rsOeh0KnRD8
---

An API gateway manages requests coming in from clients. A service mesh manages calls between your own services. Many systems run a gateway and no mesh, some run both, and a small system may need neither.

## The answer interviewers want

The gateway sits at the edge and deals with callers you don't control: who they are, how much they may call, and which backend should answer. This is often called north-south traffic. Kong and AWS API Gateway are examples.

The mesh sits between services you do control. It can give calls between services in the mesh mutual TLS, metrics, retries and timeouts without changing the application code. How much you get depends on the setup: in Istio's ambient mode, retries and other HTTP features need an extra waypoint proxy. This is east-west traffic. Istio and Linkerd are examples.

Their features overlap. Istio's ingress gateway can terminate TLS, check JWTs and rate-limit traffic from outside. What it isn't built for is managing an API as a product, with developer keys, usage plans, quotas per customer and a portal. Equally, you can put a gateway in front of internal APIs, but it only sees the calls that go through it.

## One request, hop by hop

A mobile app places an order. The request goes to `orders`, which calls `payments`.

| Hop | Question to answer | Handled by |
|---|---|---|
| App to the edge | Is this token valid? Has this client used up its quota? | Gateway |
| Edge to `orders` | Which version of the API is this, and which service owns the path? | Gateway |
| `orders` to `payments` | Is the caller really `orders`? Is the connection encrypted? | Mesh |
| `payments` is slow | Time out, and retry only if it's safe | Mesh, with limits set by the service owner |
| Anywhere | Is this user allowed to refund this order? | The application. Neither tool knows your business rules |

The fourth row is where people get hurt. If the gateway, the mesh and the client library each make three attempts, one request can become 27 calls to a service that's already struggling. Pick one layer to own retries, and never retry a payment automatically unless it's idempotent.

## Which one do you need?

| Situation | Reasonable choice |
|---|---|
| Three services, one public API | A gateway or a plain ingress. Skip the mesh |
| Partners call your API with keys and quotas | A gateway |
| A requirement that all internal traffic is encrypted and authenticated | A mesh, or a CNI that covers the requirement, or TLS in the applications |
| Dozens of services in several languages, and nobody can say where latency comes from | A mesh starts to earn its cost |
| Both of the last two, plus external developers | Both |

There's no magic number of services. The real test is whether the things a mesh does for you are already costing more than running one would.

## What a mesh costs

It adds proxies to the request path, either a sidecar per pod or, in Istio's ambient mode, shared node proxies plus optional waypoints. That means more CPU and memory, a little latency on each hop, another control plane to upgrade, and one more place to look at 3am. If nobody can name the encryption, access, traffic or metrics need it would meet, that's a bad trade. [Do you actually need Istio?](/questions/service-mesh-explained-do-you-actually-need-istio) goes further into that decision.

## Why interviewers ask this

They want to know if you can place a tool by the traffic it handles, and if you'd turn one down. Saying "not yet, and here's what would change my mind" is usually a stronger answer than drawing both boxes.

## Follow-ups to expect

**Can the mesh's ingress replace the gateway?** If outside callers only need TLS, routing and token checks, often yes. If you need API keys, plans and a portal, keep a gateway.

**Where does the Kubernetes Gateway API fit?** It's a standard way to configure routing, not a product. Gateways and meshes can both implement it. See [Ingress vs Gateway API](/questions/kubernetes-ingress-vs-gateway-api-what-changed).

**Does mTLS in the mesh mean we can drop authentication at the edge?** No. It proves which service is calling, not which user is behind the request.

**How would you introduce a mesh?** One namespace at a time, with mTLS in permissive mode first so that services outside the mesh can still connect, then strict for each service once its metrics show every client using mTLS.

## The common wrong answer

Choosing one and defending it as the modern option. The two answer different questions, so the useful reply starts by asking which traffic has the problem.
