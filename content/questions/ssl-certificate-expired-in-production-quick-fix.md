---
title: SSL Certificate Expired in Production - Quick Fix
description: How to respond when an SSL certificate expires in production: fast reissue, zero-downtime rollout, and what interviewers listen for.
date: 2026-10-22
updated: 2026-12-27
keywords: networking, devops interview questions, ssl certificate expired production, ssl certificate renewal emergency, production ssl certificate fix, devops ssl troubleshooting
category: networking
youtube: 6Glcmud0RJc
---

An expired SSL certificate in production is a classic interview scenario because it's not really about cryptography. It's about whether you can stay calm, work a checklist under pressure, and avoid making things worse while the clock is running and customers are seeing browser warnings.

## The answer interviewers want

Before you issue anything, compare the certificate users get with the one on the machine that terminates TLS:

```bash
# what the server is sending
openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -enddate

# what's on disk
openssl x509 -noout -enddate -in /etc/letsencrypt/live/example.com/fullchain.pem
```

If the file is newer, the renewal worked and nothing loaded it. nginx, for example, normally reads certificates when it starts or reloads, so `nginx -t && nginx -s reload` fixes it in seconds. Then add that reload as a deploy hook, so it happens after every renewal.

If the file has expired too, get a new certificate from Let's Encrypt or your CA. With domain validation already set up, most CAs can issue one within minutes. Don't retry blindly: Let's Encrypt normally allows five certificates for the same set of names every seven days.

Deployment matters as much as issuance. Roll the new certificate out with zero downtime using a blue-green deployment or rolling update rather than a hard cutover that takes the service down while it propagates. If TLS ends at a load balancer, replace the certificate there first, since that's the one users actually hit. Then run the first command again to confirm the new date.

The detail most candidates skip: keep your certificate auto-renewal logs. When an expiry incident happens, you need to be able to show what the automation did, when it tried to renew, and where it failed. That log is what separates "the automation broke" from "nobody was watching," and in a postmortem that distinction matters.

## Why interviewers ask this

This question is a proxy for incident response maturity, not TLS trivia. Interviewers want to see that you reach for the fastest safe mitigation first instead of trying to architect a perfect fix mid-outage, that you understand the blast radius runs through the load balancer, and that you think about evidence and accountability after the fire is out, not just during it.

## Follow-ups to expect

**How would you have prevented this in the first place?** Point to automated renewal with monitoring on the renewal job itself, and an outside check on the expiry date the live site actually serves. The second one catches a renewal that worked but was never loaded. It matters more each year: Let's Encrypt's default lifetime drops from 90 to 64 days on 10 February 2027, and the maximum for any new public certificate drops from 200 to 100 days on 15 March 2027. Let the client decide when to renew instead of hardcoding an interval such as every 60 days.

**Why update the load balancer config first?** Because that's typically where TLS terminates and where the user-facing impact lives, so getting the new cert active there restores service even if other layers still need updates.

**What if domain validation isn't already set up?** That's the gap that turns a minutes-long fix into a much longer one, so part of the answer is making sure validation is pre-configured before you ever need an emergency cert.

## The common wrong answer

The weak answer jumps straight to "renew the certificate" and stops there, without checking whether it already renewed or saying how it gets deployed without downtime or what happens to the load balancer in the meantime. Candidates also tend to skip the logging and accountability angle entirely, treating the incident as over once the new cert is live instead of thinking about what they'll need to show in the retro.
