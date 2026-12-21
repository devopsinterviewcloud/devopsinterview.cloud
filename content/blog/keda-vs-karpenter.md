---
title: KEDA vs Karpenter: Trace a Queue Spike to New Nodes
description: KEDA vs Karpenter, worked through one queue spike from desired replicas to pending pods to new nodes, with scale to zero, cooldowns and finding the stall.
date: 2026-12-21
keywords: keda vs karpenter, keda and karpenter together, keda karpenter scale to zero, kubernetes autoscaling interview questions, keda cooldown period, karpenter pending pods
topic_id: K25
---

KEDA vs Karpenter gets asked as if you had to choose one. You don't. KEDA decides how many pods a workload runs, from a signal such as queue depth. Karpenter decides how many nodes the cluster needs, from pods the scheduler couldn't place. They never talk to each other: the only thing passed between them is a pending pod. The questions below follow one SQS spike through both, from a worker at zero to new nodes, and find the stage that stalled. For the basics, read [what KEDA adds to the HPA](/questions/keda-event-driven-autoscaling-for-kubernetes) and [how Karpenter differs from Cluster Autoscaler](/questions/karpenter-vs-cluster-autoscaler-node-scaling-compared).

## KEDA vs Karpenter: what does each one scale?

| | KEDA | Karpenter |
|---|---|---|
| Scales | Pods: Deployments, StatefulSets, anything with a scale subresource, and Jobs through a ScaledJob | Nodes |
| Reads | An event source: queue length, a Prometheus query, a cron schedule | Pending pods: their requests and scheduling constraints |
| Decides | How many replicas | Which instance types to launch, and which nodes to remove |
| Built on | For a ScaledObject, the HPA, which it creates and feeds; a ScaledJob creates Jobs itself | Its own controllers, in place of Cluster Autoscaler |
| Scale to zero | Pods, after `cooldownPeriod` | Nodes, through consolidation once they are empty |

For a ScaledObject, KEDA creates an HPA named `keda-hpa-` plus the ScaledObject's name, serves the queue length to it as an external metric, and does the step from 0 to 1 replica itself. Because they work at different layers, you can also pair KEDA with Cluster Autoscaler, or a plain HPA with Karpenter. Karpenter needs a provider for your cloud (AWS and Azure have one).

## The scenario: a queue spike against a worker at zero

The numbers are an example. An `invoice-worker` Deployment in the `billing` namespace reads an SQS queue, one message at a time. Each pod requests 1 vCPU and 2 GiB. KEDA reads the queue length through a TriggerAuthentication with `podIdentity.provider: aws`; the IAM role it uses needs `sqs:GetQueueAttributes` on the queue.

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: invoice-worker
  namespace: billing
spec:
  scaleTargetRef:
    name: invoice-worker
  minReplicaCount: 0      # the default
  maxReplicaCount: 40
  pollingInterval: 30     # the default, in seconds
  cooldownPeriod: 300     # the default, in seconds
  triggers:
    - type: aws-sqs-queue
      authenticationRef:
        name: keda-aws-auth
      metadata:
        queueURL: https://sqs.eu-west-1.amazonaws.com/111122223333/invoices
        queueLength: "20"   # target messages per replica
        awsRegion: eu-west-1
```

The workers land on one NodePool, limited to 4 vCPU instance types and 24 vCPU in total:

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata:
  name: workers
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
          values: ["c", "m"]
        - key: karpenter.k8s.aws/instance-cpu
          operator: In
          values: ["4"]
  limits:
    cpu: "24"
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized
    consolidateAfter: 2m
```

At 09:00, 4,000 messages arrive. Nothing is running.

## What happens between the queue spike and a running pod?

Five stages. They overlap, so time to the first worker and time to full capacity are different numbers:

1. **KEDA notices.** Its operator checks the trigger every `pollingInterval`, so the first check after the spike can be up to 30 seconds away, and SQS's counts are approximate. With `minReplicaCount: 0`, the trigger is active when the queue length is greater than `activationQueueLength`, 0 by default. By default the SQS scaler counts visible plus in-flight messages (`ApproximateNumberOfMessages` plus `ApproximateNumberOfMessagesNotVisible`). KEDA then scales the Deployment from 0 to 1, and the first pod is created straight away.
2. **The HPA takes over.** It reads the metric from KEDA's metrics server every 15 seconds. KEDA's default metric type is `AverageValue`, so the HPA wants the total divided by the per-pod target: 4,000 / 20 = 200 replicas, capped at 40. This ScaledObject sets no `behavior`, so the HPA's built-in limit applies: each sync can at most double the count, or raise it to 4. The count goes 1, 4, 8, 16, 32, 40, one step per sync at best.
3. **Pods go Pending.** The scheduler finds no node with room and marks each new pod unschedulable. `kubectl describe pod` shows why, as with [any Pending pod](/blog/kubernetes-interview-questions-2026).
4. **Karpenter launches nodes.** It only acts on pods the scheduler has marked unschedulable. It collects them until no new one has arrived for 1 second, or for 10 seconds at most, sizes nodes from their requests plus DaemonSet overhead, creates NodeClaims and launches instances. A `Nominated` event on a pod means Karpenter has planned room for it. The HPA's steps come further apart than the 10-second batch, so Karpenter provisions in several rounds while the HPA is still stepping.
5. **Nodes join and pods start.** A NodeClaim goes Launched (instance created), Registered (node joined the cluster), then Initialized (node ready, startup taints removed, resources registered). The scheduler binds the waiting pods, and the kubelet pulls the image and starts the container.

The first worker waits for the poll, one node launch and an image pull. Full capacity also waits for every HPA step and launch round. Time both in your own cluster.

## The backlog is draining too slowly. Which stage stalled?

Twenty minutes later the queue still holds about 3,000 messages. Follow the chain, comparing desired replicas with scheduled and ready pods at each stage:

```bash
kubectl get scaledobject invoice-worker -n billing      # READY and ACTIVE columns
kubectl describe hpa keda-hpa-invoice-worker -n billing # conditions and desired replicas
kubectl get deployment invoice-worker -n billing
kubectl get pods -n billing -l app=invoice-worker       # Pending, CrashLoopBackOff, Running
kubectl get nodeclaims
kubectl get nodepool workers -o jsonpath='{.status.resources.cpu}{"\n"}'
```

| Stage | What a stall looks like | Common causes |
|---|---|---|
| KEDA | READY False, or ACTIVE False while the queue has messages | KEDA's role can't read the queue, wrong region or queue URL, an activation threshold above the backlog |
| HPA | `ScalingActive` False for a reason other than `ScalingDisabled`, which is normal at zero replicas | KEDA's metrics server not answering, so the HPA has no metric |
| HPA | `ScalingLimited` True | `ScaleUpLimit`: the HPA's scale-up rate is still stepping. `TooManyReplicas`: `maxReplicaCount` is below what the backlog needs |
| Karpenter | Pending pods with a `FailedScheduling` event from Karpenter, not just the scheduler | A NodePool limit reached, or no NodePool allows what the pod needs (a taint, a zone, a GPU) |
| NodeClaims | NodeClaims that never reach READY True | No capacity for the allowed types and zones, the account's vCPU quota, a subnet out of IPs, a node that never joins |
| Pods | Scheduled but not Ready | Image pull errors, crash loops, pod IP exhaustion |

In `kubectl describe pod`, the From column tells you whether `default-scheduler` or `karpenter` wrote a `FailedScheduling` event. Karpenter deletes a NodeClaim whose node hasn't registered within 15 minutes, so a node that never joins shows up as NodeClaims that come and go.

In the example, the first rows are healthy. ACTIVE is True, the HPA sits at 40 with `TooManyReplicas`, and the Deployment shows 18 of 40 ready. The 22 pending pods carry a Karpenter `FailedScheduling` event saying `all available instance types exceed limits for nodepool`, and `status.resources.cpu` reads 24.

The stall is the NodePool limit. A 4 vCPU node fits three workers, because the kubelet's reservation and the DaemonSets' requests take part of the fourth vCPU. Forty workers need 14 nodes, which is 56 vCPU of capacity, and the limit allows 24: six nodes, 18 workers. (Karpenter counts node capacity against the limit, not pod requests, and can overshoot it during a fast scale-out.) `maxReplicaCount` and the NodePool limit disagree. Raise the limit to at least 56 vCPU, or accept 18 workers and lower `maxReplicaCount` to match, which makes the cap visible in the HPA but drains the backlog no faster. Matching the totals is only a first check: memory and how pods pack onto each node decide the real count.

The same arithmetic catches oversized requests. Karpenter sizes nodes from requests, not usage, so a worker that requests 1 vCPU but uses 0.2 gets nodes sized for five times its real CPU use. Check memory before promising savings, because 2 GiB per worker can limit how many fit on a node just as much. [Kubernetes cost optimization for a 200-node cluster](/blog/kubernetes-cost-optimization-200-node-cluster) covers right-sizing requests.

## How do KEDA and Karpenter scale back to zero?

Say the queue empties at 09:30. Three things happen, partly at the same time:

- **The HPA shrinks the fleet slowly.** By default it uses the highest replica count recommended in the last 300 seconds, so the fleet trails the falling queue by up to five minutes. It can start shrinking before the queue is empty.
- **KEDA goes to zero.** With the queue at 0 the trigger is inactive. `cooldownPeriod` seconds after the trigger was last active, KEDA scales the Deployment to 0. The cooldown only applies to scaling to zero; between 1 and 40 the HPA decides.
- **Karpenter removes the nodes.** A node with only DaemonSet pods left counts as empty. `consolidateAfter` waits for no pods to be added or removed on a node for that long, 2 minutes here, before consolidation considers it. Empty nodes are deleted, and underutilized ones can have their pods moved first. Disruption budgets cap how many nodes go at once, 10% of the NodePool's nodes by default.

With these settings, expect roughly seven minutes before the last worker node can be removed: five for the cooldown and two for `consolidateAfter`, shifted by when the polls land. The node's shutdown takes longer still. When a running worker is removed, it normally gets SIGTERM and may still be holding a message.

## Which cooldowns matter, and do KEDA and Karpenter fight?

Five settings decide how fast the chain moves:

| Setting | Where | Default | What it controls |
|---|---|---|---|
| `pollingInterval` | ScaledObject | 30 s | How often KEDA checks the trigger, so the delay before waking from zero |
| `cooldownPeriod` | ScaledObject | 300 s | Time from the trigger's last active check to scaling to zero |
| HPA scale-down window | ScaledObject `advanced.horizontalPodAutoscalerConfig.behavior` | 300 s | How long the fleet holds its highest recent recommendation |
| HPA scale-up limit | Same block | Unset: double, or 4, per sync. Set: +100% or +4 pods per 15 s, whichever is more | How fast the fleet grows |
| `consolidateAfter` | NodePool `disruption` | 0 s | How long a node waits after its last pod change |

Set the HPA's behavior through the ScaledObject: KEDA manages that HPA and reverts a behavior change made on it directly.

Take spikes every 15 minutes, each drained in 5, with the NodePool limit fixed. With this example's settings, the pods reach zero about five minutes into each 10-minute gap and the nodes about two minutes later, so every spike starts cold and the nodes still run for much of the gap. Two ways out:

- **Keep the fleet.** Set the HPA's scale-down window longer than the 15 minutes between spikes and `cooldownPeriod` a few minutes longer than the 10-minute gap, to allow for polling. The workers and their nodes run all the time, with no cold start.
- **Shorten the tail.** A 60-second scale-down window and a shorter cooldown free the nodes sooner, if the messages can wait for a cold start.

Pick by how long a message may wait in the queue.

Do they fight? Not over decisions, since each owns a different layer, but they can hurt each other's work:

- **Consolidation moves busy workers.** With `WhenEmptyOrUnderutilized`, Karpenter can drain a half-empty node during the scale-down and evict workers mid-message. A message received but not deleted reappears when its visibility timeout ends, and standard queues can deliver a message twice, so workers must be idempotent. The pod annotation `karpenter.sh/do-not-disrupt: "true"` keeps consolidation off the node while that pod runs, though it doesn't stop expiry or a Spot interruption. `consolidationPolicy: WhenEmpty` on this NodePool is the blunter option.
- **The ReplicaSet controller chooses which workers stop.** The HPA only lowers the replica count, so each worker must finish or hand back its message within `terminationGracePeriodSeconds`, 30 seconds by default. For long messages, KEDA's docs suggest a longer grace period or a ScaledJob, which runs a Job per event instead of a long-lived Deployment.

## How do you make the cold path faster?

- **Keep a floor.** `minReplicaCount: 1` skips the activation poll and keeps a node up. It costs one worker all day, and a node unless that worker shares one with other pods.
- **Let the HPA jump.** A scale-up policy that adds up to 40 pods per period gets from 1 to 40 in one step, so Karpenter can provision for most of them in one round:

```yaml
spec:
  advanced:
    horizontalPodAutoscalerConfig:
      behavior:
        scaleUp:
          policies:
            - type: Pods
              value: 40
              periodSeconds: 15
```

- **Hold spare capacity.** Placeholder pods with a negative-priority PriorityClass, run by their own Deployment, hold spare nodes. Real workers preempt them instead of waiting for a new node. The Deployment recreates the evicted placeholders, they go Pending, and Karpenter launches a node for them in the background, if the NodePool limit leaves room. Karpenter has an alpha CapacityBuffer (since 1.14, off by default) for the same idea. You pay for the spare nodes all the time.
- **Poll more often.** A `pollingInterval` of 10 seconds wakes sooner from zero, at the cost of more SQS API calls.

## Interview questions this covers

- KEDA vs Karpenter: what does each one scale, and how do they work together?
- Trace a queue spike from desired replicas to pending pods to new nodes.
- The backlog drains too slowly and pods are Pending. How do you find which autoscaling stage stalled?
- How does a queue worker scale to zero, and when do its nodes go away?
- Which cooldowns and scale-down windows would you change for a bursty queue?

For more practice, browse [all the DevOps interview ebooks](/ebooks).

## Where to go next

[Containers & Orchestration: Kubernetes Interview Questions](/ebooks/container-orchestration-journey) works through 52 senior-level questions with worked answers, including what actually happens when a node runs out of resources and why HPA is usually the wrong tool for a PostgreSQL primary or a Kafka broker. It is one of the five books in the [DevOps Interview Mastery bundle](/ebooks/complete-devops-mastery-bundle), and every purchase includes the free Interview-Day Playbook with a 7-day and 24-hour prep plan and a 30-second answer framework.
