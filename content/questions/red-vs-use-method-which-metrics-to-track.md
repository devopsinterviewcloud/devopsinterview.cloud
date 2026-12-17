---
title: RED Metrics vs USE: Calculations and Examples
description: RED metrics explained with numbers: work out rate, error percentage and p95 from raw counts, get the PromQL for each, and see what USE catches that RED misses.
date: 2026-10-22
updated: 2026-12-17
keywords: red metrics, red vs use method, use method monitoring, rate errors duration, promql p95 latency, observability interview questions
category: observability
youtube: lGvSj2XNVe0
---

RED metrics describe a service from its callers' side: Rate, Errors and Duration. USE describes a resource such as a CPU or disk: Utilization, Saturation and Errors. Use RED to see that users are affected and USE to find out what ran out. The quickest way to understand RED is to work it out once by hand.

## The answer interviewers want

For every service, track requests per second, the share that fail, and how long they take. For every resource underneath it, track how busy it is, how much work is waiting for it, and how many errors it reports.

Put RED on the service's main dashboard, and page when errors or latency threaten the SLO, because those are what users feel. Keep USE one click away for diagnosis. Alert on USE only where running out is predictable and serious, such as a disk filling up.

## RED, worked out by hand

In one minute, a checkout service handled 1,200 requests. 18 returned a 5xx.

**Rate:** 1,200 / 60 = **20 requests per second**

**Errors:** 18 / 1,200 = **1.5%**

**Duration:** the service exports a histogram, where each bucket counts the requests that finished within that time:

| Finished within | Requests so far |
|---|---|
| 100 ms | 900 |
| 250 ms | 1,100 |
| 500 ms | 1,170 |
| 1 s | 1,194 |
| Any time | 1,200 |

For p95, find the 1,140th request (95% of 1,200). It lies between the 250 ms and 500 ms buckets: 1,100 had finished by 250 ms, so it's 40 requests into a bucket of 70. Assuming they're spread evenly:

250 + 250 × (40 / 70) = **about 393 ms**

For p99, the 1,188th request is 18 into the 24 between 500 ms and 1 s: 500 + 500 × (18 / 24) = **875 ms**.

This is the same estimate Prometheus makes, so its accuracy depends on where you put the buckets. If your target is 300 ms, add a bucket edge at 300 ms.

An average would hide this. You can't read it off the buckets, but the histogram's `_sum` divided by its `_count` gives it. Even a healthy-looking mean of 120 ms would fit these numbers, while the estimated p99 is 875 ms and six requests took longer than a second.

## The same thing in PromQL

```promql
# Rate
sum(rate(http_requests_total{job="checkout"}[5m]))

# Errors, as a share of all requests
sum(rate(http_requests_total{job="checkout", code=~"5.."}[5m]))
  / sum(rate(http_requests_total{job="checkout"}[5m]))

# Duration, p95
histogram_quantile(0.95,
  sum by (le) (rate(http_request_duration_seconds_bucket{job="checkout"}[5m])))
```

Your metric and label names may differ. If the service has never returned a 5xx, the errors query can come back empty instead of zero, so allow for that in an alert. Keep `le` in the `sum by`, or the quantile has no buckets to work with.

## USE for the machine underneath

| | CPU | Disk |
|---|---|---|
| Utilization | Share of time not idle | Space used, and share of time busy |
| Saturation | Tasks waiting for a CPU | Requests waiting in the queue |
| Errors | Rare, hardware events | Read and write errors |

With node_exporter:

```promql
# CPU utilization per node
1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m]))

# CPU saturation: share of time some task was waiting for a CPU
rate(node_pressure_cpu_waiting_seconds_total[5m])

# Disk space used (counts the blocks reserved for root as used)
1 - node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"}
```

## Two failures, and who sees them first

**A disk filling with logs.** Requests succeed, latency is normal, and RED is green across the board. USE shows the root filesystem at 70%, then 85%, then 95%. When it runs out, requests that need to write start failing, and RED turns red all at once.

**A slow dependency.** CPU, memory and disk all look calm, because the service is doing nothing except waiting. USE is green. RED shows p95 going from 400 ms to 4 seconds. Only the users' side of the picture has changed.

That's why the choice between them isn't a real one.

## Why interviewers ask this

The definitions are quick to learn, so the follow-up is usually "how would you calculate that?" or "give me a case where one is green and the other isn't". Having both examples ready covers it.

## Follow-ups to expect

**How do these relate to the four golden signals?** Google's SRE book lists latency, traffic, errors and saturation. That's RED plus the S from USE.

**Should failed requests count in the latency figures?** Track them separately. A service that fails instantly looks very fast if you mix the two.

**What about queues and batch jobs?** RED fits request-driven services. For a queue, watch its depth and the age of the oldest message. For a batch job, watch when it last succeeded and how long it took.

**Which would you page on?** RED, ideally through an SLO, as in [SLO-based alerting](/questions/slo-based-alerting-stop-alert-fatigue-for-good). High CPU with happy users can wait until the morning.

## The common wrong answer

Mixing up the letters, or picking one as the standard for everything. "Utilization" of an HTTP endpoint doesn't mean much, and neither does the "duration" of a disk.
