---
title: DNS Resolution Failed - 5 Debug Steps
description: A systematic walkthrough for debugging DNS resolution failures in interviews: getent, dig, resolv.conf, and port 53 checks.
date: 2026-10-22
updated: 2026-12-27
keywords: networking, devops interview questions, dns resolution failed debug, dns troubleshooting steps devops, network debugging interview questions
category: networking
youtube: Pnj9YbrCtZ8
---

DNS resolution failures are one of those outages that look trivial until you're three layers deep and still guessing. Interviewers bring this up because it's a fast way to check whether you debug systematically or just start randomly restarting services.

## The answer interviewers want

Start with the basics and work your way up the stack instead of jumping straight to application logs.

First, look the name up the way the app does. `getent ahosts example.com` uses the system resolver, so it follows `/etc/nsswitch.conf`, `/etc/hosts` and the search domains. `dig` skips all of that and asks a DNS server directly. If `dig` works and `getent` doesn't, look at this host's lookup settings before you blame the DNS server. A few apps bring their own resolver, so check that if both commands work.

Next, check whether the DNS server is responding. Run `dig example.com` against your configured resolver, then the same query against another one, for example `dig @8.8.8.8 example.com`. That tells you whether the problem is your resolver or the domain itself. For an internal name, compare with another internal resolver, because a public one won't know it.

Then check `resolv.conf` to confirm which nameservers the host is actually configured to use. It's common to assume a client is hitting the nameserver you expect when it's actually pointed somewhere else entirely. If it says `127.0.0.53`, that's the local `systemd-resolved` service, and `resolvectl status` shows the real servers behind it.

After that, verify basic network connectivity to the DNS server with something like `telnet <server-ip> 53` to confirm you can even reach port 53 over TCP (UDP needs a `dig` against that server). This separates "DNS is broken" from "the network path to DNS is broken," which are very different fixes.

Read the status in the `dig` output too:

- `NXDOMAIN`: the name doesn't exist. Look for a typo, a missing record or the wrong search domain.
- `SERVFAIL`: the server couldn't get an answer. Failed DNSSEC validation, a broken delegation and unreachable authoritative servers all cause it. If the same query works with `+cd`, suspect DNSSEC.
- A timeout: you never got a reply. Look at the network path or the firewall.

The detail that trips people up: always check both UDP and TCP on port 53, not just one. DNS normally uses UDP for standard queries, and retries over TCP when a response is too big and comes back truncated. Zone transfers use TCP from the start. Some firewalls block one protocol but not the other, so a query can succeed with `dig +tcp` while plain UDP queries silently time out, or vice versa. If you only test one protocol, you can convince yourself DNS is fine when it's actually half-broken.

## Why interviewers ask this

This question isn't really about DNS trivia. It's about whether you have a repeatable debugging method: compare the app's lookup with a direct one, confirm the server responds, confirm the client is asking the right server, and confirm the network path is open for both transport protocols. Interviewers are listening for that order, not a list of commands fired off at random.

## Follow-ups to expect

**What if `dig` works from your laptop but not from the affected server?** That points away from the DNS server itself and toward something specific to that host, like its `resolv.conf` entries, local firewall rules, or the network path between that host and the nameserver.

**You fixed the record, but the app still can't find it. Why?** "This name doesn't exist" gets cached too, for a time set by the zone's SOA record. The app can keep its own cache on top; Java holds a failed lookup for 10 seconds by default. Query the authoritative server to confirm the fix, then wait or clear the cache.

**Why would UDP and TCP give different results for the same query?** Because some firewalls or security groups only block one protocol on port 53. A query that fits in a single UDP packet might succeed while a larger response that needs TCP gets silently dropped, so you have to test both explicitly rather than assuming one implies the other.

**How do you confirm it's a connectivity issue versus a DNS server issue?** `telnet` to port 53 only proves TCP, so run `dig @<server-ip> example.com` with and without `+tcp`. Timeouts on both point at the network path; a quick `SERVFAIL` or `REFUSED` means you reached the server and the problem is DNS.

## The common wrong answer

The usual mistake is running `dig` once, seeing an answer and saying DNS is fine, when the app doesn't look names up that way. Another is "I'd flush the DNS cache" without first confirming the server is reachable at all. Candidates also tend to test only UDP, declare DNS healthy, and miss a TCP-specific firewall block that's the actual root cause.
