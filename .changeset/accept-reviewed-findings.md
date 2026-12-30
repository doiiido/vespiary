---
"vespiary": patch
---

Accepting review findings with an owner passkey now files follow-ups and queues the exact
reviewed commit for checks. The request explains when the queue cannot take it. Update the
primary first. Earlier acceptances stored no passkey confirmation: they file their
follow-ups, and queueing them needs a fresh review.
CLI acceptance now needs a fresh owner session with `--url` and `--session`.
