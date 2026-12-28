---
title: Blue Green Deployment Interview Questions: Rollback Traps
description: Blue green deployment interview questions answered through one release where the switch works, the schema has changed and switching back breaks checkout.
date: 2026-12-28
keywords: blue green deployment interview questions, blue green deployment interview questions and answers for experienced, blue green vs canary vs rolling deployment, blue green deployment database schema change, argo rollouts blue green, deployment strategy scenario based interview questions
topic_id: K09
---

Expect blue green deployment interview questions to reach one follow-up quickly: can you switch back? In a blue-green release you run two copies of the app, blue live and green new, test green, then point all new connections at it in one step. If green misbehaves, point them back. That last step is the hard part, because both copies usually share one database. The questions below follow a release where the switch works and the switch back doesn't.

## The scenario: the switch works, the rollback doesn't

The names and numbers here are an example. `orders-api` runs 10 pods of v41 (blue) against one PostgreSQL database. Release v42 (green) renames a column, and the pipeline runs the migration before it starts green:

```sql
ALTER TABLE orders RENAME COLUMN total TO total_amount;
```

- **14:00** The migration runs. Green starts.
- **14:05** Green passes its health checks and smoke tests. Traffic switches. Error rates look fine.
- **14:20** Support reports that v42 applies some discounts twice. Someone switches traffic back to blue.
- **14:21** Every blue query that names `total` fails with `column "total" does not exist`. Checkout is down.

A wrong discount has become an outage. The switch worked both times. Blue just can't read the schema any more.

There was an earlier clue. Blue was still serving users between 14:00 and 14:05 with the column already renamed, so the same errors came before the first switch. The team was watching green's dashboard and missed them.

## What do you do at 14:21?

Get back to a version that matches the schema, then deal with the discount bug.

1. **Make green safe first if you can.** If the discount sits behind a [feature flag](/questions/feature-flags-deploy-without-releasing), turn it off, then switch to green, which works against the current schema.
2. **If there's no flag, it's a judgment call.** Compare wrong charges on some orders with no checkout at all, and agree it with whoever owns the business side. Either way, ship a small fix forward.
3. **Find the affected orders.** Green took live traffic for about 15 minutes, and no traffic switch repairs the rows it got wrong.

Why not rename the column back? You can, and PostgreSQL does it without rewriting the table. At 14:21 traffic is already on blue, so it can stay there and blue recovers once the rename commits. Any query from green that names `total_amount` then starts failing. The rename needs an `ACCESS EXCLUSIVE` lock, so it can wait behind a long transaction while other queries on `orders` queue behind it. Choose it when green can't be made safe quickly, and stop green first.

## How do you keep blue able to take traffic back?

Make every schema change one the live version can already work with. That's the expand and contract pattern: add the new structure, move the code over, and remove the old structure in a later release. For the rename, the order looks like this:

| Release | Schema | App behavior | Safe to switch back one release? |
|---|---|---|---|
| Before v42 | Add nullable `total_amount` | v41 ignores it | Nothing to switch yet |
| v42 | Both columns | Reads `total`, writes both | Yes, v41 still finds a correct `total` |
| Between, once no v41 pod can write | Backfill `total_amount` where it's missing or no longer matches `total` | No change | Yes, but repeat the backfill if v41 wrote anything |
| v43 | Both columns | Reads `total_amount`, writes both | Yes, v42 still finds a correct `total` |
| v44 | Both columns, `total` no longer required | Reads and writes `total_amount` only | Yes, to v43. v42 would find `total` missing or stale on orders v44 wrote |
| Later, once nothing still reads or writes `total` | Drop `total` | No change, still v44 or newer | Yes, down to v44. v43 still writes `total` |

Check each version you might go back to separately: a safe step from v44 to v43 doesn't make v42 safe. Dropping `total` rules out v43 and everything before it, so wait until you're sure you won't need them.

Compatible columns aren't enough on their own. If green writes a new status such as `partially_refunded` into an existing text column, the schema hasn't changed at all, and blue can still crash on the first row it doesn't recognize. Writes count too: a new `NOT NULL` column with no default rejects blue's inserts even if its reads work. The test is whether the old version can **read and write** against the schema and data the new version leaves behind.

You can check that in CI. This sketch assumes both images carry their own migration and test commands, and that `DATABASE_URL` is exported and points at a throwaway database with the live schema that the containers can reach:

```bash
set -euo pipefail
docker run --rm -e DATABASE_URL --entrypoint ./migrate "$NEW_IMAGE" up
docker run --rm -e DATABASE_URL --entrypoint ./integration-tests "$NEW_IMAGE" --keep-data
docker run --rm -e DATABASE_URL --entrypoint ./integration-tests "$LIVE_IMAGE"
```

The last line runs the live version's tests against the new schema, so the suite has to keep that schema and read and update rows the new version wrote. In our scenario, any test that reads `total` would have failed before 14:00. The check only covers the queries and rows those tests touch.

## Blue green vs canary vs rolling: which would you choose?

| | Rolling | Blue-green | Canary |
|---|---|---|---|
| How traffic moves | Gradually, as new pods become ready | All new connections in one step, once the switch propagates | A small share first, then more |
| Requests reaching a bad release | A growing share during the rollout | Nearly all of them once the switch takes effect | The canary's share until you stop |
| Extra capacity | `maxSurge`, 25% by default, rounded up | Up to a full second copy | The canary's pods, less any stable pods you scale down |
| Way back | Another rolling update | Switch back while blue is still running and compatible | Send the canary's share back to stable, scaling it up first if you shrank it |
| Needs | Nothing beyond a Deployment and good readiness probes | A switch and room for two copies | A way to limit the new version's share, and a signal to judge it by, ideally metrics per version |
| Versions running together | Yes | Yes | Yes |

When both versions share a database, all three strategies need the schema to work with old and new code during the overlap. A `Recreate` rollout avoids the overlap, and you pay for that with downtime.

Say `orders-api` takes 200 requests per second, a bug fails 4% of requests on the new version, and it takes 5 minutes to detect and reverse:

- **Blue-green:** 200 × 300 s × 4% = about 2,400 failed requests.
- **Canary at 5% of requests:** 10 per second reach the new version, so 10 × 300 × 4% = about 120.

(If each request is routed separately, more than 5% of users can hit the canary. Sticky routing limits that.)

Take an internal service at 2 requests per second. In 5 minutes a 5% canary sees about 30 requests and roughly one failure, which is too little to judge. That service is better off with blue-green and a proper smoke test, or a much longer canary.

Choose canary when a small share of your traffic is enough to learn from and you can see how the new version is doing. Choose blue-green when you want to test the full new stack before any user sees it, or want only a short period with both versions serving. Choose rolling for routine, low-risk changes. The [canary deployment question](/questions/canary-deployments-test-in-production-safely) covers what to watch while the share grows.

Capacity isn't only pods. If each pod holds a pool of 10 database connections, 10 blue and 10 green pods can hold 200. Check that against the database's connection limit before green starts.

## How do you switch traffic between blue and green?

| Where you switch | How it works | What to watch for |
|---|---|---|
| Kubernetes Service selector | Change the Service's `spec.selector` to match green's pod labels | Nodes pick up the change at slightly different times |
| Load balancer, ingress or Gateway API route | Move the route or its weights from blue's backend to green's | Green must be registered and healthy before it gets any weight |
| DNS | Change the record | Resolvers and clients cache the old answer, so some traffic stays on blue until those entries expire |

With DNS, switching back can be slow and uneven too, so prefer the other two when you need a fast way back.

Some work doesn't follow the switch:

- **Open connections.** A Service chooses a backend when a connection opens. A client holding a keep-alive or gRPC connection to a blue pod can carry on using it after the switch. Keep blue up while in-flight work drains, up to a deadline you set. [Kubernetes networking interview questions](/blog/kubernetes-networking-interview-questions) goes through that path.
- **Queues and schedules.** Queue consumers and in-process schedulers in green start with their pods, and CronJobs run on their own schedule, whatever the Service points at. If green reads blue's queue, it's processing production messages before the switch. Deploy workers separately, or keep them switched off in green until the switch.

## How do you run blue-green with Argo Rollouts?

Argo Rollouts replaces the Deployment with a `Rollout` and changes the Service selectors for you. The strategy block for `orders-api`:

```yaml
spec:
  replicas: 10
  strategy:
    blueGreen:
      activeService: orders-api
      previewService: orders-api-preview
      autoPromotionEnabled: false
      prePromotionAnalysis:
        templates:
          - templateName: orders-smoke-test
      postPromotionAnalysis:
        templates:
          - templateName: orders-error-ratio
        args:
          - name: hash
            valueFrom:
              podTemplateHashValue: Latest
      scaleDownDelaySeconds: 3600
```

Green comes up behind the preview Service, and the pre-promotion analysis runs against it. `orders-smoke-test` is a second AnalysisTemplate in the same namespace, not shown, that uses the `job` provider to run your smoke tests against `orders-api-preview`. With `autoPromotionEnabled: false` the rollout then waits for someone to run `kubectl argo rollouts promote orders-api`. After the switch, this template checks real traffic on the new pods:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata:
  name: orders-error-ratio
spec:
  args:
    - name: hash
  metrics:
    - name: error-ratio
      initialDelay: 2m
      interval: 1m
      count: 10
      successCondition: len(result) > 0 && result[0] < 0.01
      failureCondition: len(result) > 0 && result[0] >= 0.01
      failureLimit: 1
      provider:
        prometheus:
          address: http://prometheus.monitoring:9090
          query: |
            (sum(rate(http_requests_total{namespace="shop",pod=~"orders-api-{{args.hash}}-.*",status=~"5.."}[2m])) or vector(0))
            /
            sum(rate(http_requests_total{namespace="shop",pod=~"orders-api-{{args.hash}}-.*"}[2m]))
```

The metric, label and namespace names are examples. Check them against your own, because a wrong `status` label makes every release look healthy, and add a cluster label if one Prometheus endpoint covers several clusters. This allows one bad sample; a second fails the analysis, and Argo Rollouts aborts and points the active Service back at blue. With no traffic the query returns nothing or `NaN`, neither condition matches, and the measurement is inconclusive. By default that pauses the rollout with green still live, so alert on a paused rollout and have someone decide.

If you leave out [`scaleDownDelaySeconds`](https://argo-rollouts.readthedocs.io/en/stable/features/bluegreen/), blue's pods are kept for only 30 seconds after the switch, or until the post-promotion analysis succeeds if that takes longer. A clean run of this one takes about 11 minutes, so blue would be gone before the 14:20 ticket. By 14:20 the rollout is complete, so going back means applying the old spec again: quick while blue is still up, a fresh rollout once it isn't.

None of this would have caught our bug. A doubled discount returns HTTP 200, so the error ratio stays flat and nothing aborts. If something else had tripped the check, the controller would have switched to a blue that couldn't read the table. Automatic rollback only helps if blue can read and write the schema and data green leaves behind.

If Argo CD manages the Rollout, remember that Argo Rollouts never writes to Git. After an abort, Git still asks for v42. If v41 works with today's database, [revert the commit](/questions/gitops-rollback-how-to-revert-a-bad-deploy) as well. If it doesn't, as here, commit the fix forward instead. [Argo CD interview questions](/blog/argo-cd-interview-questions) covers sync and self-heal.

## How does Flagger do blue-green differently?

Flagger leaves your Deployment in place and creates a second one, `orders-api-primary`, which serves live traffic. When you change the original, Flagger treats it as the canary. Setting `iterations` in place of `stepWeight` and `maxWeight` turns the analysis into [blue-green](https://docs.flagger.app/usage/deployment-strategies): it tests the new pods for a fixed number of rounds, then promotes.

Flagger then copies the new spec onto the primary, waits for that rollout, and scales the canary down. (With a service mesh, the canary serves live traffic while the primary updates. With the plain Kubernetes provider, it doesn't.) No old version is left waiting on the side, so going back after promotion is a new release of the old spec. Argo Rollouts can keep blue running afterwards.

## When do you roll back, and when do you fix forward?

Ask these in order:

1. **Can the previous version read and write today's schema and data?** If not, switching back isn't available. Fix forward or turn the feature off.
2. **Is the previous version still running?** If yes, you skip pod startup, though the switch still has to propagate and open connections or cached DNS can lag. If not, add scheduling, image pulls and startup.
3. **Is the new version doing damage that grows with time?** If so, take the fastest safe option, even before you know the cause.
4. **What has already left the system?** Emails, charges and published events don't come back with the traffic.

Write the answer to the first question in the release notes before you deploy. At 14:20 the on-call engineer needed one line: "v42 renames `orders.total`; do not switch back to v41." The [5xx after deploy decision tree](/questions/5xx-errors-after-deploy-rollback-decision-tree) handles the case where errors are climbing and the cause is unknown.

## Blue green deployment interview questions this covers

- Blue-green, canary or rolling: how do you choose for a given service?
- Traffic has switched to green and the old version can't read the new schema. What now?
- How do you prove the previous version still works before you deploy?
- What still reaches blue after the switch, and what reaches green before it?
- How do Argo Rollouts and Flagger differ once the new version is promoted?

For more practice, browse [all the DevOps interview ebooks](/ebooks).

## Where to go next

[CI/CD & GitOps: Pipelines, GitOps & Progressive Delivery Interview Questions](/ebooks/modern-cicd-gitops) works through 50 senior-level questions with worked answers, including what breaks blue-green's instant rollback promise and how to run blue-green when the application has a shared database. It is one of the five books in the [DevOps Interview Mastery bundle](/ebooks/complete-devops-mastery-bundle), and every purchase includes the free Interview-Day Playbook with a 7-day and 24-hour prep plan and a 30-second answer framework.
