# @code-bude/calliope

The Calliope mini: blocks, a simulator, and programs for the real board, over USB (WebUSB, in browsers made from Chromium) or as `.hex` files. The blocks, the compiler, the simulator and the libraries are those of [Microsoft MakeCode](https://github.com/microsoft/pxt) for the [Calliope mini](https://github.com/microsoft/pxt-calliope), without its editor and without its servers: nothing is fetched from elsewhere while a program is written, compiled or run.

A file `.calliope` holds exactly what MakeCode writes into its `main.blocks`, and a `.hex` file holds the blocks too, so programs can go to [makecode.calliope.cc](https://makecode.calliope.cc) and come back. There are the libraries `core`, `radio`, `microphone` and `servo`; extensions are not possible, because the firmware for them would have to be compiled on MakeCode's servers.

This is a part of the IDE [`@code-bude/ide`](https://www.npmjs.com/package/@code-bude/ide), which installs it. It has no documented interface of its own, and may change with every version.

`scripts/calliope.mjs` makes the package from the versions of MakeCode that `scripts/downloads.mjs` names. `scripts/calliope-strings.mjs` fetches the German texts of MakeCode's translators into `strings/de.json`; what they have not translated is in `strings/ours.json`.

Microsoft and MakeCode are trademarks of Microsoft, Calliope mini is a product of Calliope gGmbH. Neither has anything to do with this package.

[Codebude](https://github.com/openpatch/codebude) · [MIT](https://github.com/openpatch/codebude/blob/main/LICENSE) · [Third-party licenses](https://github.com/openpatch/codebude/blob/main/THIRD-PARTY.md)
