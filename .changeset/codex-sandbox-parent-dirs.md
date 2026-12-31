---
"vespiary": patch
---

Let Codex write jobs start on a node with an agent user. Codex's sandbox lists each parent of the worktree and the scratch before it mounts them, and failed with "Can't mkdir parents ... Permission denied" because the home, `jobs`, `worktrees` and `repos` were 0710. They are now 0750: the agent user can list job ids and worktree names.
