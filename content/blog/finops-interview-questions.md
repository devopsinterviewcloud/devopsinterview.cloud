---
title: FinOps Interview Questions for Cloud Engineers
description: FinOps interview questions for cloud engineers, with worked numbers for a cost-allocation dispute, a Savings Plan commitment and a cost-per-order calculation.
date: 2026-12-31
keywords: finops interview questions, finops interview questions and answers, finops scenario based interview questions, cloud cost optimization interview questions, savings plans interview questions, finops engineer interview
topic_id: K21
---

FinOps interview questions for cloud engineers are often small case studies: here's a bill, here are two teams who disagree about it, what do you do? This post works through three of them with numbers: a cost-allocation dispute, a commitment decision and a unit cost. Shorter questions on tagging, rightsizing and cost spikes follow.

All the figures below are invented for practice, including the discount rate. The method is what you'd reuse.

## How do you settle a cost-allocation dispute between two teams?

**The setup.** Three teams share one Kubernetes cluster. Its nodes cost $24,000 a month and provide 600 vCPUs. Finance splits the bill by CPU requests, and Checkout objects: it uses less CPU than Search but pays twice as much.

| Team | vCPUs requested | vCPUs used (average) |
|---|---|---|
| Checkout | 300 | 120 |
| Search | 150 | 150 |
| Batch | 50 | 130 |

Start by showing what each rule does to the same bill:

| Team | Split by requests | Split by usage | Split by the larger of the two |
|---|---|---|---|
| Checkout | $14,400 | $7,200 | $12,000 |
| Search | $7,200 | $9,000 | $6,000 |
| Batch | $2,400 | $7,800 | $5,200 |
| Unallocated | $0 | $0 | $800 |

Both simple rules have a flaw. Splitting by usage lets Checkout reserve 180 vCPUs it doesn't use, which the scheduler can't reserve for anyone else, and hands part of that cost to its neighbours. Splitting by requests lets Batch request 50, use 130 and pay for 50.

The third column charges each team for whichever is larger, at $40 per vCPU ($24,000 / 600). The three teams account for 580 vCPUs, so 20 are left unallocated, which is $800. That isn't the same as unused CPU: average use is only 400 of the 600. AWS uses the same idea in [split cost allocation data for EKS](https://docs.aws.amazon.com/cur/latest/userguide/example-split-cost-allocation-data.html), where a pod's allocated capacity is the maximum of what it used and what it reserved.

I'd recommend the third rule and give Checkout a straight answer: you're right that requests alone overcharged you, but $7,200 of your $12,000 is capacity you reserved and didn't use.

This example is simplified in two ways, so say so. It uses monthly averages, which hide peaks, where AWS's version works per pod and per hour. It also ignores memory, which should be priced alongside CPU. And if the three allocations had added up to more than 600, you'd scale them down so the charges still match the bill.

### Who pays for the unallocated $800?

There are two defensible answers. Leave it with the platform team, which controls node sizes and autoscaling and can reduce it. Or spread it in proportion to each team's allocation, so the full bill is recovered. I'd leave it with the platform team while teams are still learning to trust the numbers, and show it as its own line either way.

### Checkout cuts its requests to 160 vCPUs. How much does the company save?

Possibly nothing, and this is the follow-up to prepare for. Checkout's charge falls by $5,600 (140 vCPUs at $40), but if usage stays the same and the same nodes keep running, the bill is still $24,000 and the unallocated line grows from $800 to $6,400.

The company saves only when it pays for less: fewer nodes, smaller ones or cheaper ones, whether an autoscaler or a person makes the change. Even then, check commitments. If the removed nodes were covered by a Savings Plan and nothing else picks up that coverage, you keep paying for it. Report the allocation change and the bill change as two separate numbers.

The [200-node cluster cost walkthrough](/blog/kubernetes-cost-optimization-200-node-cluster) covers the second half of that job, getting from lower requests to fewer nodes.

## How do you decide how much to commit to a Savings Plan?

**The setup.** Your eligible compute, priced at on-demand rates, follows the same pattern every week. Assume a flat 30% discount for a one-year plan. How much do you commit?

| Hours per week | On-demand cost per hour |
|---|---|
| 60 (nights, weekends) | $40 |
| 68 (working day) | $60 |
| 40 (peak) | $100 |

That adds up to $10,480 a week on demand, an average of about $62 an hour.

First, get the units right. An AWS Savings Plan commitment is stated in dollars per hour at the *discounted* rate. Covering $40 an hour of on-demand usage takes a $28 commitment. Commit $40 and you've covered about $57 of usage, which is more than you run at night.

Second, unused commitment doesn't roll over: [each hour's commitment can only be used within that hour](https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html). So averages mislead, and you have to work hour by hour. Here are three candidates:

| Hourly commitment | Most on-demand usage it can cover per hour | Coverage | Utilization | Weekly saving | Weekly saving if every hour's usage falls 25% |
|---|---|---|---|---|---|
| $28 | $40 | 64% | 100% | $2,016 | $1,416 |
| $42 | $60 | 85% | 88% | $1,824 | $204 |
| $70 | $100 | 100% | 62% | -$1,280 | -$3,900 |

Coverage is the share of eligible spend, valued at on-demand rates, that the plan covers. Utilization is the share of the commitment you actually used. A dashboard that rewards coverage alone would pick the worst row.

The reason $42 loses to $28 is the break-even point. With a 30% discount you pay 70 cents for every dollar of usage covered, so each extra slice of commitment has to be in use at least 70% of the time. The slice between $40 and $60 is busy for 108 of 168 hours, or 64%, so buying it costs money.

I'd commit $28 at most. If a migration or a rightsizing project is about to shrink the baseline, I'd buy less now and add another layer once usage settles. Smaller purchases spread over time also mean the plans don't all expire on the same day.

### What would you check before buying?

- **Existing commitments.** On AWS, EC2 Reserved Instances apply first, then EC2 Instance Savings Plans, then Compute Savings Plans. Size the new plan on what's left.
- **Real rates.** The discount varies by instance family, Region, term and payment option, so the flat 30% has to be replaced with actual prices.
- **Who gets the benefit.** In an AWS organization, a plan covers the owning account's usage first and then, by default, other accounts with sharing turned on. That affects your allocation report, so agree on it with finance. The [landing zone interview questions](/blog/aws-landing-zone-interview-questions) go into account structure.

### Can you undo the purchase?

Assume you can't, and know the exceptions:

| Commitment | Way out |
|---|---|
| AWS Savings Plan | [Return](https://docs.aws.amazon.com/savingsplans/latest/userguide/return-sp.html) within seven days and in the same calendar month (UTC), if the plan is active and the commitment is $100 an hour or less. There's also a cap on the number of returns, and AWS lists a few other restrictions |
| Google Cloud CUD | [Can't be cancelled](https://docs.cloud.google.com/docs/cuds-multiprice) |
| Azure savings plan | [Can't be cancelled](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/cancel-savings-plan) or exchanged |
| Azure reservation | [Refundable for eligible types](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/exchange-and-refund-azure-reservations), up to $50,000 of cancelled commitments across the billing scope in a rolling 12 months |

The units differ too. Google's newer spend-based CUDs are sized on discounted spend, like AWS, while CUDs still on the older model are sized on on-demand spend. Check which one you're buying before you type a number.

For the choice between products, see [Reserved Instances vs Savings Plans](/questions/aws-reserved-instances-vs-savings-plans-which-to-choose).

## The cloud bill rose 43%. Is that a problem?

**The setup.** An ordering platform cost $42,000 in March and $60,000 in June. The CFO wants to know what went wrong. You find the order counts and split the bill into costs that move with orders and costs that don't:

| | March | June |
|---|---|---|
| Fixed cost (clusters' minimum size, databases, monitoring) | $18,000 | $20,000 |
| Variable cost (request-driven compute, queues, data transfer) | $24,000 | $40,000 |
| Total | $42,000 | $60,000 |
| Orders | 1,200,000 | 2,000,000 |
| **Cost per 1,000 orders** | **$35.00** | **$30.00** |
| Variable cost per 1,000 orders | $20.00 | $20.00 |

The bill rose 43% while orders rose 67%, so each order got about 14% cheaper. Of the $18,000 increase, $16,000 is what 800,000 extra orders cost at $20 per 1,000. The other $2,000 is fixed cost, and the table doesn't say why it rose, so that's the part to go and ask about.

Variable cost per 1,000 orders stayed at $20, so the whole improvement came from spreading fixed cost over more orders. A flat $20 can also hide changes that cancel out, such as a better rate offsetting heavier requests, so check usage and price separately before you say anything about efficiency. If orders fell back to 1.2 million and the fixed cost stayed at $20,000, the unit cost would climb to about $36.67, higher than in March.

The split also gives you a forecast. At 3 million orders, with fixed cost unchanged, you'd expect $20,000 + (3,000 x $20) = $80,000, or about $26.67 per 1,000. Say what would break that estimate: a database that needs a bigger tier, or a volume discount that starts to apply.

### How do you choose the unit?

Pick something the business already counts and the team can influence: orders, active customers, processed documents. Cost per vCPU is useful for engineers comparing nodes, but it can fall while the cost of serving a customer rises. Keep the definition fixed, including which shared costs are in it, or the trend means nothing.

## What does tagging fix, and what does it miss?

Tags tell you who owns a resource that has one owner. They don't split a shared one. A `team` tag on a cluster's nodes says nothing about which namespace used them, and a tagged NAT gateway still carries several teams' traffic. Those need usage data, as in the first exercise.

On AWS there's also a timing trap. A user-defined tag appears in billing data only after you [activate it as a cost allocation tag](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/activating-tags.html). You can request a [backfill](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/cost-allocation-backfill.html) covering up to the previous 12 months, but it only changes whether the tag key was active. Usage from before the resource was tagged stays untagged.

For which tags to require and how to enforce them, see [a cloud cost tagging strategy](/questions/cloud-cost-tagging-strategy-that-actually-works).

## Should you rightsize or buy commitments first?

Rightsize first where you can do it soon, because a commitment sized on waste can outlive it: once the waste is gone, you're still paying for the commitment unless other eligible usage takes it up. The 25% column in the Savings Plan table shows the effect: the $42 plan's saving nearly disappears.

If rightsizing will take months, don't pay full on-demand rates while you wait. Commit to the part of the baseline you're confident will survive, and leave the rest.

Be careful with the evidence as well. AWS Compute Optimizer looks at the last 14 days by default, which can miss a month-end job, and it needs the [CloudWatch agent](https://docs.aws.amazon.com/compute-optimizer/latest/ug/ec2-metrics-analyzed.html) or another configured metrics source to see memory use on EC2. An instance at 10% CPU may be sized for memory. Change one, watch latency and errors, and keep the rollback ready.

## Daily spend doubled overnight. What do you do first?

1. **Narrow it down.** Group cost by service, account, Region and usage type, and find the line that moved.
2. **Match it to a change.** Compare the start time with deploys, config changes and traffic. Billing data lags, so use service metrics for the last few hours.
3. **Decide how urgent it is.** Compare the extra spend with the budget, check whether it's still growing, and ask what could be causing it. A small increase that doubles every hour, or one that might be a leaked key, is urgent already.
4. **Contain it with the owner.** Cap the autoscaler, pause the job or roll back. Don't delete resources you don't understand.
5. **Close the gap.** Add the alert or limit that would have caught it sooner.

Know the limits of the tooling: AWS says Cost Anomaly Detection can take [up to 24 hours](https://docs.aws.amazon.com/cost-management/latest/userguide/manage-ad.html) to detect an anomaly after the usage occurs. For anything that can burn money quickly, alert on the technical signal too, such as node count, request rate or tokens consumed.

You can practise this one in the browser. The token-cost incident in our [free incident labs](/labs) gives you a cost spike with flat traffic and asks you to find the cause.

## How should you answer FinOps interview questions?

- Ask what the number includes: on-demand or discounted rates, shared costs, one account or all of them.
- State your assumptions, then do the arithmetic out loud.
- Separate moving a cost between teams from removing it from the bill.
- Name who has to agree. A split that finance or an engineering team rejects won't last.

If the conversation turns to process and stages, [the FinOps maturity model](/questions/finops-maturity-model-crawl-walk-run) covers that part.

## Interview questions this covers

- How would you split the cost of a shared Kubernetes cluster between teams?
- How do you size a Savings Plan, and when does higher coverage lose money?
- What is the difference between commitment coverage and utilization?
- The bill went up. How do you show whether that's growth or waste?
- Should you rightsize before buying commitments?

For more practice, browse [all the DevOps interview ebooks](/ebooks).

Cloud rounds often follow these with broader cost questions, such as cutting a cloud bill by 30% without hurting reliability, or building cost governance across several clouds. [Cloud Platforms: AWS, Azure & GCP Interview Questions](/ebooks/cloud-interview-mastery) works through 50 senior-level questions with worked answers, including a chapter on cost optimization and FinOps. It is one of the five books in the [DevOps Interview Mastery bundle](/ebooks/complete-devops-mastery-bundle), and every purchase includes the free Interview-Day Playbook with a 7-day and 24-hour prep plan and a 30-second answer framework.
