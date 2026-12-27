---
title: HPA vs VPA in Kubernetes: When to Use Each
description: HPA adds pods, VPA resizes them. See when each fits, what happens when both act on CPU, and a safe recommendation-only VPA example for interviews.
date: 2026-10-22
updated: 2026-12-27
keywords: hpa vs vpa, vpa vs hpa kubernetes, horizontal pod autoscaler vs vertical pod autoscaler, kubernetes autoscaling interview questions, can you use hpa and vpa together
category: kubernetes
youtube: 6FXU0u6rgvo
---

HPA changes how many pods you run. VPA changes how much CPU and memory each pod asks for. Use HPA when the app can run as several copies and load goes up and down; use VPA when it can't, or when nobody knows what the right requests are. The part interviewers push on is what happens when both watch the same metric.

## The answer interviewers want

`HPA` (Horizontal Pod Autoscaler) adds or removes replicas of the same pod spec to keep a metric near its target. CPU and memory are the common ones, but it can also use custom or external metrics such as requests per second or queue length.

`VPA` (Vertical Pod Autoscaler) watches real usage over time and works out better resource `requests` for each container, scaling `limits` in proportion by default. It never changes the replica count.

Applying a VPA change has a cost. In `Recreate` mode, VPA evicts pods so they come back with the new requests. `InPlaceOrRecreate`, stable since VPA 1.6, resizes the running pod where it can and falls back to eviction where it can't. Older examples use `Auto`, which is now deprecated, so name one of those two instead. HPA leaves the pods it keeps alone: it adds some on the way up and removes some on the way down.

## Side by side

| | HPA | VPA |
|---|---|---|
| What it changes | Number of replicas | CPU and memory requests, and limits in proportion |
| What it reacts to | A metric compared with a target you set | Usage history for each container |
| Ships with Kubernetes | Yes, but CPU and memory need a metrics source such as metrics-server | No, you install it, or the platform offers it (GKE does) |
| Effect on running pods | None on the pods it keeps | Evicts them, or resizes them in place |
| Good fit | Stateless services with changing load | Single-instance apps, and workloads nobody has sized |
| Doesn't help when | The app can't run as more than one copy | One pod already needs more than your largest node |

One trap in the first column: a CPU utilization target is a percentage of the *request*. If a container has no CPU request, and none is set for the pod as a whole, HPA can't work out the percentage and won't scale on it.

## What goes wrong when both act on CPU

Take a service using 2,000m of CPU in total, with a request of 500m per pod and an HPA target of 70%.

1. HPA wants each pod at 350m (70% of 500m). 2,000 / 350 rounds up to **6 pods**, each using about 333m.
2. VPA sees pods using 333m against a 500m request and lowers the request to, say, 350m.
3. The HPA target is now 245m per pod. 2,000 / 245 rounds up to **9 pods**, each using about 222m.
4. VPA sees 222m and lowers the request again.

Load never changed, but there are more pods and each one is smaller. It may stop there, because HPA ignores differences within 10% by default, or the next recommendation may set it off again. That's the fight people mean when they say not to combine them.

The usual ways out: let HPA scale on something VPA doesn't touch, such as requests per second. Limit VPA to memory while HPA handles CPU. Or keep VPA in recommendation mode and apply its numbers yourself.

## A safe way to start with VPA

With `updateMode: "Off"`, VPA only records what it would have done. Nothing gets evicted:

```yaml
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata:
  name: api
spec:
  targetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: api
  updatePolicy:
    updateMode: "Off"
```

Let it watch at least one full traffic cycle, then read the recommendation with `kubectl describe vpa api`. The `Target` value is the request it suggests, with a lower and upper bound around it. Put the number in Git, deploy it like any other change, then set your HPA target against the corrected request.

## Why interviewers ask this

They're checking whether you understand the mechanism, not just the acronym. Knowing that HPA's percentage depends on the request, and that VPA changes the request, tells them you've seen why the two can't be configured separately.

## Follow-ups to expect

**What happens during a VPA eviction if the app has one replica?** It's down until the replacement is ready. By default the VPA updater won't evict pods from a workload with fewer than two replicas, so new values only land when the pod is replaced for another reason, such as a rollout. A container restarting inside the same pod keeps the old requests.

**Why not just always use HPA?** Because it assumes more copies are safe and useful. An app that keeps state in memory, a singleton worker or a per-instance license may not be able to use more copies as it's built today. Then a bigger pod is the option you have.

**Neither of them adds nodes. What does?** A node autoscaler. If HPA asks for pods that don't fit, they stay Pending until something like [Karpenter or Cluster Autoscaler](/questions/karpenter-vs-cluster-autoscaler-node-scaling-compared) adds capacity.

**What about resizing a pod without a restart?** Kubernetes can change CPU and memory on a running pod, which is what VPA's in-place mode builds on. [In-place pod resizing](/questions/k8s-in-place-pod-scaling-no-restart-required) has its own limits.

## The common wrong answer

Most candidates define both and stop: HPA adds pods, VPA adjusts resources. Some add "never use them together", which is too strong. They work together fine as long as they don't act on the same signal, and saying why is what makes the answer sound like experience.
