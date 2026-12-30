---
"vespiary": patch
---

Make chat quiet by default. Without a rule, the `attention` preset now sends only the first
notice of an approval, questions, direct messages and mentions. Errors, warnings, failed or
parked jobs, finished jobs, progress, information, usage and the daily brief are off. An
addressed `alert` from `messaging notify` counts as an error. A new personal inbox
subscription starts with approvals and requests, and blocker alerts go only to people who
can answer them.

**Upgrade note:** saved rules, the `quiet`, `normal` and `verbose` presets and saved personal
subscriptions keep working. To turn a category on again, choose it under **Settings →
Messaging → Notifications**, or run for example:

```sh
vespiary config set messaging.notifications.defaults.errors immediate
vespiary config set messaging.notifications.defaults.failed immediate
vespiary config set messaging.notifications.defaults.warnings 60m
vespiary config set messaging.notifications.defaults.brief daily
```

Errors include orchestrator prompts and sign-ins that need you, so consider turning them on.
If you saved chat settings on 0.1.1 or earlier, the old `normal` preset may be stored. Run
`vespiary messaging progress attention` to use the quiet defaults.
