---
title: PagerDuty vs Opsgenie: On-Call Migration Decisions
description: Opsgenie shuts down on December 15, 2027. Compare where its users can go, what to check by hand when you move, and how to switch without missing a page.
date: 2026-10-22
updated: 2026-12-17
keywords: pagerduty vs opsgenie, opsgenie end of life, opsgenie migration, opsgenie alternatives, jira service management on-call, on-call tools interview
category: observability
youtube: 3cVqEOjT1jc
---

This used to be a comparison. Now it's a migration. Atlassian stopped selling Opsgenie on June 4, 2025, and shuts it down on December 15, 2027 (the date on [Atlassian's migration page](https://www.atlassian.com/software/opsgenie/migration) when we checked on December 17, 2026; its [licensing page](https://www.atlassian.com/licensing/opsgenie) still showed the earlier date, April 5, 2027). After that, data that hasn't been moved is deleted. If you're choosing today, Opsgenie isn't an option.

## The answer interviewers want

Say that first, because it shows you keep up with the tools you'd be responsible for. Then move to the decision a team on Opsgenie has to make: follow Atlassian's path into Jira Service Management, or go to PagerDuty or another on-call product.

Then say what you'd improve on the way. Copying every old alert rule into a new tool gives you the same bad nights with a different logo.

## Which way to go

| Your situation | Likely choice | Check first |
|---|---|---|
| You already run Jira Service Management | Stay with Atlassian | That your plan includes the on-call features you use |
| Many services, several teams, layered escalation | PagerDuty | The price for everyone who needs a login, not only people on call |
| You want alerting next to your dashboards | The on-call product from your monitoring vendor | That it can still page you when that vendor has an outage |
| A small team with one rotation | Any of them | Phone and SMS support in your countries |

Compare prices on the vendors' own pages on the day you decide. They change too often to quote from memory.

## What moves, and what to check by hand

If you go to Jira Service Management Cloud, Atlassian's tool carries over most of the setup: schedules, escalation policies, contact details, alert history and most integrations. The alert and heartbeat endpoints your monitors already call [keep working after your own account is turned off](https://support.atlassian.com/opsgenie/docs/what-happens-when-opsgenie-is-turned-off/), but don't count on them past the end of support. Move those monitors to the new endpoints while there's time. One thing to plan for: once your data has moved, your Opsgenie account [turns itself off after 120 days](https://support.atlassian.com/opsgenie/docs/how-to-manually-turn-off-opsgenie-when-ready/), long before the global date if you go early.

Other vendors vary. Some have importers for teams and schedules, and with others you rebuild from an export. Whichever way you go, go through this list yourself:

- **Integrations.** With another vendor, every alert source has to be pointed at a new address, usually with a new key. With Jira Service Management, Slack and Microsoft Teams have to be reconnected, and some older integrations need a newer version. List them from the Opsgenie side, because the forgotten ones are the ones that matter.
- **Schedules,** including overrides already entered for holidays.
- **Escalation policies,** and what happens when nobody answers.
- **Contact methods.** Send each person a test call, text and push. On the Atlassian route, push has to be set up again in the Jira mobile app.
- **Heartbeats,** the alerts that fire when something *stops* reporting. They're easy to miss, because nothing looks broken without them.
- **History,** if you use it for audits or on-call reporting. Export it before the shutdown.

## Switching without missing a page

1. Export what you have. Look hard at rules nobody has acted on in the last 90 days, but don't delete one just for being quiet. Check which failure it covers and what else would catch it.
2. Build one team's setup in the new tool.
3. Send alerts to both tools for one full rotation, with the old one still doing the paging. Compare the two lists each day.
4. Swap which one pages, and keep the old one receiving for another week.
5. Test the whole chain on purpose: trigger a real alert, don't acknowledge it, and confirm that it reaches the second person.
6. Turn off the old integrations one by one. Send a test alert through the new route before each, because a rare alert that no longer arrives looks exactly like a quiet week.

Then move the next team. Holiday weeks are a bad time to start.

## Why interviewers ask this

The tool matters less than how you'd look after the people carrying the phone. Grouping 20 alerts from one outage into a single page does more for them than any escalation feature. Check which kinds of grouping your plan includes.

## Follow-ups to expect

**How do you cut noise before you migrate?** Look at last month's pages and ask of each: did someone have to do something right away? If not, it becomes a ticket or goes away. See [alert fatigue](/questions/alert-fatigue-4-ways-to-kill-noisy-alerts).

**How would you measure if on-call got better?** Pages per shift, pages outside working hours, and the share that needed action. Compare the months before and after.

**What if the paging tool itself is down?** Have a second route for your most important alert, such as a separate uptime check that calls a phone directly.

## The common wrong answer

"PagerDuty for enterprises, Opsgenie if you're on a budget." It was a fair answer a few years ago. Now it recommends a product that can't be bought.
