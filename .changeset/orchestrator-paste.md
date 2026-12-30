---
"vespiary": patch
---

Submit long messages that Claude Code shows as `[Pasted text #1]`, and type a queued orchestrator
message at most once, across restarts too. One that is not seen submitted raises an alert and is
held until the transcript shows it or an admin drops it (`vespiary orchestrator messages`,
`vespiary orchestrator drop <message-id>`), also when a usage limit refused it. Update every node
that can lead: an older leader does not see held messages.
