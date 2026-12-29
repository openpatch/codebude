# @code-bude/assembler

A mini PC for learning how a computer works: an assembler with explained mistakes, and a simulated computer whose registers and memory can be watched.

- One accumulator, 4096 cells of 16 bits. A command is 4 bits for what to do and 12 bits for the cell.
- Program and data begin at cell 0. The screen (32 × 32 pixels, 16 colours) is at cells 2048 to 3071: the pixel at (x, y) is cell `SCREEN + 32 · y + x`.
- `KEY`, `RANDOM`, `TIME`, `INPUT`, `PRINT` and `CHAR` are the cells 3072 to 3077. Return addresses are kept from cell 4095 downwards.

| Bits | Command | |
|---|---|---|
| 0000 | `HALT` | ends the program |
| 0001 | `LOAD n` | cell n into the accumulator |
| 0010 | `ADD n` | adds cell n |
| 0011 | `SUB n` | subtracts cell n |
| 0100 | `STORE n` | the accumulator into cell n |
| 0101 | `JUMP n` | goes on at cell n |
| 0110 | `JZERO n` | … if the accumulator is 0 |
| 0111 | `JNEG n` | … if the accumulator is negative (two's complement) |
| 1000 | `LOAD #n` | the number n itself |
| 1001 | `LOAD [n]` | the cell whose address is in cell n |
| 1010 | `STORE [n]` | into the cell whose address is in cell n |
| 1011 | `CALL n` | goes on at cell n, until `RET` |
| 1100 | `RET` | back behind the last `CALL` |
| 1101 | `AND n` | only the bits that are also set in cell n |
| 1110 | `SHL n` | shifts n bits to the left |
| 1111 | `SHR n` | shifts n bits to the right |

`gameboy/player.asm` is the same machine for a Game Boy, in its own assembler. An exported `.gb` file is this player with the cells of the program in it. After a change, `node scripts/gameboy.mjs` translates it with [RGBDS](https://rgbds.gbdev.io), and `node playground/gameboy-test.mjs` compares it with the machine here.

This is a part of the IDE [`@code-bude/ide`](https://www.npmjs.com/package/@code-bude/ide), which installs it. It has no documented interface of its own, and may change with every version.

[Codebude](https://github.com/openpatch/codebude) · [MIT](https://github.com/openpatch/codebude/blob/main/LICENSE) · [Third-party licenses](https://github.com/openpatch/codebude/blob/main/THIRD-PARTY.md)
