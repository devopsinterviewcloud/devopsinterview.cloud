---
title: Kubernetes Node NotReady: A Troubleshooting Walkthrough
description: Debug a Kubernetes node in NotReady: read whether Ready is False or Unknown, follow the matching branch, and know what happens to the pods in the meantime.
date: 2026-10-22
updated: 2026-12-17
keywords: kubernetes node notready, node not ready kubernetes, kubelet not ready, kubernetes node troubleshooting, node unknown status, kubernetes interview questions
category: kubernetes
youtube: El6jy2FbeyQ
---

Before anything else, find out whether the node's `Ready` condition is `False` or `Unknown`. `False` means the kubelet's last report said the node is unhealthy, and why. `Unknown` means the control plane has stopped hearing from it. `kubectl get nodes` shows `NotReady` for both, and they lead to different places.

## The answer interviewers want

1. Is it one node or many? Many at once points to the network, the control plane or a bad rollout, not to a node.
2. Read the `Ready` condition: its status, reason and message.
3. If it's `False`, the message usually names the cause. If it's `Unknown`, check whether the machine is running and can reach the API server.
4. Look at the kubelet and container runtime on the node.
5. Know what's happening to the pods while you do this.

## Step 1: read the condition

```bash
kubectl get nodes
kubectl describe node worker-3
```

Or go straight to the field:

```bash
kubectl get node worker-3 \
  -o jsonpath='{range .status.conditions[?(@.type=="Ready")]}{.status}{"\n"}{.reason}{"\n"}{.message}{"\n"}{end}'
```

## Branch A: Ready is False

The kubelet is reporting in. Typical messages:

| Message contains | Look at |
|---|---|
| `container runtime is down` | `systemctl status containerd` and its logs |
| `PLEG is not healthy` | A slow or stuck runtime, often an overloaded disk |
| `cni plugin not initialized` | The CNI pod on that node, and its config in `/etc/cni/net.d` |

For a new node that never became ready, the CNI row is the first one to check.

**What about a full disk?** `DiskPressure` on its own doesn't make a node NotReady. The kubelet sets that condition and starts evicting pods, and the node stays Ready. NotReady can follow, if the runtime or the kubelet can't write any more. So check the disk early, and don't assume the pressure flag explains the status:

```bash
df -h / /var/lib/containerd /var/lib/kubelet
df -i / /var/lib/containerd /var/lib/kubelet   # out of inodes looks just like out of space
```

## Branch B: Ready is Unknown

The control plane waits about 50 seconds without a heartbeat (the default in current versions) before it marks the node `Unknown`. The last renewal is recorded in a lease:

```bash
kubectl get lease worker-3 -n kube-node-lease -o jsonpath='{.spec.renewTime}{"\n"}'
```

Now work from the outside in:

1. **Is the machine running?** Check the cloud console or hypervisor. It may have been stopped, reclaimed as Spot or failed a health check.
2. **Can you reach it?** If SSH or your session tool works, the machine is alive and the problem is the kubelet or its path to the API server.
3. **Is the kubelet running?** `systemctl status kubelet`, then `journalctl -u kubelet --since "30 min ago"`.
4. **Can it talk to the API server?** Look for connection timeouts, `x509` errors from an expired certificate, or `Unauthorized`.
5. **Did it run out of memory?** `journalctl -k | grep -i "out of memory"`. A node with no memory reserved for the system can starve its own kubelet.

## What happens to the pods meanwhile

The node gets a taint, `node.kubernetes.io/not-ready` for `False` or `node.kubernetes.io/unreachable` for `Unknown`. Most pods tolerate these for 300 seconds by default, so for five minutes the pods stay where they are, although their Services normally stop sending them new traffic sooner. After that they're marked for deletion, and a Deployment creates replacements, which stay Pending until a node can take them.

Two exceptions matter:

- **StatefulSet pods** on an unreachable node stay in `Terminating`. The control plane can't confirm they've stopped, so it won't start a second copy that might write to the same volume. If you're certain the machine is off, you can add the `node.kubernetes.io/out-of-service` taint to release them. Never do that while it might still be running.
- **DaemonSet pods** tolerate both taints and stay where they are.

## Fixing it

For a cloud node in an autoscaled group, replacing it is often right, after you've saved the kubelet log and the node's description. If the same cause will hit the next node, such as logs filling the root disk, a replacement only buys time. Set container log rotation, reserve memory for the system, and alert on disk usage before the kubelet has to react.

## Why interviewers ask this

They're watching the order you do things in. Reading the condition first shows that you let the system tell you where to look.

## Follow-ups to expect

**Are the containers on a NotReady node still running?** Often, yes. If only the kubelet or the network path failed, they keep running, though Services stop sending them traffic once their endpoints are marked not ready.

**Should you drain it?** Cordon it so nothing new lands there. A drain evicts pods through the API and then waits for them to disappear, which a dead kubelet can't confirm. On an `Unknown` node it can wait forever, so give it a `--timeout`.

**The whole cluster went NotReady at once. Where do you look?** At what the nodes share: the API server's address, DNS, a firewall change, an expired certificate or a CNI upgrade.

## The common wrong answer

"I'd restart the kubelet." Sometimes it works, and that's the problem. You've cleared the symptom and lost the evidence. The `Ready` reason, the events and the kubelet's logs are what tell a crashed runtime from a broken network path.
