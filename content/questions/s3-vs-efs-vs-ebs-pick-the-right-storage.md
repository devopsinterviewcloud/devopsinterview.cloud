---
title: S3 vs EFS vs EBS - Pick the Right Storage
description: When to pick S3, EBS, or EFS in a DevOps interview: the mental model interviewers want, not a feature checklist.
date: 2026-10-22
updated: 2026-12-27
keywords: aws, devops interview questions, s3 vs ebs vs efs, aws storage interview questions, aws interview questions 2026, s3 vs efs vs ebs explained
category: aws
youtube: lUpgLryeDqA
---

A classic interview trap: someone mentions using S3 like a database, and the interviewer quietly writes that down. This question isn't really about memorizing AWS storage specs. It's about whether you have a working mental model for picking storage, because that same reasoning shows up in system design, cost reviews, and incident postmortems.

## The answer interviewers want

Think of it as three different tools with three different shapes.

`EBS` is a hard drive. It normally attaches to one EC2 instance at a time (io1/io2 Multi-Attach is a niche exception) and gives you low latency, block-level storage. If your workload needs a single machine to read and write fast, like a database's data directory, this is the default choice. A standard volume lives in one Availability Zone, and the instance has to be in that zone too. To move the data to another zone you take a snapshot and create a new volume there.

The newer option is a multi-AZ volume. Since 30 November 2026, `gp3` and `io2` volumes in most Regions can keep a synchronous standby copy in a second zone. You pick that when you create the volume, the standby can't serve reads or writes, and you start the failover yourself.

`EFS` is a shared network drive. It's NFS, so many Linux instances in different zones can mount it and read and write at the same time. Pick it when your app expects a real file system, for example an uploads folder that every replica reads and writes. AWS doesn't support EFS on Windows instances.

`S3` is object storage, not a file system. It's key-value at massive scale: you put an object in with a key, you get it back with that key. A general purpose bucket has no real directories or file locks, even though the console fakes a folder view. Directory buckets do have real directories, and the 2026 S3 Files feature lets you mount a bucket as a file system, but you opt into both.

The detail a lot of candidates still get wrong: S3 has been strongly consistent since December 2020. Once a PUT, overwrite or DELETE returns success, the next GET or LIST sees it. Old blog posts still warn about eventual consistency, so it's worth saying out loud. What still needs care is two writers racing on the same key, and replication to another region, which is asynchronous.

And the trap to avoid out loud: S3 is not a database replacement. It's a staging and storage layer for objects, logs, backups, and static assets, not a transactional data store.

## Why interviewers ask this

They're checking whether you reason from workload shape to tool, rather than reciting a feature list you memorized. Anyone can say "S3 is cheap object storage." Fewer people can say why a shared uploads folder needs EFS specifically, or why a database's data files belong on EBS, not S3. It also shows whether your knowledge is current, since plenty of candidates still describe S3 as eventually consistent.

## Follow-ups to expect

**"What happens if you try to run a database directly on S3?"** You lose transactions across objects and the ability to update part of an object in place, and every read or write is an HTTPS request instead of a local disk operation. That's why S3 isn't a database substitute.

**"Why would a container platform need EFS instead of EBS?"** Because an EBS volume normally attaches to one instance in one zone, and containers spread across nodes need a volume all of them can mount and write to at once.

**"How does S3's consistency behavior affect a CI/CD pipeline?"** It doesn't, for the common case. Since S3 became strongly consistent, a deploy step can read an artifact as soon as the upload step gets a success response. What you still handle is two jobs writing the same key at once, and replication lag if you copy artifacts to another region.

## The common wrong answer

Most candidates answer with a price-and-durability comparison: S3 is cheap, EBS is fast, EFS is shared. That's a feature list, not a mental model, and it falls apart the moment the interviewer asks a follow-up about a specific workload. It also tends to miss the S3-as-database trap entirely, which is usually the point being tested.
