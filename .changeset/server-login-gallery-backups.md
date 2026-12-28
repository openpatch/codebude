---
"@code-bude/server": patch
---

The limit for wrong passwords and codes also holds for many attempts at the same time.

The gallery reads only the projects of the page that is shown, also when searching.

The daily backup is made at night (`--hour`, 3 by default) instead of whenever the server was started, does not keep anybody waiting, and can be copied to a second folder (`--copies`).
