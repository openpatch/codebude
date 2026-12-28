---
"@code-bude/server": patch
---

The server keeps each picture, sound and file written by a program once, instead of again with every saved change. Projects from before stay as they are until they are saved again.

Before an update changes the database tables, the server makes a copy, and the deployment puts it back if the new version does not start.
