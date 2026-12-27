---
title: Terraform Workspaces - Multi-Environment Management
description: How Terraform workspaces manage dev, staging, and prod from one codebase, and why shared backends still worry interviewers.
date: 2026-10-22
updated: 2026-12-27
keywords: terraform, devops interview questions, terraform workspaces, terraform multi environment management, terraform workspaces vs folders, terraform state isolation
category: terraform
youtube: 9zoeMmxEHew
---

Every team eventually asks how to stop maintaining three near-identical copies of the same Terraform code for dev, staging, and prod. It's a staple interview question because it tests whether you understand Terraform's state model, not just its syntax.

## The answer interviewers want

Terraform workspaces let you reuse identical code while keeping separate state files per environment. Each workspace maintains its own infrastructure state, so applying changes in `dev` doesn't touch what's tracked for `prod`. The real resources can still clash if both use the same names in the same account, so put the workspace name in them.

You create a workspace with `terraform workspace new dev` and switch between them with `terraform workspace select prod`. Inside your configuration, you use `terraform.workspace` to drive environment-specific values, things like instance sizes, counts, or tags, without branching your code.

Here's the part that trips people up in interviews: workspaces all share the same backend. If your backend is an S3 bucket, every workspace's state lives in that same bucket, under `env:/<workspace>/<key>` unless you change the prefix. The default workspace sits at the key itself. That's not the same as full isolation. HashiCorp's own docs say workspaces aren't appropriate for deployments that need separate credentials and access controls. The usual answer for prod is a directory per environment that calls shared modules, each with its own backend and its own credentials.

If you mention locking, use the current method. The S3 backend locks with a file in the bucket when you set `use_lockfile = true`. The old DynamoDB lock table is deprecated and will be removed in a future minor version of Terraform.

So the strong answer is: workspaces are great for keeping code DRY and spinning up ephemeral or lower-stakes environments quickly, but for prod isolation, use separate backends and credentials.

## Why interviewers ask this

They're checking whether you understand that "same code" and "isolated infrastructure" are two different problems. A lot of candidates can recite the workspace commands but don't realize the backend is shared, which is exactly the kind of gap that causes a bad day in production.

## Follow-ups to expect

**What's the actual risk of workspaces sharing a backend?** In a simple setup, anyone who can write the dev state can read and write the prod state too, and state can hold secrets. S3 policies can limit each state path, but you'd still have to pick the right workspace every time.

**When would you choose separate backends over workspaces?** For prod, or anywhere you want a hard boundary: different S3 buckets, different credentials, different blast radius if something goes wrong.

**How do you avoid accidentally applying to the wrong environment?** Being deliberate about checking `terraform workspace show` before running `apply`, and in practice, many teams reduce this risk by using separate backends for sensitive environments instead of relying on workspace switching.

**Can you delete a workspace that still has resources?** Only with `-force`, and then the resources keep running with nothing tracking them. Run `terraform destroy` in that workspace first, switch to another one, then delete it.

## The common wrong answer

Candidates often describe workspaces as giving full environment isolation, listing the commands correctly but stopping there. That misses the shared-backend caveat entirely, which is usually the detail the interviewer is actually listening for.
