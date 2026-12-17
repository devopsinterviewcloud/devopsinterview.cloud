---
title: Terraform Modules Interview Questions: Breaking Changes
description: Terraform modules interview questions worked through one breaking change, with versioning, moved blocks, upgrade tests, staged rollout, rollback and aliases.
date: 2026-12-17
keywords: terraform modules interview questions, terraform modules interview questions and answers, terraform module versioning, terraform scenario based interview questions, terraform module breaking change, terraform provider alias module
topic_id: K08
---

You own a module that other teams depend on. Its next version breaks them, and nothing in production may be replaced. The Terraform modules interview questions below follow one such migration, from a list of subnets to named ones, through design, rollout and rollback. If you want the definition of a module first, read [how Terraform modules make infrastructure reusable](/questions/terraform-modules-reusable-infrastructure).

## The scenario: a breaking change to a shared Terraform module

The numbers here are an example. A platform team publishes a `network` module to a private registry. The current release is 4.6.2, and 12 root modules call it: 1 sandbox, 4 dev, 4 staging and 3 production. It builds private subnets from a list:

```hcl
variable "private_subnet_cidrs" {
  type = list(string)
}

resource "aws_subnet" "private" {
  count      = length(var.private_subnet_cidrs)
  vpc_id     = var.vpc_id
  cidr_block = var.private_subnet_cidrs[count.index]
}

output "private_subnet_ids" {
  value = aws_subnet.private[*].id
}
```

Removing a CIDR from the middle of the list shifts every later CIDR to a new index, so Terraform can replace subnets nobody meant to touch. That's [the usual problem with count](/questions/terraform-for-each-vs-count-stop-using-count). The team wants callers to pass a map of named subnets instead. Availability zones are left out to keep the code short.

The plans and errors below come from running this example on Terraform 1.17.3 with a mocked AWS provider.

### 1. What exactly would this change break?

A module has three contracts with its callers: its inputs, its outputs and the resource addresses recorded in their state. This change breaks all three. The input becomes a map, the output is keyed by name, and `aws_subnet.private[0]` becomes something like `aws_subnet.named["app-a"]`. The third is easy to forget, and it's the one that destroys things.

| Change to a module | Breaks callers? |
|---|---|
| Add an optional input whose default keeps today's behavior | No |
| Add a required input, or rename or remove one | Yes |
| Change a default | Yes, if it changes the plan for callers who never set it |
| Rename or remove an output, or change its type | Yes, for callers that read it |
| Rename a resource and ship a `moved` block | No |
| Rename a resource without one | Yes, Terraform plans a destroy and a create |
| Require a newer Terraform or provider version | Yes, for callers still below it |
| Require another provider alias | Yes, every caller has to pass it |

## Terraform modules interview questions on versioning

### 2. Which version number does this release get?

With semantic versioning, two numbers. Release 4.7.0 adds the new input and output and keeps the old ones working. Release 5.0.0 removes the old ones. Callers migrate on 4.7.0, and 5.0.0 should then be an empty plan for them.

Without 4.7.0, each team would have to change inputs, outputs and state addresses in the pull request that takes the new code, with no version in between to go back to.

### 3. How should callers pin the module?

In a root module, pin an exact version and let a tool such as Renovate open the pull request that bumps it:

```hcl
module "network" {
  source  = "app.terraform.io/acme/network/aws"
  version = "4.6.2"

  vpc_id               = aws_vpc.main.id
  private_subnet_cidrs = ["10.20.0.0/20", "10.20.16.0/20", "10.20.32.0/20"]
}
```

Three details to know:

- **A range can move without a commit.** `~> 4.6` accepts 4.7.0 but not 5.0.0. The [dependency lock file](https://developer.hashicorp.com/terraform/language/files/dependency-lock) records providers only, so a clean CI runner installs the newest module version the range allows.
- **`version` works only with a registry source.** Put it next to a Git source and `terraform init` fails. With Git, pin through the URL, as in `?ref=v4.6.2`. A tag can be moved, so use a commit SHA where that matters.
- **Local paths have no version.** A module called by relative path is whatever is on disk, normally the same commit as its caller. [A Terraform monorepo for 20 AWS accounts](/blog/terraform-mono-repo-20-aws-accounts) covers that trade-off.

## How do you release a breaking change without breaking callers?

### 4. What goes into the 4.7.0 bridge release?

Both interfaces, side by side. The old resource keeps its address, and the new one sits next to it:

```hcl
variable "private_subnet_cidrs" {
  type       = list(string)
  default    = null
  deprecated = "Use private_subnets. Removed in 5.0.0, see UPGRADE-5.0.md."
}

variable "private_subnets" {
  type    = map(object({ cidr = string }))
  default = null

  validation {
    condition     = (var.private_subnets == null) != (var.private_subnet_cidrs == null)
    error_message = "Set exactly one of private_subnets and private_subnet_cidrs."
  }
}

resource "aws_subnet" "private" {
  count      = var.private_subnet_cidrs == null ? 0 : length(var.private_subnet_cidrs)
  vpc_id     = var.vpc_id
  cidr_block = var.private_subnet_cidrs[count.index]
}

resource "aws_subnet" "named" {
  for_each   = var.private_subnets == null ? {} : var.private_subnets
  vpc_id     = var.vpc_id
  cidr_block = each.value.cidr
}

output "private_subnet_ids" {
  value      = concat(aws_subnet.private[*].id, values(aws_subnet.named)[*].id)
  deprecated = "Use private_subnet_ids_by_name. Removed in 5.0.0."
}

output "private_subnet_ids_by_name" {
  value = { for name, subnet in aws_subnet.named : name => subnet.id }
}
```

The `null` defaults matter. With empty defaults, a caller who drops the old input and forgets the new one gets a valid plan that destroys every subnet. Here they get an error, and passing an empty list on purpose still works.

A caller who only bumps the version gets an empty plan plus a deprecation warning naming the replacement. After a caller migrates, the old output lists IDs in key order, which may differ from the original CIDR order, so anyone reading `private_subnet_ids[0]` should switch outputs in the same change.

This release assumes every caller already runs Terraform 1.15 or later, because older versions reject `deprecated` as an unsupported argument. (OpenTofu has had its own since 1.10.) If some callers are behind, replace the warning with a `check` block, which works from Terraform 1.5 and doesn't stop the run. The validation reads a second variable, which needs 1.9, so on older versions enforce that rule with an output `precondition`.

One trap in the module's own pipeline: Terraform doesn't allow deprecated outputs in a root module, so `terraform validate` run directly in the module's directory now fails. Validate a small example configuration that calls the module instead.

### 5. What does each caller have to change?

The input, any use of the old output, and the addresses. The module can't ship the `moved` blocks here, because only the caller knows that the first CIDR in their list is the one they'll call `app-a`. So the caller writes them:

```hcl
module "network" {
  source  = "app.terraform.io/acme/network/aws"
  version = "4.7.0"

  vpc_id = aws_vpc.main.id
  private_subnets = {
    app-a = { cidr = "10.20.0.0/20" }
    app-b = { cidr = "10.20.16.0/20" }
    db-a  = { cidr = "10.20.32.0/20" }
  }
}

moved {
  from = module.network.aws_subnet.private[0]
  to   = module.network.aws_subnet.named["app-a"]
}

moved {
  from = module.network.aws_subnet.private[1]
  to   = module.network.aws_subnet.named["app-b"]
}

moved {
  from = module.network.aws_subnet.private[2]
  to   = module.network.aws_subnet.named["db-a"]
}
```

The plan should list three moves and end like this:

```text
  # module.network.aws_subnet.private[0] has moved to module.network.aws_subnet.named["app-a"]
  # module.network.aws_subnet.private[1] has moved to module.network.aws_subnet.named["app-b"]
  # module.network.aws_subnet.private[2] has moved to module.network.aws_subnet.named["db-a"]
Plan: 0 to add, 0 to change, 0 to destroy.
```

Leave out the `moved` blocks and the same change plans 3 to add and 3 to destroy.

A plan with three zeros still has to be applied, because the new addresses reach the state only on apply. If a pipeline skips the apply, the destroy plan comes back as soon as someone tidies up the `moved` blocks.

A root module can move objects inside a module it installs from a registry or Git since [Terraform 1.3](https://github.com/hashicorp/terraform/blob/v1.3/CHANGELOG.md). For the basics, see [refactoring with moved blocks](/questions/terraform-moved-blocks-refactor-without-destroy).

### 6. How do you prove the upgrade is safe before anyone takes it?

Test the upgrade itself, since a test of the new version alone never sees old state. Terraform's [test framework](https://developer.hashicorp.com/terraform/language/tests) can apply the last release and then the new code against the same in-memory state. This needs Terraform 1.11 for `state_key`:

```hcl
mock_provider "aws" {}

run "released" {
  state_key = "network"
  module {
    source = "./before" # calls 4.6.2 with the old input
  }
}

run "migrated" {
  state_key = "network"
  module {
    source = "./after" # calls this branch with the new input and moved blocks
  }
  assert {
    condition     = output.subnet_ids == run.released.subnet_ids
    error_message = "The upgrade replaced subnets."
  }
}
```

`before` and `after` are two small configurations that output the subnet IDs in the same order. The mocked provider makes up a random ID for each object it creates, so matching IDs mean the objects were kept. Delete one `moved` block and the test fails. Put a run between the two that only bumps the version, to cover callers who change nothing else.

A mock can't tell you which changes the real provider would turn into a replacement or AWS would reject, so the sandbox still needs a real plan and apply.

## How do you move 12 callers over in stages?

### 7. What order do you go in, and what stops the rollout?

Each root module gets its own pull request, plan and apply:

| Stage | Callers | Go on when |
|---|---|---|
| 1 | Sandbox | The plan shows only moves, and a second plan after the apply is empty |
| 2 | 4 dev | Same check for each, and the upgrade guide covers whatever the teams asked |
| 3 | 4 staging | Same check, plus one routine change shipped on the new inputs |
| 4 | 3 production, one at a time | The previous one is applied and its next plan is empty |
| 5 | Publish 5.0.0 | No caller has an `aws_subnet.private` address in state or still uses the old input or output |

Let CI enforce part of this. In a migration pull request, fail the job if any resource would be created, changed or destroyed:

```bash
set -euo pipefail
rm -f tfplan   # never check a plan left over from an earlier run
terraform init -input=false
terraform plan -input=false -out=tfplan
terraform show -json tfplan |
  jq -e 'all(.resource_changes[]?;
    .change.actions == ["no-op"] or .change.actions == ["read"])'
```

A pure move shows up as `no-op` with a `previous_address`, so it passes. The check doesn't prove the moves are there or look at outputs, so a reviewer still reads the plan. The plan file and its JSON can both contain secrets, so don't publish them as build artifacts.

To find who's left, search your repositories for the module source, then run `terraform state list` in each root. A merged pull request doesn't prove the change was applied.

### 8. What happens to a caller who jumps straight from 4.6.2 to 5.0.0?

With the old arguments, `terraform init` stops with `Unsupported argument`, so nothing is touched. The risky moment comes after they fix the argument and any reference to the old output. If they skipped the `moved` blocks, the plan now says 3 to add and 3 to destroy.

On AWS that apply can fail partway: a new subnet can't overlap one that still exists in the VPC, and a subnet with network interfaces in it can't be deleted. Any unused subnet can be gone by then. The CI check from question 7 stops it earlier. With the same three `moved` blocks in place, the direct jump works and keeps every subnet.

### 9. How do you roll a caller back?

It depends on how far back you go:

- **5.0.0 to 4.7.0** is safe in this example. Both versions have `aws_subnet.named`, so putting the old version number back gives an empty plan.
- **4.7.0 to 4.6.2, after the migration is applied,** isn't. Version 4.6.2 needs the old input and output references back, and the state now holds `named["app-a"]`, which it doesn't declare. Restore only the code and Terraform plans to destroy all three subnets and create them again. You'd also have to list the CIDRs in their original order and swap the `moved` blocks for ones in the opposite direction.

So the bridge release also gives 5.0.0 somewhere safe to go back to. If a caller can't migrate yet and needs an urgent fix, release it as 4.7.1 so they don't have to take 5.0.0 to get it.

### 10. When can you delete the moved blocks?

In a root module, once every state that uses that configuration has been applied with them. If the same root serves several environments, that means all of them.

In a shared module, keep them. HashiCorp's [refactoring guide](https://developer.hashicorp.com/terraform/language/modules/develop/refactoring) calls removing one a breaking change, because a caller upgrading from an old version would get a destroy plan. It makes an exception for private modules where you're certain every user has applied the newer version.

## Module boundaries and composition questions

### 11. What belongs in one module?

Things that change together and share an owner. Subnets, route tables and NAT gateways fit in one `network` module. Put a database in there as well and every network release becomes a database risk for all 12 callers. At the other end, a module that wraps one resource and passes every argument through mostly adds a version to manage.

A module boundary isn't a state boundary. Everything one root module calls lands in the same state and can be changed by the same apply. To limit what a bad apply can reach, [split the state](/blog/terraform-state-interview-questions).

### 12. How should modules depend on each other?

Pass values through the root module, and keep the tree flat:

```hcl
module "orders" {
  source  = "app.terraform.io/acme/service/aws"
  version = "2.3.1"

  subnet_ids = [
    module.network.private_subnet_ids_by_name["app-a"],
    module.network.private_subnet_ids_by_name["app-b"],
  ]
}
```

The `service` module takes subnet IDs and doesn't know where they came from, so it also works where the network was built some other way. If it called the `network` module itself, each service would get its own network. HashiCorp's [composition guide](https://developer.hashicorp.com/terraform/language/modules/develop/composition) recommends one level of child modules in most cases.

## Provider alias questions for shared modules

### 13. How does a shared module use two AWS accounts?

It declares the extra provider configuration it expects, and the caller supplies it. Say `network` also links the VPC to a private DNS zone owned by another account, which has to authorize the association first:

```hcl
# in the module
terraform {
  required_providers {
    aws = {
      source                = "hashicorp/aws"
      version               = ">= 6.0"
      configuration_aliases = [aws.dns]
    }
  }
}

# in the caller
module "network" {
  # source, version and inputs as before

  providers = {
    aws     = aws
    aws.dns = aws.shared_dns
  }
}
```

Follow-ups on aliases:

- **Why not put a `provider` block in the module?** A module with its own provider configuration can't be called with `count`, `for_each` or `depends_on`. Removing the module call also removes the configuration Terraform needs to destroy its resources.
- **Is adding an alias a breaking change?** Yes. Aliased providers are never inherited, so callers who don't pass `aws.dns` get `Missing required provider configuration`. That belongs in a major release.
- **Can each instance of a `for_each` module call use a different account?** In Terraform, no. Every instance gets the same provider mapping, so write one `module` block per mapping.
- **Do you need an alias per region?** Often not any more. Version 6 of the AWS provider added a [`region` argument](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/guides/enhanced-region-support) to most resources. Changing it on an existing resource forces a replacement.

## Interview questions this covers

- How do you version a shared Terraform module, and what counts as a breaking change?
- How do you change `count` to `for_each` inside a module without destroying anything?
- How do you test a module upgrade against existing state?
- How do you roll a module change out across many teams, and how do you roll it back?
- How do you pass provider aliases into a module?

## Where to go next

For a broader warm-up, try these [20 Terraform interview questions](/blog/terraform-interview-questions). [Infrastructure as Code: Terraform & OpenTofu Interview Questions](/ebooks/infrastructure-automation-mastery) goes further with 50 senior-level questions and worked answers, including how to publish a module to a private registry and how to version one so consuming teams can upgrade safely. It's one of the five books in the [DevOps Interview Mastery bundle](/ebooks/complete-devops-mastery-bundle), and every purchase includes the free Interview-Day Playbook with a 7-day and 24-hour prep plan and a 30-second answer framework.
