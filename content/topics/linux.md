---
title: Linux Interview Questions for DevOps Troubleshooting
heading: Linux interview questions for DevOps troubleshooting
description: Two servers with the same load average and different problems. Read the output, check your diagnosis against a rubric, then work through 17 answered Linux questions.
date: 2026-12-17
keywords: linux interview questions for devops, linux troubleshooting interview questions, linux scenario based interview questions, linux load average interview question, linux interview questions and answers
---

Linux questions in a DevOps interview are rarely about remembering a flag. You get some output and a complaint, and the interviewer watches what you look at first. Try this one before you read on.

## Exercise: same load, different problem

> Two application servers are both slow. Each has 4 CPUs, and each shows a load average of about 12. Here is one line of `vmstat 1` from each, typical of the last minute. (It isn't the first line `vmstat` printed, because the CPU and I/O figures there are averages since boot.) What's wrong with each one, and what do you run next?

```text
Server A
 r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st
14  0      0 812340  96412 2210044   0    0     0    24 4210 9120 91  8  1  0  0

Server B
 r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st
 1  9      0 640212  88120 3120400   0    0 48212  1180 3105 5210  4  3 12 81  0
```

(The numbers were written for this exercise.) Decide on your answer before you scroll.

### What a good answer covers

1. **Load average isn't CPU usage.** On Linux it counts tasks that are running or waiting for a CPU, plus tasks in uninterruptible sleep, which are usually waiting for a disk. So 12 can mean two different things.
2. **Server A is short of CPU.** Fourteen tasks want to run (`r`) on 4 CPUs. User time is 91% and nothing is blocked (`b` is 0).
3. **Server B looks like it's waiting for storage.** One task wants a CPU and nine are blocked. I/O wait is 81%, and it's reading heavily (`bi`). More CPU is unlikely to help.
4. **Neither one is swapping.** `si` and `so` are 0, so memory pressure isn't the first suspect.
5. **Next step on A:** find the process with `top` or `pidstat 1`, then ask what it's doing with `perf top -p <PID>`.
6. **Next step on B:** find the busy device with `iostat -x 1`, then the process with `iotop` or `pidstat -d 1`. If it's a cloud disk, check whether it has hit its IOPS or throughput limit.
7. **What changed?** Both answers should end with the last deploy, the cron schedule and the traffic graph.

### How it's usually marked

| Level | What the interviewer hears |
|---|---|
| Weak | "Load is high, so I'd add CPUs" to both |
| Good | Separates CPU from I/O wait using `us` and `wa` |
| Strong | Explains why load counts blocked tasks, names the next command for each server, and asks what changed |

**Likely follow-up:** "What if `st` was 40?" That's steal time. 40% of the time the virtual CPU was ready to run and the host didn't run it, and nothing you tune inside the server will fix that. On a burstable cloud instance, check the CPU credits first. Otherwise suspect a crowded host, and try another instance.

## Processes and CPU

- [High CPU: find the process](/questions/linux-high-cpu-find-the-rogue-process-fast): the first two minutes on a busy server
- [perf top](/questions/perf-top-spot-cpu-bottlenecks-fast): which function is using the time
- [strace](/questions/strace-debug-syscalls-like-a-senior-engineer): what a stuck process is waiting for
- [Why Linux moved to systemd](/questions/systemd-vs-init-why-linux-switched): how services start and restart
- [systemd vs init vs supervisord](/questions/systemd-vs-init-vs-supervisord-process-managers): picking a process manager
- [Bash scripting tips](/questions/bash-scripting-tips-for-devops-5-must-know-tricks): scripts that fail loudly

## Permissions and security

- [chmod and chown](/questions/linux-file-permissions-chmod-chown-explained): and why 777 is never the fix
- [SELinux vs AppArmor](/questions/selinux-vs-apparmor-mandatory-access-control-compared): when permissions look right and access is still denied
- [SSH hardening](/questions/ssh-hardening-5-steps-every-server-needs): five changes for every server
- [The audit framework](/questions/linux-audit-framework-track-who-did-what): finding out who did what
- [A hacked server](/questions/linux-server-hacked-5-forensics-steps): what to save before you touch anything

## Storage

- [ext4 vs XFS vs ZFS](/questions/ext4-vs-xfs-vs-zfs-linux-filesystems-compared): choosing a filesystem
- [Btrfs vs ZFS](/questions/btrfs-vs-zfs-which-snapshot-king-wins): snapshots and what they cost

## Network

- [ss, netstat and traceroute](/questions/linux-network-troubleshooting-ss-netstat-traceroute): where a connection fails
- [tcpdump in 60 seconds](/questions/tcpdump-in-60-seconds-capture-any-packet): a capture you can use
- [tcpdump vs Wireshark](/questions/tcpdump-vs-wireshark-capture-network-traffic): capture on the server, read on your laptop
- [iptables vs nftables vs eBPF](/questions/iptables-vs-nftables-vs-ebpf-linux-firewalls): who decides what happens to a packet

## What to practise next

The same habit of reading the evidence before acting carries into SRE interviews. Read [a sample SRE answer](/samples/senior-devops-handbook) to see a full one, or try [SRE interview questions](/blog/sre-interview-questions). If you have 20 minutes, the [token cost incident lab](/labs/token-cost) gives you a live dashboard with a problem in it.
