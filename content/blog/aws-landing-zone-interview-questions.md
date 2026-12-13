---
title: AWS Landing Zone Interview Questions: Multi-Account Design
description: AWS landing zone interview questions answered: OU structure, SCPs, IAM Identity Center, centralized logging, delegated admin and Control Tower vs Terraform.
date: 2026-12-13
keywords: aws landing zone interview questions, multi-account aws landing zone design, aws organizations ou structure, service control policies interview questions, aws control tower vs terraform, aws landing zone scenario based interview questions
source_video_id: 3rqIx0gLZ48
---

"You inherit forty AWS accounts. There's no OU hierarchy, every account has its own IAM users, nothing is logged centrally, and last week an engineer whose role had admin rights in the wrong account deleted a production VPC. How do you redesign the landing zone so that can't happen again?" AWS landing zone interview questions at senior and platform level often look like this one. The forty accounts are there to see whether you reach for organization-wide structure or start patching IAM one account at a time. A strong answer covers the management account and OU layout, SCP guardrails, how people sign in, where the logs go, and whether you'd build it with Control Tower or your own Terraform.

The video version walks the same design if you prefer to watch it:

<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:8px;margin:1.5rem 0">
  <iframe src="https://www.youtube-nocookie.com/embed/3rqIx0gLZ48" title="Design a Multi-Account AWS Landing Zone" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0" allowfullscreen loading="lazy"></iframe>
</div>

## What is an AWS landing zone, and what is the management account for?

AWS defines a landing zone as a well-architected, multi-account environment based on security and compliance best practices ([Control Tower overview](https://docs.aws.amazon.com/controltower/latest/userguide/what-is-control-tower.html)). In practice it's the identity, logging, networking and guardrails that exist before the first workload does, so every new account lands somewhere already governed.

AWS Organizations is the backbone. A management account sits over a single root, member accounts hang off the root or off organizational units (OUs) nested up to five levels deep, and a policy attached to the root or an OU applies to everything below it. Think of OUs as folders for accounts that need the same controls.

The management account gets one job: running the organization. AWS's guidance is to use it only for tasks that need it, keep workloads out of it, and keep the list of people who can sign in short, because SCPs don't restrict any user or role in the management account ([management account best practices](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_best-practices_mgmt-acct.html)). Most services that integrate with Organizations let you register a member account as a delegated administrator, which is how day-to-day security and identity work moves out of it.

## What OU structure should a multi-account AWS landing zone use?

Group accounts by the controls they need. AWS's multi-account whitepaper recommends organizing OUs "based on function, compliance requirements, or a common set of controls rather than mirroring your organization's reporting structure" ([design principles](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/design-principles-for-your-multi-account-strategy.html)). Its recommended set starts with two foundational OUs, Security and Infrastructure, and adds the rest as you need them ([recommended OUs](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/recommended-ous-and-accounts.html)):

| OU | What lives there | What its guardrails are for |
|---|---|---|
| Security | Log Archive and Security Tooling (Audit) accounts, owned by the security team | Keep log files from being changed or deleted |
| Infrastructure | Network account, shared services and operations tooling, no application workloads | Keep network and shared-service changes with the platform team |
| Workloads | Child OUs for Prod and non-production (the whitepaper's example uses Prod and Test) | Strictest SCPs on Prod, more room elsewhere |
| Sandbox | Accounts per builder or team, typically disconnected from internal networks, with spend budgets | Never promoted into Workloads; resources purged on a schedule |
| Suspended | Accounts whose use is suspended, such as a departed engineer's sandbox | Block everyone but the security and platform teams; moving an account here doesn't close it |
| Policy Staging | Test accounts under child OUs that mirror the real ones | Where new SCPs are tried before they reach real accounts |

The video uses the first five. Policy Staging is worth adding because it answers "how do you roll out an SCP without breaking production?" Keep the tree shallow, too: Organizations allows five levels, but the whitepaper's advice is to add a level only when it clearly pays for itself.

### Where does networking live in a landing zone?

In the Infrastructure OU, usually in a Network account that acts as the hub ([Infrastructure OU accounts](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/foundational-ous.html)). It owns the Transit Gateway and shares it with other accounts through AWS Resource Access Manager, brings in Site-to-Site VPN and Direct Connect, and can host central traffic inspection. IPAM is delegated to one account so address pools are tracked across the organization. The other pattern is VPC subnet sharing: the network account owns the VPC and shares subnets with participant accounts in the same organization, which manage their own resources there but can't touch anyone else's ([VPC subnet sharing](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-sharing.html)). Keeping dev and prod apart on a shared Transit Gateway comes down to separate route tables and which attachments propagate into them, covered in the [AWS VPC interview questions](/blog/aws-vpc-interview-questions).

## How do you diagnose a flat AWS Organization?

Start with read-only calls from the management account. A delegated administrator can run them too. The IDs are placeholders:

```bash
# All features enabled? SCPs need FeatureSet ALL, not CONSOLIDATED_BILLING
aws organizations describe-organization --query 'Organization.FeatureSet'

# Is the SCP policy type enabled on the root?
aws organizations list-roots --query 'Roots[].[Id,PolicyTypes]'

# Any OUs under the root? An empty list means the organization is flat
aws organizations list-organizational-units-for-parent --parent-id r-a1b2

# How many accounts sit directly under the root
aws organizations list-accounts-for-parent --parent-id r-a1b2 \
  --query 'Accounts[].Id' --output text | wc -w

# Every SCP that exists in the organization, then what's attached to the root
aws organizations list-policies --filter SERVICE_CONTROL_POLICY --query 'Policies[].Name'
aws organizations list-policies-for-target --target-id r-a1b2 \
  --filter SERVICE_CONTROL_POLICY --query 'Policies[].Name'
```

In the scenario you'd find no OUs, all forty accounts under the root, and `FullAWSAccess` as the only SCP in the organization. Each account's administrators can do whatever their IAM policies allow, and nothing above the account says no. `list-policies-for-target` shows only direct attachments, so in an organization that does have SCPs, check the root and every OU on an account's path. If SCPs aren't enabled yet, enabling them attaches `FullAWSAccess` to the root, every OU and every account, so nothing changes until you add a deny ([SCP evaluation](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps_evaluation.html)).

The other half is identity. The IAM credential report (`aws iam generate-credential-report`, then `aws iam get-credential-report`) lists every IAM user in an account with whether their password and access keys are active, when each was last used, and whether MFA is enabled ([credential reports](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_getting-report.html)). Local users in forty accounts means forty places to revoke access when someone leaves.

## How do you fix a flat AWS Organization with OUs and SCPs?

Build the OUs, then move accounts in a few at a time, which is what AWS advises instead of attaching an untested policy to the root ([testing SCPs](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html)). These calls only work from the management account:

```bash
ROOT=r-a1b2
for ou in Security Infrastructure Workloads Sandbox Suspended PolicyStaging; do
  aws organizations create-organizational-unit --parent-id "$ROOT" --name "$ou"
done

# Prod and NonProd under Workloads (OU IDs come from the output above)
aws organizations create-organizational-unit --parent-id ou-a1b2-wkld0001 --name Prod
aws organizations create-organizational-unit --parent-id ou-a1b2-wkld0001 --name NonProd

aws organizations move-account --account-id 222233334444 \
  --source-parent-id "$ROOT" --destination-parent-id ou-a1b2-prod0001
```

Next, the production guardrail. The video's version denies VPC deletion. This one is wider, because `DeleteVpc` only succeeds once the VPC's gateways, subnets, nondefault route tables and other dependencies are gone ([DeleteVpc](https://docs.aws.amazon.com/AWSEC2/latest/APIReference/API_DeleteVpc.html)), so denying only the last call still lets someone take the network apart piece by piece. The exception is the pipeline role that manages the network:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyNetworkTeardownOutsidePipeline",
      "Effect": "Deny",
      "Action": [
        "ec2:DeleteVpc",
        "ec2:DeleteSubnet",
        "ec2:DeleteRouteTable",
        "ec2:DeleteInternetGateway",
        "ec2:DetachInternetGateway",
        "ec2:DeleteNatGateway"
      ],
      "Resource": "*",
      "Condition": {
        "ArnNotLike": { "aws:PrincipalArn": "arn:aws:iam::*:role/platform-network-deploy" }
      }
    },
    {
      "Sid": "DenyNewIamUsersAndKeys",
      "Effect": "Deny",
      "Action": ["iam:CreateUser", "iam:CreateAccessKey", "iam:CreateLoginProfile"],
      "Resource": "*"
    }
  ]
}
```

Create it and attach it to the Prod OU only:

```bash
aws organizations create-policy --type SERVICE_CONTROL_POLICY \
  --name prod-guardrails --description "Protect prod networking, block new IAM users and keys" \
  --content file://prod-guardrails.json

aws organizations attach-policy --policy-id p-prodguard1 --target-id ou-a1b2-prod0001
```

In the scenario the engineer's role sat in a production account, so this policy would have blocked the delete. An SCP sets the maximum permissions for IAM users and roles in member accounts and never grants anything. A deny in any SCP on the path from the root to the account blocks the action even for a role with `AdministratorAccess`, and it applies to the member account's root user too ([SCP effects on permissions](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html)). A permissions boundary could deny the same calls, but only for the users and roles someone remembers to attach it to. The SCP covers every IAM user and role in every account under the OU, including ones nobody has created yet; service-linked roles are the exception. The [AWS IAM interview questions](/blog/aws-iam-interview-questions) post compares boundaries, SCPs and RCPs side by side.

Treat the action list as a starting point. It doesn't stop route changes such as `ec2:DeleteRoute`, and if the Network account in the Infrastructure OU owns shared VPCs, that OU needs the same protection.

Expect two follow-ups. First, an exemption is only as strong as the exempt role. If an account admin can edit `platform-network-deploy`'s trust policy, or create a role with that name where none exists, they get past the guardrail. Deploy the role to every account under the OU and deny changes to it, as in the `DenyAccessToAdminRole` example in the [SCP syntax guide](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps_syntax.html), which covers `iam:UpdateAssumeRolePolicy`, `iam:PutRolePolicy`, `iam:AttachRolePolicy`, `iam:DeleteRole` and the other role-editing actions. The condition works for role sessions because `aws:PrincipalArn` carries the role's ARN, not the session's ([condition keys](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_condition-keys.html)).

Second, the SCP stops the delete, but the engineer still had admin in an account they shouldn't have been in. Replace the per-account IAM users with IAM Identity Center connected to your identity provider, which is what AWS's IAM best practices recommend for human access across accounts ([IAM best practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)). Access becomes a permission set assigned to a group in specific accounts, and Identity Center maintains a matching IAM role in each of them ([permission sets](https://docs.aws.amazon.com/singlesignon/latest/userguide/permissionsetsconcept.html)). The engineer in the scenario would get a developer permission set in non-prod and read-only in prod, if anything. The SCP above only blocks new users and keys, so once people sign in through Identity Center, deactivate the old users' passwords and keys and delete the users. The organization instance of Identity Center, the one that grants access across accounts, lives in the management account, so register a member account as its delegated administrator; that administrator can't change permission sets provisioned in the management account ([delegated administration](https://docs.aws.amazon.com/singlesignon/latest/userguide/delegated-admin.html)).

## How do you centralize logging across AWS accounts?

The logs go to an account that workload teams can't write to or delete from.

- **CloudTrail organization trail.** Create it from the management account or a CloudTrail delegated administrator. By default it records management events for the management account and every member account, a trail created in the console is multi-Region, and accounts that join later start logging automatically. Ordinary member accounts can see the trail but can't turn it off, change it or delete it ([organization trails](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/creating-trail-organization.html)).
- **A bucket in the Log Archive account.** The trail delivers to an S3 bucket in Log Archive whose bucket policy lets CloudTrail write for that trail ([bucket policy for CloudTrail](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/create-s3-bucket-policy-for-cloudtrail.html)). The whitepaper recommends keeping only log data in that account, giving consumers read-only roles, turning on versioning, and attaching an SCP to the Security OU that prevents modifying or deleting the log files ([Log Archive account](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/foundational-ous.html)). If retention has to hold even against administrators, S3 Object Lock in compliance mode stops any user, the root user included, from deleting a locked object version before its retention date ([Object Lock](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)).
- **AWS Config.** An organization aggregator gives a read-only view of configuration and compliance data, but only from accounts that have Config enabled. It doesn't turn recording on ([Config aggregators](https://docs.aws.amazon.com/config/latest/developerguide/aggregate-data.html)), so each account and Region you care about still needs a recorder. Put the aggregator in the Security Tooling account as Config's delegated administrator.

Control Tower can set up CloudTrail and Config for you. Since landing zone version 4.0 those integrations are optional, CloudTrail and Config write to separate S3 buckets, and Config recording only reaches member accounts once you enable the Config baseline on each OU ([landing zone 4.0 changes](https://docs.aws.amazon.com/controltower/latest/userguide/key-changes-lz-v4.html), [Config updates in 4.0](https://docs.aws.amazon.com/controltower/latest/userguide/config-updates-v4.html)). It doesn't enable GuardDuty, and it enables Security Hub CSPM only when you turn on one of its Security Hub detective controls. The free question on [cloud audit logs](/questions/cloud-audit-logs-who-changed-what-and-when) covers what CloudTrail records and what it misses by default.

## Control Tower or a custom Terraform landing zone?

| | Control Tower | Control Tower with AFT | Your own Organizations setup in Terraform |
|---|---|---|---|
| New accounts | Account Factory, built on Service Catalog | Account request file in Git, applied by a pipeline | Your own modules and pipeline |
| Guardrails | Preventive (SCPs, RCPs, declarative policies), detective (Config rules), proactive (CloudFormation hooks) | The same catalog, but proactive controls only check CloudFormation deployments, not Terraform's direct API calls | You choose, write and test every guardrail |
| What it costs you | Changes made outside Control Tower cause drift | Same, plus running AFT | Nothing is done for you, drift detection included |

Control Tower orchestrates Organizations, Service Catalog and IAM Identity Center, and AWS says it builds a landing zone in less than an hour. The price is working inside its model. Changes made outside it count as drift: moving an account between OUs in the Organizations console, editing or detaching one of its SCPs, deleting its roles ([drift in Control Tower](https://docs.aws.amazon.com/controltower/latest/userguide/drift.html)). With auto-enrollment off, a moved account keeps the detective and proactive controls from its old OU until you disable them. With auto-enrollment on, Control Tower applies the new OU's configuration and removes the old controls ([governance drift](https://docs.aws.amazon.com/controltower/latest/userguide/governance-drift.html)).

Teams that want Terraform can still use Control Tower. Account Factory for Terraform (AFT) runs a Terraform pipeline: you request an account by committing an account request file and pushing it, and AFT applies your customizations after provisioning ([AFT overview](https://docs.aws.amazon.com/controltower/latest/userguide/aft-overview.html)). It needs an existing Control Tower landing zone, and on version 4.0 that landing zone needs the Config integration turned on ([features that need the Config integration](https://docs.aws.amazon.com/controltower/latest/userguide/config-integration-feature-comparison.html)). AFT runs in its own AFT management account and isn't meant for deploying application resources. AWS also publishes Landing Zone Accelerator, an open-source CDK solution driven by configuration files, which it recommends running on top of Control Tower for highly regulated workloads ([Landing Zone Accelerator](https://docs.aws.amazon.com/solutions/latest/landing-zone-accelerator-on-aws/solution-overview.html)).

Account count alone doesn't settle it. Control Tower fits when you want AWS's baseline and can live with its conventions. AFT fits a team that already reviews infrastructure as pull requests. Fully custom fits when compliance or an existing Terraform estate makes Control Tower a poor match and you have the people to own what you build. For one Terraform repository across many accounts, see [Terraform mono-repo design for 20 AWS accounts](/blog/terraform-mono-repo-20-aws-accounts); the free question on [Control Tower guardrails](/questions/aws-control-tower-auto-enforce-account-guardrails) covers how controls attach to OUs.

## What SCP mistakes do interviewers ask about?

- **Expecting SCPs to protect the management account.** They don't apply there, and Control Tower's controls don't either. Protect it with process: few people with access, regular reviews, no workloads, and break-glass users with hardware MFA. The whitepaper describes one person holding a break-glass password and a different person holding the MFA device, so using it takes two people ([break glass access](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/design-principles-for-your-multi-account-strategy.html)).
- **Removing `FullAWSAccess` without a replacement.** An action is allowed only if an SCP allows it at every level from the root down to the account. Detach `FullAWSAccess` from an OU without another allow and every action in every account below it is denied ([SCP evaluation](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps_evaluation.html)). A deny wins wherever it sits, so a deny-all SCP locks accounts out whether or not `FullAWSAccess` is still attached. Organizations won't let you detach the last SCP from an entity.
- **Expecting SCPs to stop outsiders.** SCPs don't affect service-linked roles or principals from accounts outside the organization. Limiting what outsiders can do with your resources is a job for resource control policies, which cover a set of supported services and are covered in the IAM post above.
- **Testing in production.** Try new SCPs in Policy Staging, then on a single account in the target OU, then on the whole OU ([Policy Staging OU](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/procedural-ous.html)). IAM's service last accessed data shows which services an account's principals have tried to call before you deny one. Denied attempts count too, so confirm in CloudTrail ([last accessed information](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_last-accessed.html)).
- **Forgetting the root-level basics.** AWS recommends an SCP at the root denying `organizations:LeaveOrganization` and `account:CloseAccount`. Organizations created in the console after July 10, 2026 get it automatically; older ones and those created through the CLI or CloudFormation need it added ([management account best practices](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_best-practices_mgmt-acct.html)).

If limits come up: an SCP can be up to 10,240 characters, and up to 10 can be attached directly to a root, OU or account ([Organizations quotas](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_reference_limits.html)). The free question on [SCPs as guardrails for a multi-account organization](/questions/aws-organization-scps-guardrails-for-multi-account) walks through a cost-control version of the same mechanism.

## Where do delegated administrators and AFT fit in the answer?

Name the delegated administrator accounts without being asked. The whitepaper's recommendations look like this ([Security and Infrastructure OU accounts](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/foundational-ous.html)):

| Service | Delegate to | Note |
|---|---|---|
| IAM Identity Center | An identity account | The organization instance stays in the management account |
| CloudTrail organization trails | Security Tooling | Managed by the security team |
| AWS Config | Security Tooling | Organization aggregator; more than one delegated administrator allowed |
| GuardDuty, Security Hub CSPM, Macie | Security Tooling, the same account for all three | One delegated administrator per organization for each |
| IPAM | Network | One account for the whole organization |

How you register them matters. For GuardDuty, the management account runs `aws guardduty enable-organization-admin-account --admin-account-id 444455556666` in each Region where GuardDuty runs, and it has to be the same account in every Region ([GuardDuty with Organizations](https://docs.aws.amazon.com/guardduty/latest/ug/guardduty_organizations.html)). Security Hub CSPM uses `aws securityhub enable-organization-admin-account --admin-account-id 444455556666`, also per Region unless you use central configuration, which sets the same administrator in your home Region and linked Regions. Its documentation warns that designating the administrator through the Organizations API doesn't reflect in Security Hub CSPM ([Security Hub CSPM and Organizations](https://docs.aws.amazon.com/securityhub/latest/userguide/designate-orgs-admin-account.html)). In both cases, designating the administrator doesn't switch the service on in member accounts; that's a separate step the administrator takes. GuardDuty and Security Hub CSPM both allow the management account to be their delegated administrator, and both recommend against it.

AFT belongs in the same answer. Account creation becomes a reviewed change in Git, so a new account is enrolled in the right OU from the start, with a record of who asked for it.

## Interview questions this covers

- How would you design a multi-account AWS landing zone for a company with forty accounts and no structure?
- Which OUs would you create in AWS Organizations, and why separate production from non-production?
- How do SCPs interact with IAM policies, and why can't they protect the management account?
- How do you centralize CloudTrail and AWS Config data so nobody can delete their own evidence?
- Control Tower, AFT or a custom Terraform landing zone: how do you choose?

For more practice, browse [all the DevOps interview ebooks](/ebooks).

Landing zone questions tend to lead into identity and networking at scale: sign-in for engineers across several clouds, or a network that has to grow to hundreds of VPCs. [Cloud Platforms: AWS, Azure & GCP Interview Questions](/ebooks/cloud-interview-mastery) works through 50 senior-level questions with worked answers, including designing SSO and identity federation for engineers across AWS, Azure and GCP, a cloud networking architecture that scales to hundreds of VPCs, and a compliance program covering SOC 2, HIPAA and ISO 27001. It is one of the five books in the [DevOps Interview Mastery bundle](/ebooks/complete-devops-mastery-bundle), and every purchase includes the free Interview-Day Playbook with a 7-day and 24-hour prep plan and a 30-second answer framework.
