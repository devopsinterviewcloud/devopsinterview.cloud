---
title: Helm Interview Questions on Charts, Values and Rollbacks
description: Helm interview questions for experienced engineers on chart structure, values precedence, upgrades and rollbacks, hooks, CRDs and Helm vs Kustomize.
date: 2026-12-17
keywords: helm interview questions, helm interview questions and answers, helm interview questions for experienced, helm scenario based interview questions, helm vs kustomize
topic_id: K07
---

These Helm interview questions for experienced engineers cover lost overrides, stuck upgrades and rollback limits. They also cover when to use Kustomize and when an application needs an operator. The answers apply to Helm 3.22 and Helm 4 unless a version is named. Helm 3 gets security fixes only until February 10, 2027, according to the [Helm 3 end-of-life post](https://helm.sh/blog/helm-v3-end-of-life/). For broader Kubernetes prep, see these [Kubernetes interview questions](/blog/kubernetes-interview-questions-2026).

## Helm interview questions on chart structure

### 1. What is in a Helm chart?

`Chart.yaml` is the only required file. A typical application chart looks like this:

```text
api/
  Chart.yaml          # apiVersion, name, version; optional appVersion
  values.yaml         # default values
  values.schema.json  # optional JSON Schema for the values
  charts/             # subcharts this chart depends on
  crds/               # plain-YAML CRDs, never templated
  templates/          # Go templates that render to manifests
    _helpers.tpl      # named templates shared by the other files
    NOTES.txt         # usage notes printed after an install
```

`version` is the version of the chart itself and should be a SemVer 2 version. `appVersion` records which version of the application the chart ships, and Helm doesn't use it to pick a chart. Bump `version` for every published change, and never republish a changed chart under an old number.

### 2. How do you catch chart mistakes before they reach a cluster?

Run these in CI against the values files you deploy with:

- **Validate the values.** With a `values.schema.json` in the chart, `helm template`, installs and upgrades validate the final merged values against it by default (`--skip-schema-validation` turns that off). Setting `additionalProperties: false` on an object such as `image` turns a typo like `image.repsitory` into an error.
- **Fail on missing input.** `{{ required "clusterDomain is required" .Values.clusterDomain }}` makes `helm template`, installs and upgrades fail when the value is missing or an empty string. `helm lint` doesn't fail on a missing `required` value, so run `helm template` as well.
- **Validate the output.** Pipe `helm template` into a schema checker such as kubeconform with `set -o pipefail` on, so a failed render fails the job too. Add `--include-crds` if the check should cover `crds/`; custom resources the chart renders need their schemas passed to the checker separately. The render can contain Secrets, so don't save it as a build artifact. If templates branch on `.Release.IsUpgrade`, render again with `--is-upgrade`.

## How does Helm values precedence work?

### 3. In what order does Helm merge values?

From lowest to highest priority:

1. The chart's own `values.yaml`.
2. For a subchart, the parent chart's values under the subchart's name or alias.
3. Files passed with `-f`, where a later file overrides an earlier one.
4. Values passed with `--set` and the related flags. Across flag types, Helm applies these from lowest to highest (`--set-json` from Helm 3.10, `--set`, `--set-string`, `--set-file`, `--set-literal` from 3.12), whatever their position on the command line. Within one flag type, when two entries set the same value, the rightmost wins.

Here `values-prod.yaml` overrides `values-common.yaml`, and the image tag on the command line overrides both:

```bash
helm upgrade --install api ./api \
  -f values-common.yaml -f values-prod.yaml \
  --set image.tag=1.42.0
```

When Helm merges values files, maps are combined key by key, but a list in a later file replaces the earlier list whole. If `values-common.yaml` sets three environment variables as a list and `values-prod.yaml` sets one, production gets one.

### 4. Why can `--reuse-values` break an upgrade to a new chart version?

If an upgrade passes no values and none of the reset or reuse flags, Helm applies the values supplied to the current release, normally the deployed revision, on top of the new chart's defaults. Pass a single `--set` and that carry-over stops, so an upgrade meant to change only the image tag can put every other setting back to the chart's defaults.

`--reuse-values` builds on the values of the current release, including the old chart's defaults, and merges your new overrides on top. Defaults that the new version added to the chart's top-level `values.yaml` don't come through, so a template that reads one of those keys finds it missing.

`--reset-then-reuse-values`, added in Helm 3.14, starts from the new chart's defaults, then applies the values supplied before, then your new overrides. In a pipeline, pass the full set of values files from Git every time, with `--reset-values`, so nothing is carried over from the previous release.

## Helm upgrade and rollback questions

### 5. Where does Helm keep release history?

By default, in Secrets in the release's namespace, one per revision, with names like `sh.helm.release.v1.api.v7`. Each one stores the chart, the values supplied and the rendered manifest. Upgrades and rollbacks keep up to 10 revisions by default, which you can change with `--history-max` or the `HELM_MAX_HISTORY` environment variable.

So anyone allowed to read Secrets in that namespace can recover a password passed as a Helm value, from any revision still in history. Keep credentials out of values and have the chart reference a Secret that something else creates, for example one [synced from Vault by the External Secrets Operator](/questions/external-secrets-operator-sync-vault-to-kubernetes).

### 6. What does `helm rollback` do, and what doesn't it undo?

`helm rollback api 6` takes the manifest stored for revision 6, applies it, and records the result as a new revision. The target has to still be in history.

It doesn't undo:

- **Data changes.** Helm doesn't back up or restore what's in a database or a volume. A rollback can even delete a PVC that the newer revision added, because the target revision doesn't include it.
- **Schema migrations**, whether a hook or the application ran them. The previous workload spec is reapplied against the migrated schema, and if it uses a mutable image tag, that tag may now pull different code. Pin image digests so a rollback selects the same image. Helm does run `pre-rollback` and `post-rollback` hooks, but it takes them from the revision you're rolling back to, so a reverse migration that first shipped in the bad version won't run.

Before a deploy, check that the previous version can run against what the new one leaves behind.

### 7. A release is stuck in `pending-upgrade`. What do you do?

New upgrades fail with `another operation (install/upgrade/rollback) is in progress`, because Helm refuses to upgrade while the latest revision is pending. That revision may belong to an upgrade that's still running, or to one that was interrupted before it could record a result. Find out which first, and check any hook Job the upgrade started, such as a migration that may still be running.

Once nothing is running, decide whether going back is safe before you type the command. Three things can make it unsafe:

- **The schema.** The old version has to run against the database as it is now.
- **What a rollback removes or shrinks.** Compare the pending revision with the one you'd return to, using `helm get manifest --revision`. Do it in private, because the output can include Secrets. If going back would delete or scale down anything that owns stored data, such as a PVC or a StatefulSet, deal with the data first.
- **The target revision's own hooks.** `helm get hooks` shows any rollback hook that would run.

If any of those is a problem, fixing forward is often the better choice, though you still have to clear the pending revision before Helm accepts a new upgrade. If not, roll back to the last revision you know was good, for example with `helm rollback api 6 -n prod --wait`. Then check the workloads, since the interrupted upgrade may have applied some of its changes.

Serialize deploys per release in CI, and give the job a time limit well above Helm's `--timeout`, which applies to each wait (such as one hook Job) rather than the whole command.

### 8. The ConfigMap changed but the pods still have the old settings. Why?

Changing a ConfigMap doesn't change the Deployment's pod template, so Kubernetes has no reason to start a rollout. Files in an ordinary ConfigMap volume do update in running pods after a delay, but environment variables and `subPath` mounts don't, and an application that reads its file once at startup won't notice. For a ConfigMap rendered by the same chart, the fix in the [Helm docs](https://helm.sh/docs/howto/charts_tips_and_tricks/) is a checksum annotation on the pod template. When an upgrade renders a different ConfigMap, the annotation changes and the pods roll:

```yaml
spec:
  template:
    metadata:
      annotations:
        checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}
```

This only covers changes made through the chart, so a `kubectl edit` of the live ConfigMap won't trigger it.

## Helm hooks interview questions

### 9. When would you use a Helm hook, and what can go wrong?

A hook is a template with a `helm.sh/hook` annotation that Helm runs at a set point in the release lifecycle, such as `pre-install`, `pre-upgrade`, `post-upgrade` or `pre-rollback`. These annotations run a database migration Job before an upgrade:

```yaml
metadata:
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
```

Helm runs hooks in ascending weight order and waits for a Job to finish. If the Job fails or runs past `--timeout`, the upgrade fails. With this delete policy, Helm removes successful hook Jobs at the end of the hook step. A failed Job stays for inspection until a later run creates a hook Job with the same name, which makes Helm delete the old one first. Helm 4 doesn't wait for that deletion by default, so a quick retry can collide with a Job that's still terminating.

The migration has to be backward compatible. A `pre-upgrade` hook finishes before Helm updates the Deployment, so the old pods run against the new schema for a while. Ship schema changes the old code can live with, and remove old columns in a later release.

Hook resources also outlive their step. Helm doesn't track them as part of the release, and with no delete policy it removes an old copy only when a later run creates one with the same name. A Job whose name is never reused, such as one named after the revision, stays until a delete policy or a Job TTL removes it. The [hook docs](https://helm.sh/docs/topics/charts_hooks/) cover the delete policies, and a Job can also set `ttlSecondsAfterFinished`. Give that a few minutes rather than 0, or the Job can disappear before Helm has seen it complete.

### 10. What changes when Argo CD deploys the chart?

Argo CD uses Helm only to render the chart with `helm template`, then applies and tracks the manifests itself. There's no Helm release in the cluster, so `helm list` doesn't show the app and `helm rollback` has nothing to act on. The usual rollback is a Git revert, as in this [GitOps rollback answer](/questions/gitops-rollback-how-to-revert-a-bad-deploy).

Argo CD maps Helm hooks onto its own sync hooks, as listed in the [Argo CD Helm docs](https://argo-cd.readthedocs.io/en/stable/user-guide/helm/):

- `pre-install` and `pre-upgrade` both become `PreSync`, because Argo CD can't tell a first install from an upgrade. A migration Job written for upgrades can also run on the first sync.
- `pre-rollback` and `post-rollback` hooks aren't supported.

The same docs say Helm hooks are ignored once Argo CD hooks are defined.

These [Argo CD interview questions](/blog/argo-cd-interview-questions) cover sync, drift and self-heal in more depth.

## How does Helm handle CRDs?

### 11. Does `helm upgrade` update CRDs?

It depends on where the chart keeps them. Helm uses the files in `crds/` only when it installs a release. It ignores them on upgrade and rollback, and it doesn't delete those CRDs on uninstall. The [chart docs](https://helm.sh/docs/topics/charts/) explain the caution: deleting a CRD also deletes every custom resource of that type, in all namespaces.

So upgrading an operator's chart can leave a new controller with an old CRD. Treat CRDs as their own step: read the operator's upgrade notes, apply the new CRDs if they call for it, then upgrade the chart. If a CRD from `crds/` already exists when you install a chart, Helm 3 skips it, while Helm 4 uses server-side apply by default, so it can change the CRD or fail on a field conflict (see the [install code](https://github.com/helm/helm/blob/v4.3.3/pkg/action/install.go)). That includes `helm upgrade --install` on a new release. When something else manages the CRDs, pass `--skip-crds`, which skips the `crds/` directory but not CRDs a chart renders from `templates/`.

Some projects put CRDs in `templates/`, often in a separate chart, so that `helm upgrade` does update them. Helm then manages them like any other resource, so uninstalling that release, or upgrading to a chart version that drops them, deletes them. To prevent that, add the `helm.sh/resource-policy: keep` annotation to those CRDs and deploy it before any release that removes them or any uninstall.

## Helm vs Kustomize and when to use an operator

### 12. Helm vs Kustomize: how do you choose?

| | Helm | Kustomize |
|---|---|---|
| How it works | Go templates filled in from values | Plain YAML with overlays and patches |
| Packaging | Versioned charts in a repository or OCI registry | Directories, usually in Git |
| Release history | Yes, with rollback and hooks | None of its own |
| Good fit | Software that other teams or customers install | Your own manifests with small differences per environment |

You can also use both: Kustomize can render a chart through its `helmCharts` field, with `kustomize build --enable-helm`, and then patch something the chart doesn't expose. With Helm 4, use Kustomize v5.8.1 or later.

### 13. When does an application need an operator?

Helm acts when someone runs it, then exits. Kubernetes keeps the workloads running, but nothing there knows how to promote a database replica when the primary fails, then point the other replicas at the new primary. An operator is a controller that does that application-specific work continuously.

If installing and upgrading the manifests is the whole job, a chart is enough. Otherwise, look for a maintained operator before writing one.

## Helm 4 interview questions

### 14. What changed in Helm 4?

Existing `apiVersion: v2` charts keep working. The [Helm 4 overview](https://helm.sh/docs/overview/) summarizes the changes. Three matter in a pipeline:

- **Server-side apply is the default for new releases.** With the default `--server-side=auto`, an upgrade keeps the apply method of the release's latest revision, so a release whose latest revision came from Helm 3 stays on client-side apply until you upgrade it with `--server-side=true`.
- **Two common flags were renamed.** `--atomic` is now `--rollback-on-failure`, and `--force` is now `--force-replace`. The old names are still accepted, with a deprecation warning. Helm rejects `--force-replace`, under either name, when an upgrade uses server-side apply, so a pipeline that always passes it can start failing. A `pre-upgrade` hook may already have run by the time Helm rejects it.
- **Post-renderers are plugins.** `--post-renderer` takes a plugin name, so a pipeline that passes the path to a script needs changing.

## Where to go next

If your next round goes into operators, [Containers & Orchestration: Kubernetes Interview Questions](/ebooks/container-orchestration-journey) works through 52 senior-level questions with worked answers, including a chapter on operators, Helm and automation that covers reconcile loops and CRD design. It is one of the five books in the [DevOps Interview Mastery bundle](/ebooks/complete-devops-mastery-bundle), and every purchase includes the free Interview-Day Playbook with a 7-day and 24-hour prep plan and a 30-second answer framework.
