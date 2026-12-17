---
title: Terraform Drift Detection: Find It, Then Accept or Revert
description: A worked Terraform drift example: detect a console change with a scheduled plan, decide whether to accept or revert it, and see what plan can't find.
date: 2026-10-22
updated: 2026-12-17
keywords: terraform drift detection, infrastructure drift, terraform plan refresh-only, terraform detailed-exitcode, detect terraform drift, iac interview questions
category: iac
youtube: g93Q2qx1jvU
---

Drift is when real infrastructure no longer matches what Terraform has on record, usually because someone changed it by hand. You find it by running a plan on a schedule. The harder part is deciding whether the change was a mistake or a fix somebody needed.

## The answer interviewers want

Run a read-only plan against every production state on a schedule, not only when someone opens a pull request. Alert when it finds changes, and treat a failed plan as its own alert, since a check that can't run tells you nothing.

Then look at each change before acting on it. Reverting automatically sounds tidy until it undoes the emergency change that's keeping production up.

## One drift, start to finish

The code says this:

```hcl
resource "aws_instance" "web" {
  ami           = var.ami_id
  instance_type = "t3.small"
}
```

During an incident, someone resizes the instance to `t3.large` in the console and forgets to mention it.

**Detect it.** `-refresh-only` compares state with what the provider reports now, and leaves changes to your resource code out of it:

```bash
terraform plan -refresh-only -detailed-exitcode -input=false
```

```text
  # aws_instance.web has changed
  ~ resource "aws_instance" "web" {
        id            = "i-0abc123def4567890"
      ~ instance_type = "t3.small" -> "t3.large"
    }
```

The exit code is what your scheduled job reads: 0 for no changes, 1 for an error, 2 for changes found.

**Accept it**, if the bigger size was needed. Change the code to `t3.large` and open a pull request. A normal `terraform plan` should now show nothing to do. Updating state alone with `terraform apply -refresh-only` isn't enough, because the next normal plan would still try to go back to `t3.small`.

**Revert it**, if it was a mistake. Run a normal `terraform plan`, check that it goes from `t3.large` to `t3.small` and touches nothing else, then apply. For this resource that stops and starts the instance, so pick the time. "Just re-apply" can be an outage.

## The scheduled job

```bash
set -eu
terraform init -input=false

code=0
terraform plan -refresh-only -detailed-exitcode -input=false \
  -lock-timeout=5m -out=drift.tfplan || code=$?
if [ "$code" -ne 0 ] && [ "$code" -ne 2 ]; then echo "plan failed"; exit 1; fi

terraform show -json drift.tfplan > drift.json
count=$(jq '[.resource_drift[]? | select(.change.actions != ["no-op"])] | length' drift.json)
if [ "$count" -gt 0 ]; then echo "$count drifted"; exit 2; fi
echo "no drift"
```

The script counts drifted resources because exit code 2 can also mean that only an output changed. It leaves out `no-op` entries, which are resources that only changed address, for example through a `moved` block.

Give it read-only cloud credentials, plus permission to write the state lock. `-lock-timeout=5m` makes it wait for a running apply, so it doesn't compare against a half-finished one. The plan files and their output can include sensitive values, so don't keep them as build artifacts, and send a link to the job and not the full text to a chat channel.

Once a day suits most stacks. Run it more often for the few where a manual change would hurt, as long as you stay inside the provider's API rate limits.

## Where this check falls short

- **Resources Terraform never managed.** A security group created by hand isn't in state, so no plan will mention it. You need an inventory or a service such as AWS Config for that.
- **Attributes you told Terraform to ignore.** `ignore_changes` stops a normal plan from putting a value back. A refresh-only plan can still report the difference, so an autoscaling group's desired capacity may show up as drift every day. If you filter it out, filter only that attribute, so you still hear about it when somebody deletes the group.
- **Why it changed.** The plan shows what's different. CloudTrail or your cloud's audit log shows who did it.

On tools: HCP Terraform can run drift checks for you about once a day. `driftctl` still comes up in interviews, but it's in maintenance mode, so don't build something new on it. Checkov scans code for misconfiguration and doesn't look for drift at all.

## Why interviewers ask this

It shows whether you've looked after infrastructure for longer than one apply. The detection half is easy to read about. The accept-or-revert half is where experience shows.

## Follow-ups to expect

**How do you stop drift from happening?** Take away console write access by default, keep an audited emergency role, and make the pipeline fast enough that people don't need to go around it. Detection is for what gets through anyway.

**A normal plan shows changes, but nobody touched anything. What else could it be?** Code that was merged and never applied, a provider upgrade that changed a default, or a data source that returned something new. That's why the scheduled job uses `-refresh-only`.

**How does this work across 20 accounts?** One state per account and a loop that reports clean, drifted and failed separately. There's a script for it in [Terraform monorepo for 20 AWS accounts](/blog/terraform-mono-repo-20-aws-accounts).

## The common wrong answer

Describing the deploy pipeline: review, plan, apply on merge. That checks your changes on their way in. It says nothing about a change somebody else made on a Tuesday, in a repository nobody deploys for three weeks.
