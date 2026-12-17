---
title: Migrate from Terraform to OpenTofu: Steps and Rollback
description: Move a Terraform configuration to OpenTofu step by step: inventory, state backup, a no-change plan, the first apply, shared state order and how to roll back.
date: 2026-10-22
updated: 2026-12-17
keywords: migrate terraform to opentofu, terraform to opentofu migration, opentofu migration guide, opentofu rollback, terraform opentofu state compatibility, terraform interview questions
category: terraform
youtube: yU9TnBx4x5k
---

Moving one configuration from Terraform to OpenTofu takes a few commands. The work is in the order: back up state first, get a plan with no changes before you apply anything, and know how you'd go back.

Whether you should move at all is a separate question, covered in [OpenTofu vs Terraform](/questions/opentofu-vs-terraform-should-you-switch).

## The answer interviewers want

Treat it like any other production change. Pick a low-risk configuration, pin both tool versions, back up state, run `tofu init` and `tofu plan`, and go ahead only if the plan shows what Terraform's plan showed. Then apply, make one small change to prove the whole path works, and move on to the next configuration. Configurations that read other configurations' state go first.

## Before you start

| Check | Why it matters |
|---|---|
| A clean `terraform plan` today | If Terraform already wants to change something, you can't tell its changes from OpenTofu's |
| The Terraform version in use | Newer Terraform releases may have written state or use syntax that OpenTofu doesn't support |
| `required_version` in the code | OpenTofu checks this constraint against its own version, so a tight pin can block `init` |
| `terraform_remote_state` data sources | They set the order of the migration |
| Every place that runs `terraform` | CI jobs, wrappers, pre-commit hooks, policy checks, people's laptops |

## The migration, one configuration at a time

**1. Freeze changes and back up.** Stop other applies on this configuration, commit the code including `.terraform.lock.hcl`, and save a copy of the state somewhere with the same access controls as the original. State often contains secrets.

```bash
terraform plan -detailed-exitcode   # exit code 0 means nothing to change
backup=$(mktemp ~/pre-tofu.XXXXXX)   # a new file that only you can read
terraform state pull > "$backup" && jq -e '.serial, (.resources | length)' "$backup"
```

The last command should print two numbers, the state's serial and how many resources it holds. If it doesn't, you have no backup yet. If the bucket behind an S3 backend is versioned, note the current object version too. It's the simplest way back.

**2. Initialise and plan with OpenTofu.**

```bash
tofu init
tofu plan
```

By default, `tofu init` downloads providers from the OpenTofu registry, so expect `.terraform.lock.hcl` to change. Review that diff like any other. The plan should say there are no changes. If it doesn't, stop here. Your infrastructure and state haven't been touched. Compare the provider versions first, then the variables and the workspace.

**3. Apply, then prove it.** Run `tofu apply` even though there's nothing to change, so that state is written in OpenTofu's format if an update is needed. Then change something harmless, such as a tag, and take it through your normal review and pipeline.

**4. Switch the pipeline and block the old path.** Change the CI job, then make sure nobody runs `terraform apply` on this state from a laptop out of habit.

## Configurations that read each other's state

Say `network` publishes a VPC ID, and `app` reads it with `terraform_remote_state`. Move `app` first. OpenTofu can read state that Terraform wrote, but Terraform isn't guaranteed to read state that OpenTofu wrote. If you moved `network` first, `app` could stop planning.

So: readers first, the configurations they read from last.

## Rolling back

How easy it is depends on how far you got.

- **Only `init` and `plan` were run.** Restore the lock file from Git, run `terraform init` and `terraform plan`, and carry on. State was never touched.
- **You applied, but no infrastructure changed.** Run `terraform plan` first. If Terraform can't read the state, keep changes frozen and bring back the earlier copy in the backend itself, for example the previous version of the S3 object. `terraform state push` doesn't help here, even with `-force`: it reads the current state first and stops with the same error.
- **You applied real changes.** The backup no longer describes what's running. Restoring it makes Terraform forget whatever was created since, so those resources have to be imported or removed by hand. After this point, fixing forward is usually safer.

Two things make going back harder: turning on state encryption, and using syntax Terraform doesn't have. Leave both until you're sure you're staying.

## Why interviewers ask this

They want a migration plan with a stop condition. Anyone can list the commands. Saying "a plan with any unexpected change means we don't apply", and knowing when the backup stops being useful, is what shows you've moved something that mattered.

## Follow-ups to expect

**How would you do this across 50 configurations?** Build the dependency order from the `terraform_remote_state` references, start with a low-risk reader, and keep a list of which tool owns which state. Do it in batches, because a half-migrated estate is confusing to be on call for.

**What if a provider isn't in the OpenTofu registry?** Most public ones are. For private providers, check that your own registry or mirror works with `tofu init` before you schedule anything.

**Does anything change for module authors?** If a module is used by teams on both tools, keep it to syntax both support and test it with both.

## The common wrong answer

"Back up state, swap the binary, done." The backup is the right instinct, but without a no-change plan and a decision about when to stop, it's only a file you hope you won't need.
