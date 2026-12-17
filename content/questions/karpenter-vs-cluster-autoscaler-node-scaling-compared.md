---
title: Karpenter vs Cluster Autoscaler: How EKS Adds Nodes
description: How Cluster Autoscaler and Karpenter each handle one pending pod on EKS, where a node group blocks you, and how Karpenter can hide an oversized request.
date: 2026-10-22
updated: 2026-12-17
keywords: karpenter vs cluster autoscaler, cluster autoscaler vs karpenter, eks node autoscaling, kubernetes node autoscaling interview, karpenter interview questions
category: kubernetes
youtube: AygyEmg7zSY
---

Both tools add nodes when pods can't be scheduled. Cluster Autoscaler makes a node group you already defined bigger. Karpenter picks an instance type from a range you allow and launches it directly. The clearest way to show you know the difference is to follow one pending pod through each.

## The answer interviewers want

Cluster Autoscaler works with node groups, which on EKS means managed node groups or Auto Scaling groups. When a pod is unschedulable, it simulates adding a node from each group, finds the groups where the pod would fit, picks one and raises its desired size. It can only choose shapes you set up in advance.

Karpenter has no node groups to scale. You describe what's allowed in a `NodePool`: instance families, sizes, zones, Spot or on-demand, and a limit on total capacity, which a fast scale-up can briefly overshoot. When pods are pending, it looks at what they need together, picks instance types that fit and launches them through the EC2 API.

Cluster Autoscaler is still a sound choice for steady clusters with a few known workload shapes, for teams that already manage node groups well, and on clouds where a Karpenter provider isn't mature. Karpenter earns its keep when workloads vary a lot in size, or when you'd otherwise maintain a long list of node groups.

## One pending pod, two outcomes

Say a batch pod requests 6 vCPU and 20 GiB, and the cluster has one node group of `m5.xlarge` (4 vCPU, 16 GiB).

**Cluster Autoscaler:** it simulates a new `m5.xlarge`, sees that the pod still wouldn't fit, and does nothing. The pod stays Pending, and `kubectl describe pod` shows an event saying the pod didn't trigger scale-up because of insufficient CPU and memory. Someone has to add a node group with bigger instances or lower the request.

**Karpenter:** with a NodePool like this one, and the `EC2NodeClass` it points to already in place, it can launch something like an `m5.2xlarge` (8 vCPU, 32 GiB), and the pod schedules there:

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata:
  name: general
spec:
  template:
    spec:
      nodeClassRef:
        group: karpenter.k8s.aws
        kind: EC2NodeClass
        name: default
      requirements:
        - key: karpenter.k8s.aws/instance-category
          operator: In
          values: ["c", "m", "r"]
        - key: karpenter.sh/capacity-type
          operator: In
          values: ["on-demand"]
  limits:
    cpu: "200"
```

**Now the counterexample.** Suppose that pod really uses 1 vCPU and 3 GiB, and someone typed 6 and 20. Under Cluster Autoscaler the mistake is loud, because the pod is stuck and a person looks at it. Under Karpenter it's quiet, because a bigger node appears and the pod runs. You find out from the bill. Neither tool looks at real usage; both size capacity from requests. And if a pod asks for something the NodePool doesn't allow, such as a GPU, Karpenter leaves it Pending too.

## Side by side

| | Cluster Autoscaler | Karpenter |
|---|---|---|
| You configure | Node groups with minimum and maximum sizes | NodePools with allowed instance types and limits |
| Instance type chosen | When you create the group | When the node is launched |
| Pod too big for existing shapes | Stays Pending until you add a group | Gets a bigger instance, if the NodePool allows it |
| Removing capacity | Removes nodes that are mostly unrequested (under 50% by default) and whose pods fit elsewhere | Removes nodes, or replaces them with cheaper ones |
| Your guardrails | Maximum group size, PodDisruptionBudgets | NodePool limits, disruption budgets, PodDisruptionBudgets |
| Easy to miss | Too many groups to maintain | Inflated requests that turn into bigger nodes |

For what this does to the bill, with the arithmetic, see [Karpenter vs Cluster Autoscaler cost on EKS](/questions/karpenter-vs-cluster-autoscaler-cost-comparison).

## Why interviewers ask this

They want the mechanism, not "Karpenter is newer and faster". Being able to say what each tool does with the same pending pod, and which mistakes each one hides, shows you'd know where to look when a pod doesn't schedule.

## Follow-ups to expect

**How would you catch oversized requests under Karpenter?** Compare requests with usage from your metrics, or run [VPA in recommendation mode](/questions/vpa-vs-hpa-when-to-use-which). Scaling behavior won't flag it for you, so watch the request-to-usage ratio per workload and set a CPU limit on each NodePool.

**Can you run both in one cluster?** Yes, during a migration for example, but give each its own workloads. Use a node selector or required affinity to send pods to one set of nodes, and a taint to keep the others off. Otherwise both can react to the same pending pod.

**Where does Karpenter itself run?** On capacity it doesn't manage, such as a small managed node group or Fargate, so it can't remove the node it's running on. With EKS Auto Mode, AWS runs the node autoscaling for you.

**A pod is Pending and neither tool adds a node. What do you check?** The pod's events first. Common causes are a node selector or affinity nothing satisfies, a volume tied to one zone, a group at its maximum, a NodePool at its limit, or a cloud quota.

## The common wrong answer

"Karpenter is the newer, faster Cluster Autoscaler." It skips the real difference, choosing from fixed groups versus choosing an instance at launch, and it misses the cost of that flexibility: where the NodePool allows it, an inflated request can simply buy a bigger instance.
