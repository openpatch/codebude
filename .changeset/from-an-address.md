---
"@code-bude/server": minor
"@code-bude/ide": minor
"@code-bude/cli": minor
---

**From an address …** on the page **Assets** copies collections from another server: from a `library.json`, a folder with one, or a repository on GitHub. **Update** gets later what is new there and leaves alone what a teacher has changed. The server only loads from the internet; `--local-addresses` also allows its own network. `library.json` now says which collections are in a folder, and what they are for.

If many files in an asset library have the same name, such as `Knight/walk.png` and `Boy/walk.png`, the folder gets into the name of the copy: `Knight-walk.png`. The search finds folders further down, too.

A repository on GitHub is enough, without a website: the server gets the files with git, in one go, and `asset-library` takes the address of a repository or of a folder in it as well. A `library.json` can name one list for each language.
