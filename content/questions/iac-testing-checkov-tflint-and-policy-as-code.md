---
title: IaC Testing - Checkov Tflint and Policy-as-Code
description: How to test Terraform and IaC with Checkov, Tflint, and custom OPA policy-as-code checks in CI pipelines before deployment, for DevOps interviews.
date: 2026-10-22
updated: 2026-12-27
keywords: iac, devops interview questions, iac testing interview questions, checkov terraform interview, tflint policy as code interview, infrastructure as code testing
category: iac
youtube: NXs_t0M-ioc
---

A Terraform apply that quietly grants admin access to every IAM user is the kind of incident that makes IaC testing a recurring interview topic. Interviewers want to know you have a repeatable pipeline that catches that before it ever reaches apply, not just a human reviewing a pull request.

## The answer interviewers want

Think of IaC testing as three layers that run in CI before `terraform apply`.

- `checkov -d .` scans your Terraform for security issues: overly permissive IAM policies, public S3 buckets, unencrypted resources, and similar misconfigurations. It fills in variables from their defaults and from files Terraform loads by itself, such as `terraform.tfvars`. A file you pass to Terraform with `-var-file` has to go to Checkov too, with `--var-file`.
- `tflint` catches best practice violations: deprecated syntax and unused declarations out of the box, plus provider-specific anti-patterns like invalid instance types once you enable that provider's ruleset plugin, things a security scanner isn't designed to flag.
- OPA (Open Policy Agent) policies run last, enforcing your own custom rules such as company-specific tagging standards, naming conventions, or restrictions that generic open source tools have no way of knowing about.

Run `tflint` and `checkov -d .` on the source first, because they're fast and don't need cloud credentials. Then create the plan and check that too, since it holds the values Terraform will actually use:

```bash
set -e  # stop at the first failed check

terraform init
tflint --init

tflint --var-file=prod.tfvars
checkov -d . --var-file prod.tfvars

terraform plan -var-file=prod.tfvars -out=tfplan
terraform show -json tfplan > tfplan.json
checkov -f tfplan.json
# run your OPA policies on tfplan.json here

terraform apply tfplan
```

Apply the saved plan, so what runs is what you scanned. The plan file and its JSON can contain secrets in plain text, so don't keep them as public build artifacts. Custom OPA policies catch the requirements only your org has, which a generic tool can't know about. Together these three layers give you a good chance of stopping a Terraform change that quietly grants admin access before it reaches production.

## Why interviewers ask this

This question is really about whether you treat IaC with the same rigor as application code. Interviewers are checking that you understand defense in depth: no single tool catches everything, and relying on manual review alone is how "admin for everyone" ends up deployed. They're also listening for whether you place these checks correctly in a CI pipeline rather than running them ad hoc on someone's laptop.

## Follow-ups to expect

- **What happens if a PR fails one layer but passes the others?** Treat each layer as its own required CI gate. A failure in any one of them should block the merge, since Checkov, TFLint, and OPA are each checking for a different category of problem.
- **Checkov passed, but the plan opens port 22 to everyone. How?** The default for the allowed range was private, and `prod.tfvars` changed it to `0.0.0.0/0`. Checkov only saw the default. Pass it the same variable file, or scan the plan JSON.
- **Can the plan still miss something?** Yes. Values that AWS only decides at apply time show up as unknown in the plan, so a policy can't check them. Write the policy to flag an unknown value instead of letting it pass.
- **Why not just use OPA for everything?** OPA is built for custom, organization-specific policy, not general security scanning. Checkov already ships with checks for known misconfigurations that you'd otherwise have to write and maintain yourself.
- **Where exactly do these checks run?** In CI before apply, as required gates: TFLint on the Terraform source, Checkov on the source and the plan JSON, and OPA on the plan JSON. Local runs give faster feedback, but CI is the enforcement point, not a post-deploy audit after the damage is done.

## The common wrong answer

Candidates often name a single tool, usually just a security scanner, and treat that as the whole answer. That misses the point: a generic scanner doesn't know your company's specific rules, and best-practice linting catches a different class of problems than security scanning does. The strongest answers describe layered checks wired into CI, each catching something the others would miss, not one tool run manually before a commit.
