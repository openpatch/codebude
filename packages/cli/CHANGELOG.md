# @code-bude/cli

## 0.1.0

### Minor Changes

- [`38ae526`](https://github.com/openpatch/codebude/commit/38ae5261725530ffc72516721358e5e50d8e6283) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - The command line of Codebude. `npx @code-bude/cli assets my-assets` writes `library.json`, the list that an asset library on a website needs: new files are added, files that are gone are taken out, and what has been changed by hand stays. `--check` is for tests, and `--staged` for a hook of git.

- [`0809c4f`](https://github.com/openpatch/codebude/commit/0809c4f7e5015ab34bafb4dec4325f6836665f8c) Thanks [@mikebarkmin](https://github.com/mikebarkmin)! - **From an address …** on the page **Assets** copies collections from another server: from a `library.json`, a folder with one, or a repository on GitHub. **Update** gets later what is new there and leaves alone what a teacher has changed. The server only loads from the internet; `--local-addresses` also allows its own network. `library.json` now says which collections are in a folder, and what they are for.
  
  If many files in an asset library have the same name, such as `Knight/walk.png` and `Boy/walk.png`, the folder gets into the name of the copy: `Knight-walk.png`. The search finds folders further down, too.
  
  A repository on GitHub is enough, without a website: the server gets the files with git, in one go, and `asset-library` takes the address of a repository or of a folder in it as well. A `library.json` can name one list for each language.
