---
title: AWS Lambda Cold Starts - Causes and Fixes
description: Why Lambda cold starts happen, why keep-warm pings fail under load, what to fix first, and when Provisioned Concurrency is worth paying for.
date: 2026-10-22
updated: 2026-12-27
keywords: aws, devops interview questions, aws lambda cold starts, lambda cold start fix, lambda interview questions, aws interview questions
category: aws
youtube: n-DMhWxwmp0
---

A DevOps interviewer asks this to see if you understand Lambda's execution model or just repeat blog-post advice. Cold starts are one of those topics where candidates often know a folk remedy (keep-warm pings) without understanding why it fails under load.

## The answer interviewers want

A cold start happens when Lambda has to spin up a fresh execution environment because no pre-warmed instance is available to handle the incoming request. The runtime matters a lot here. Java and .NET usually take longest to start, especially with a heavy framework, while Python and Node.js are quicker.

Measure before you pay for anything. The `REPORT` line in the function's logs has an `Init Duration` on a cold start, so you can count how often it happens and how long it takes. With SnapStart, look for `Restore Duration` instead. AWS says cold starts are typically under 1% of invocations.

Then work through the fixes, roughly cheapest first:

1. **Do less at startup.** Ship a smaller package and drop libraries you don't use. Load rarely used ones only when they're needed.
2. **Try more memory.** Lambda gives CPU in proportion to memory, so a CPU-heavy startup can get faster.
3. **Turn on SnapStart** if you're on Java 11, Python 3.12 or .NET 8, or later. It restores a snapshot of an initialized environment. It works on published versions, and it costs nothing extra on Java, but Python and .NET pay for caching and restores.
4. **Buy `Provisioned Concurrency`** when a strict latency target still isn't met. It keeps a set number of environments initialized and ready to respond in double-digit milliseconds, and you pay for them while they're configured, used or not. Requests above that number run on ordinary environments and can still cold start.

SnapStart and `Provisioned Concurrency` can't be used on the same function version.

What a lot of engineers miss: keep-warm pings (scheduling a dummy invocation every few minutes to keep one container alive) don't help once requests arrive together. On a standard Lambda function, a warm environment serves only one request at a time. When traffic spikes and Lambda needs to handle multiple concurrent invocations, it still has to spin up new containers to meet that demand, and those new containers cold start regardless of your keep-warm pings. The ping only ever covered the one idle environment, and Lambda retires environments regularly, so even that one isn't guaranteed.

So the answer an interviewer wants is: cold starts come from new environment initialization, runtime choice affects how bad they are, and you measure, trim the startup, then use SnapStart or `Provisioned Concurrency` where users would notice. SnapStart shortens init but doesn't remove it. Lambda Managed Instances is a separate option for steady, high traffic: it runs functions on EC2 instances in your account, and one environment can handle several requests at once.

## Why interviewers ask this

This question separates people who've read a Lambda overview from people who've actually run Lambda under real traffic patterns. It also tests whether you understand concurrency, not just a single invocation, since the keep-warm misconception only breaks down once you think about simultaneous requests.

## Follow-ups to expect

**Why do Java and .NET cold start slower than Python or Node?** The JVM and CLR boot a heavier runtime, load lots of classes and JIT-compile code on first use, and frameworks like Spring add reflection-heavy startup on top. Python and Node start fast and load less. If you're tied to Java or .NET, SnapStart or ahead-of-time compilation cuts most of that.

**Would you put Provisioned Concurrency on every function?** No, you'd target it at the functions where cold start latency actually matters to users, like synchronous, customer-facing paths, rather than turning it on for every Lambda in the account. You pay for the configured amount even when nothing calls the function.

**You set Provisioned Concurrency to 50 and still see cold starts. Why?** Usually more than 50 requests ran at once, or the caller isn't using the version or alias you configured it on. The `ProvisionedConcurrencySpilloverInvocations` metric counts the requests that overflowed. If it's zero, check the alias first.

**What happens during a traffic spike even with keep-warm pings in place?** New containers still get spun up to meet the extra concurrent demand, and those still cold start, which is exactly why pings don't solve the problem at scale.

## The common wrong answer

Most candidates answer with "just ping the function every few minutes to keep it warm." It sounds like a reasonable, battle-tested trick, and it does help in a narrow case with low, steady traffic and no concurrency. But it falls apart the moment traffic spikes, because Lambda still has to cold start additional containers to handle concurrent requests beyond the one warm instance. Saying this without the concurrency caveat signals you haven't actually debugged this in production.
