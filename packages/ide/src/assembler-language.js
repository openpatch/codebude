// Colours for the assembler of the mini PC (packages/assembler): a small tokenizer, line by line.
import { StreamLanguage } from "@codemirror/language";

const COMMANDS = "HALT|LOAD|ADD|SUB|STORE|JUMP|JZERO|JNEG|CALL|RET|AND|SHL|SHR", CONSTANTS = "SCREEN|KEY|RANDOM|TIME|INPUT|PRINT|CHAR|LEFT|UP|RIGHT|DOWN|SPACE|ENTER|BLACK|WHITE|RED|GREEN|BLUE|YELLOW|CYAN|MAGENTA|ORANGE|BROWN|PINK|GRAY|PURPLE|LIME|SKY|NAVY";
/** Names that already mean something. */
export const ASSEMBLER_NAMES = new RegExp(`^(?:${COMMANDS.split("|").map(c => [...c].map(l => `[${l}${l.toLowerCase()}]`).join("")).join("|")}|${CONSTANTS})$`);
const COMMAND = new RegExp(`^(?:${COMMANDS})(?![\\p{L}\\p{N}_])(?!\\s*:)`, "iu"), CONSTANT = new RegExp(`^(?:${CONSTANTS})(?![\\p{L}\\p{N}_])`, "u");

export const assemblerLanguage = StreamLanguage.define({
  name: "assembler",
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match(/^;.*/)) return "lineComment";
    if (stream.match(/^"[^"]*"?/) || stream.match(/^'.'/u)) return "string";
    if (stream.match(COMMAND)) return "keyword";
    if (stream.match(CONSTANT)) return "typeName";
    if (stream.match(/^#?-?(?:0x[\da-f]+|0b[01]+|\d+)/i)) return "number";
    if (stream.match(/^[\p{L}_][\p{L}\p{N}_]*(?=\s*:)/u)) return "labelName";
    if (stream.match(/^[\p{L}_][\p{L}\p{N}_]*/u)) return "variableName";
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: ";" }, closeBrackets: { brackets: ["[", "\""] } },
});
