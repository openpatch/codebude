# @code-bude/cli

Codebude on the command line.

## An asset library on your website

A website cannot say what is in a folder. This writes the list `library.json` into it:

```sh
npx @code-bude/cli assets my-assets
```

New files are added to the list, and files that are gone are taken out of it. What you have changed in it by hand stays, such as names in several languages. A folder with collections (each has a `collection.json`, as in a clone of `assets.git` from a server of Codebude) gets one list for all of them.

| Option | |
|---|---|
| `--check` | writes nothing, and fails if the list is not up to date |
| `--staged` | takes the files that git is about to commit, and adds the list to the commit |
| `--fresh` | makes the list anew, without what has been changed by hand |

With each commit, in `.git/hooks/pre-commit` (the file has to be executable):

```sh
#!/bin/sh
npx --yes @code-bude/cli assets --staged my-assets
```

In a workflow, run `npx --yes @code-bude/cli assets my-assets` before the website is published.
