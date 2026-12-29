---
"@code-bude/ide": patch
"@code-bude/server": patch
---

The gallery loads faster, above all when it is visited again: its pictures are loaded one by one and kept by the browser, instead of being sent with each list.
On a server, browsers keep the files of the app that never change, and load what each page needs at once instead of one after the other.
