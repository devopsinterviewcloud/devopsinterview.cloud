---
title: Karpenter vs Cluster Autoscaler Cost on EKS
description: Work out whether Karpenter would cut your EKS bill. Two workload mixes with the node-hour arithmetic, including one where the cost doesn't change at all.
date: 2026-10-22
updated: 2026-12-17
keywords: karpenter vs cluster autoscaler cost, karpenter cost savings, cluster autoscaler vs karpenter cost on eks, eks node cost optimization, karpenter interview questions
category: finops
youtube: UmNf9hRXj8c
---

Karpenter saves money when your pods waste space on the nodes you have now. If they already pack well, it saves little or nothing. A good answer shows how you'd work that out before promising finance a number.

## The answer interviewers want

On EC2 nodes, you pay for the node and not for the pods on it. So the cost question is how much of what you bought is sitting unrequested, and whether a different set of instance types would leave less of it.

Cluster Autoscaler adds nodes in the shapes your node groups define. If a pod shape doesn't divide neatly into that node, every node carries the same leftover, and it only removes a node when most of it is unrequested. Karpenter can choose among instance sizes when it launches, and its consolidation feature removes or replaces nodes later when the same pods would fit on something cheaper.

Two things people credit to Karpenter that aren't exclusive to it: Spot instances, which node groups can also use, and lower requests, which save money under either tool.

## The arithmetic, with two workload mixes

These are made-up round numbers to show the method. Assume every instance costs $0.05 per vCPU-hour, so 4, 8 and 16 vCPU nodes cost $0.20, $0.40 and $0.80 an hour. After system reservations and DaemonSets, assume 3.7, 7.7 and 15.6 vCPU are usable, and that memory isn't the limit. A month is 730 hours.

**Mix A: 10 pods requesting 3 vCPU each.** The node group uses 4 vCPU nodes.

| Nodes | Pods per node | Nodes needed | Cost per hour | Cost per month |
|---|---|---|---|---|
| 4 vCPU (today) | 1 | 10 | $2.00 | $1,460 |
| 8 vCPU | 2 | 5 | $2.00 | $1,460 |
| 16 vCPU | 5 | 2 | $1.60 | $1,168 |

Ten nodes of 4 vCPU buy 40 vCPU to run 30 vCPU of requests. Choosing 16 vCPU nodes cuts the bill by 20%. It also puts half the service on one machine, so topology spread rules or a higher node count may take some of that saving back.

**Mix B: 20 pods requesting 1.75 vCPU each.** Same node group.

| Nodes | Pods per node | Nodes needed | Cost per hour |
|---|---|---|---|
| 4 vCPU (today) | 2 | 10 | $2.00 |
| 8 vCPU | 4 | 5 | $2.00 |
| Two 16 vCPU and one 8 vCPU | 8 and 4 | 3 | $2.00 |

Nothing changes. These pods already fill the nodes about as well as the larger sizes would, so moving to Karpenter is a question of how much node-group work it saves, not of the bill.

Real clusters sit between the two, and the numbers move through the day. The same arithmetic works with your own rates: for each hour, add up node-hours times price, and compare that with the cheapest set of allowed instances that would hold the same requests.

## What else goes on the bill

- **Spot.** Discounts can be large, but capacity can be taken back at short notice. Only count it for workloads that survive that, and only count the extra Spot you'd use beyond what your node groups use already.
- **Management fees.** Running Karpenter yourself has no license fee, only the small capacity it runs on. EKS Auto Mode adds a per-instance management charge on top of EC2.
- **Commitments.** Savings Plans and Reserved Instances are charged whether you use them or not. Dropping below that level only saves money if something else can use the spare coverage.
- **Disruption.** Consolidation moves pods by evicting them. The NodePool's disruption budget controls how many nodes go at once, and a PodDisruptionBudget controls how many pods of one app can be down. Set both first.

## Why interviewers ask this

They want to see if you can connect a scheduling mechanism to a dollar figure. Saying "it bin-packs better" is half an answer. Saying what you'd measure, and that the result can be zero, is the rest of it.

## Follow-ups to expect

**What would you measure before switching?** Requested versus allocatable CPU and memory per node group over a couple of weeks. A large, steady gap is worth looking into: check that the same pods would really fit on cheaper nodes. Then check requested versus used, because [right-sizing the pods](/questions/kubernetes-cost-optimization-right-size-your-pods) may save more than changing the autoscaler.

**What is a disruption budget here?** The NodePool setting that limits how many nodes Karpenter disrupts at once for reasons such as consolidation and drift. The default is 10% of the NodePool's nodes, rounded up. Node expiry and Spot interruptions don't wait for it. Evictions still respect PodDisruptionBudgets, but if the NodePool sets a `terminationGracePeriod`, Karpenter deletes pods that are still blocked as that deadline approaches.

**Why does Cluster Autoscaler leave a half-empty node running?** It only considers a node for removal when both CPU and memory requests are below a threshold, 50% of what's allocatable by default, and its pods fit elsewhere. A node with 60% of its CPU requested stays.

How the two tools decide what to launch in the first place is covered in [how EKS adds nodes](/questions/karpenter-vs-cluster-autoscaler-node-scaling-compared).

## The common wrong answer

Quoting a savings percentage from a blog post. It depends on your pod shapes, your existing commitments and how much Spot you can tolerate. An interviewer who has been through it will ask where the number came from.
