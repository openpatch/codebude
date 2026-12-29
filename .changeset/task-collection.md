---
"@code-bude/blockflow": minor
"@code-bude/ide": minor
"@code-bude/server": minor
---

Collections of pictures, sounds, sprites and other files: teachers make them on the new page **Assets**, and choose in each task which ones it offers. Admins make a collection one for everybody. Many files are imported at once, from folders, ZIP archives and Scratch projects: what they are is suggested, and can be changed before. The collections are a git repository, too: `git/assets.git`. Students see them only when they choose, and only what they take is copied into their project. A collection is a general one, with any files and folders, also scripts and styles, or one for blocks, with costumes, backdrops, sounds and sprites; only projects with sprites tell costumes and backdrops from other pictures. A sprite of a collection can bring its blocks along (`code.scratch`). The server's own collection now comes before the small one of the app instead of replacing it; `--assets-only` leaves the small one out.

A number for the place or size of a sprite is no longer written over while it is being typed.

Tasks with blocks from the git library have their `code.scratch` as text again, not as a file of bytes.
