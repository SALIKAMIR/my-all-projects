# Round-trip proof

This file exists to prove the connected local environment end to end: it was written
on this computer, picked up by `tooling/sync/agent.mjs once --apply`, committed and
pushed to `origin`, and then read back from a fresh clone of that remote.

- Remote: https://github.com/SALIKAMIR/my-all-projects.git
- Transport: git (branch `main`)
- Written by: the sync agent's proof run, in the local working tree
- Excluded by policy: `.env*`, `*.db`/`*.sqlite*`, `data-store.json`, logs, `.sync/`, `node_modules`

Nothing here is application data; it is a marker only.

Background run: this line was appended while `agent.mjs start --apply` was watching the folder,
and published by it without any command being run.
