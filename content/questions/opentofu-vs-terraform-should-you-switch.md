---
title: OpenTofu vs Terraform: Should You Switch in 2026?
description: OpenTofu vs Terraform in 2026: what the license allows, where the features differ, three example teams with three different answers, and what to check first.
date: 2026-10-22
updated: 2026-12-17
keywords: opentofu vs terraform, terraform vs opentofu, should i switch to opentofu, opentofu vs terraform 2026, terraform license change, terraform interview questions
category: terraform
youtube: zp-BEXNQLBM
---

For most teams, nothing forces a switch. Terraform's license still lets you manage your own infrastructure, and OpenTofu runs most existing configurations unchanged. The decision comes down to three things: whether the license is a problem for what you sell, whether you need a feature only one of them has, and which platform your runs depend on.

## The answer interviewers want

In August 2023 HashiCorp moved Terraform from the open source MPL license to the Business Source License (BSL), which restricts offering it to customers inside a product that competes with HashiCorp's paid ones. A group of companies forked the code as it stood under the MPL, and that fork is OpenTofu, now run under the Linux Foundation.

They still share the HCL language, the provider model and the way state works. Since the fork, each has added things the other doesn't have, so "drop-in replacement" was more accurate in 2023 than it is now.

A good answer then names the inputs to the decision instead of picking a favourite:

1. **License.** Running Terraform on your own infrastructure is allowed. If your product hosts or embeds Terraform for customers, ask your legal team.
2. **Features you'd use.** See the table below.
3. **Where runs happen.** HCP Terraform runs Terraform. If your policies and approvals live there, switching tools means replacing them. The private registry and state storage are separate decisions.
4. **The cost of moving.** It's low for one repository and real for fifty, because of state shared between them.

## Where they differ

| | Terraform | OpenTofu |
|---|---|---|
| License | BSL since August 2023 | MPL 2.0 |
| Who decides the roadmap | HashiCorp, now part of IBM | A Linux Foundation project with a steering committee |
| State encryption by the tool itself | No, you rely on the backend's encryption | Yes, for state and plan files |
| `for_each` on provider configurations | Only in HCP Terraform Stacks | Yes, since 1.9 |
| Managed platform from the same vendor | HCP Terraform, including Stacks | None, third-party platforms support it |
| Native S3 state locking | Yes | Yes |

Check the current release notes of both before you quote this in an interview. The gap moves every few months.

## Three teams, three answers

**A 12-person company with two AWS accounts and an S3 backend.** No license problem and no missing feature. Staying is fine, and so is switching. The honest recommendation is to leave it alone until there's a reason.

**A company that sells a hosted infrastructure platform and runs Terraform for its customers.** This is the kind of case the license was written about. Legal has to decide whether the platform competes with HashiCorp's paid products. If it does, OpenTofu is the likely result.

**A bank that must encrypt state with its own keys before it leaves the runner.** Encryption in the bucket doesn't meet that, even with a customer-managed key, because it happens after the state arrives. OpenTofu can encrypt state on the runner before uploading it, so this one is a feature decision.

## What to check before you switch

- Scripts, pipeline steps and wrappers that call the `terraform` binary by name.
- Configurations that read each other's state through `terraform_remote_state`.
- Features only Terraform has, such as Stacks.
- Whether your CI platform, policy checks and editor tooling support `tofu`.

The actual procedure, including how to back out, is in [how to migrate from Terraform to OpenTofu](/questions/terraform-vs-opentofu-2026-migration-guide). If Pulumi is also on the table, see [Terraform vs OpenTofu vs Pulumi](/questions/terraform-vs-opentofu-vs-pulumi-iac-showdown-2026).

## Why interviewers ask this

They want to hear you separate a licensing decision from a technical one. Plenty of people have an opinion about the fork. Fewer can say what the license restricts, or name one thing that would stop a migration at their last company.

## Follow-ups to expect

**Does the BSL mean we have to pay?** No. Using the Terraform CLI for your own infrastructure doesn't need a paid license. The restriction is on offering it to others in competition with HashiCorp's products.

**Can we run both for a while?** On separate configurations, yes. Don't alternate between them on the same state, because OpenTofu can write something Terraform won't read, encrypted state being the obvious case.

**Would the team need retraining?** Very little. The language, plan and apply, modules and state all carry over.

## The common wrong answer

"They're the same, just swap the binary." It was close to true right after the fork. It skips the pipelines, the shared state and the features that have moved apart since. The opposite mistake is recommending a switch on principle without naming one thing the team would gain.
