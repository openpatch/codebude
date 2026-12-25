// Colours for Typst: a small tokenizer, line by line.
import { StreamLanguage } from "@codemirror/language";

const KEYWORDS = /^(let|set|show|if|else|for|while|in|return|import|include|as|context|break|continue|and|or|not|none|auto|true|false)\b/;
const inCode = (stream, state) => {
  if (stream.eatSpace()) return null;
  if (stream.match(/^\/\/.*/)) return "comment";
  if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return "string";
  if (stream.match(KEYWORDS)) return "keyword";
  if (stream.match(/^\d+(\.\d+)?(e-?\d+)?(pt|mm|cm|in|em|fr|deg|rad|%)?/)) return "number";
  if (stream.match(/^[\p{L}_][\p{L}\p{N}_-]*(?=\s*[([])/u)) return "function";
  if (stream.match(/^[\p{L}_][\p{L}\p{N}_-]*(?=\s*:)/u)) return "propertyName";
  if (stream.match(/^[\p{L}_][\p{L}\p{N}_-]*/u)) return "variableName";
  const c = stream.next();
  if (c === "[") state.stack.push("text");
  else if (c === "(" || c === "{") state.stack.push("code");
  else if (/[)}\]]/.test(c) && state.stack.length) state.stack.pop();
  else if (c === "$") state.stack.push("math");
  return null;
};
export const typstLanguage = StreamLanguage.define({
  name: "typst",
  startState: () => ({ stack: [], isShort: false, comment: false, raw: false }),
  copyState: s => ({ ...s, stack: [...s.stack] }),
  token(stream, state) {
    if (state.comment) {
      if (stream.match(/^.*?\*\//)) state.comment = false;
      else stream.skipToEnd();
      return "comment";
    }
    if (state.raw) {
      if (stream.match(/^.*?```/)) state.raw = false;
      else stream.skipToEnd();
      return "string";
    }
    if (stream.match("/*")) {
      state.comment = true;
      return "comment";
    }
    const mode = state.stack.at(-1) ?? "text";
    // after #, one expression: up to the end of its call, or of the line for let, set, show …
    if (state.isShort && !state.stack.slice(state.isShort - 1).length) {
      if (state.line ? stream.eol() : !/^[.([{]/.test(stream.string.slice(stream.pos))) state.isShort = false;
      else if (stream.match(/^\.(?=\p{L})/u)) return null;
      else return stream.match(/^[\p{L}_][\p{L}\p{N}_-]*/u, false) && !state.line ? (stream.match(/^[\p{L}_][\p{L}\p{N}_-]*/u), "function") : inCode(stream, state);
    }
    if (mode === "code") return inCode(stream, state);
    if (mode === "math") {
      if (stream.eat("$")) {
        state.stack.pop();
        return "keyword";
      }
      if (stream.match(/^"[^"]*"?/)) return "string";
      if (stream.match(/^\p{L}{2,}[\w.]*/u)) return "function";
      if (stream.match(/^\d+/)) return "number";
      stream.next();
      return null;
    }
    if (stream.match(/^\/\/.*/)) return "comment";
    if (stream.sol() && stream.match(/^\s*=+\s.*/)) return "heading";
    if (stream.match("```")) {
      if (!stream.match(/^.*?```/)) {
        state.raw = true;
        stream.skipToEnd();
      }
      return "string";
    }
    if (stream.match(/^`[^`]*`/)) return "string";
    if (stream.match(/^\*[^*\n]+\*/)) return "strong";
    if (stream.match(/^_[^_\n]+_(?!\w)/)) return "emphasis";
    if (stream.match(/^<[\w:.-]+>/) || stream.match(/^@[\w:.-]+/)) return "labelName";
    if (stream.eat("$")) {
      state.stack.push("math");
      return "keyword";
    }
    if (stream.eat("#")) {
      const found = stream.match(KEYWORDS) ?? null;
      state.line = !!found;
      if (!found) stream.match(/^[\p{L}_][\p{L}\p{N}_-]*/u);
      state.isShort = state.stack.length + 1;
      return found ? "keyword" : "function";
    }
    if (stream.eat("]")) {
      state.stack.pop();
      return null;
    }
    if (stream.sol() && stream.match(/^\s*[-+/]\s/)) return "keyword";
    if (!stream.match(/^[\p{L}\p{N}\s,;:!?]+/u)) stream.next();
    return null;
  },
  languageData: { commentTokens: { line: "//", block: { open: "/*", close: "*/" } }, closeBrackets: { brackets: ["(", "[", "{", '"', "$"] } },
});
