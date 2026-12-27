---
title: Zero-Downtime Kubernetes Upgrade Strategy
description: How to upgrade a production Kubernetes cluster with zero downtime: control plane first, rolling node upgrades, drain and validate.
date: 2026-10-22
updated: 2026-12-27
keywords: scenario, devops interview questions, kubernetes zero downtime upgrade, kubernetes cluster upgrade strategy, k8s rolling upgrade production, kubernetes interview questions advanced
category: scenario
youtube: ZOOK4sWkyYI
---

A cluster upgrade gone wrong is one of the fastest ways to turn a routine maintenance window into an incident. This question comes up constantly because it tests whether you actually understand cluster architecture or just know `kubectl` commands.

## The answer interviewers want

The core idea is rolling upgrades. You never upgrade everything at once.

Before you touch anything, check what the new version removes. Some releases drop old API versions, and a manifest or controller that still uses one breaks after the upgrade. Read the deprecation guide for your target version, then scan your manifests and Helm charts. The API server's `apiserver_requested_deprecated_apis` metric shows deprecated APIs that something has called.

The order matters: control plane first, then worker nodes in batches. A kubelet can't be newer than the API server, so the nodes always come second. The API server moves one minor version at a time, but a kubelet can be up to three minor versions behind it (two on GKE). The safest habit is to bring the nodes level after each step, and AWS asks for that on EKS managed nodes before the next control plane upgrade. Where your provider allows the gap, you can take several control plane steps and replace the nodes once at the end.

In practice, the worker node upgrade looks like this:

- `kubectl drain <node> --ignore-daemonsets` each node gracefully, moving its pods elsewhere before touching it
- Upgrade one node at a time, not the whole fleet in parallel
- If you upgraded the node in place, run `kubectl uncordon <node>` so it takes pods again
- Validate health checks between each node before moving to the next one

Batching limits the blast radius, but zero downtime also needs workloads that survive a drain: two or more replicas spread across nodes, a PodDisruptionBudget so a drain can't evict them all at once, and spare capacity to land on. Check the budgets first: one that allows no disruptions, such as `minAvailable` equal to the replica count, blocks the drain until something changes. If something breaks after node 1, you stop, and nodes 2 through N are untouched.

The part candidates often skip: always test the upgrade path in staging first, and keep a rollback plan ready before you start. If staging doesn't match production closely enough, the upgrade can still surprise you, so you need the rollback plan as well. Know what it can really do: many clusters can't move the control plane back at all. EKS can, by one minor version, within 7 days of the upgrade, once any newer nodes have been rolled back. If yours can't, the plan is usually a second cluster on the old version, or fixing forward.

## Why interviewers ask this

This question separates people who've only run `kubectl apply` from people who understand cluster lifecycle management. Interviewers want to see that you think about sequencing (control plane before nodes), about blast radius (batches, not everything at once), and about failure recovery (rollback plan) rather than just describing the happy path.

## Follow-ups to expect

**What happens if a node fails validation mid-upgrade?** You stop the rollout, you don't proceed to the next batch, and you investigate or roll back that node while the nodes you haven't touched keep running the workloads.

**Why upgrade the control plane before the worker nodes?** The version skew policy only works in that direction. An older kubelet can talk to a newer API server, but a newer kubelet with an older API server isn't supported.

**The drain is stuck on one pod. Do you force it?** Not first. `kubectl get pdb -A` shows which budget has zero allowed disruptions. Fix the unhealthy pod or add a replica so the budget has room, and the drain carries on, because it keeps retrying. Deleting the pod by hand skips the budget, and that's the outage it was there to prevent. Managed upgrades have their own limits: GKE surge upgrades evict the pod after an hour, and an EKS managed node group fails the update after 15 minutes unless you force it.

**How do you know it's safe to move to the next node in the batch?** You validate health checks after each node before continuing, which is what turns this into a controlled rollout instead of a one-shot gamble.

## The common wrong answer

The common mistake is describing an upgrade as a single event: "I'd upgrade the cluster to the new version." That answer skips the sequencing entirely, control plane versus nodes, draining before touching a node, validating between batches, and it skips the safety net of staging tests and a rollback plan. Interviewers notice when someone treats this as a one-step action instead of a controlled, reversible process.
