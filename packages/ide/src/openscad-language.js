// Colours for OpenSCAD: a small tokenizer, line by line.
import { StreamLanguage } from "@codemirror/language";

const KEYWORDS = /^(module|function|if|else|for|intersection_for|let|each|use|include|true|false|undef|assert|echo)\b/;
export const openscadLanguage = StreamLanguage.define({
  name: "openscad",
  startState: () => ({ isComment: false, isText: false }),
  copyState: s => ({ ...s }),
  token(stream, state) {
    if (state.isComment) {
      if (stream.match(/^.*?\*\//)) state.isComment = false;
      else stream.skipToEnd();
      return "blockComment";
    }
    if (state.isText) {
      if (stream.match(/^(?:[^"\\]|\\.)*"/)) state.isText = false;
      else stream.skipToEnd();
      return "string";
    }
    if (stream.eatSpace()) return null;
    if (stream.match(/^\/\/.*/)) return "lineComment";
    if (stream.match("/*")) {
      state.isComment = true;
      return "blockComment";
    }
    if (stream.match(/^"/)) {
      state.isText = true;
      return "string";
    }
    if (stream.match(/^<[^<>\s;=]+>/)) return "string";
    if (stream.match(KEYWORDS)) return "keyword";
    if (stream.match(/^(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?/i)) return "number";
    if (stream.match(/^\$\w+/)) return "typeName";
    if (stream.match(/^\w+(?=\s*\()/)) return "function";
    if (stream.match(/^\w+(?=\s*=[^=])/)) return "propertyName";
    if (stream.match(/^\w+/)) return "variableName";
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: "//", block: { open: "/*", close: "*/" } }, closeBrackets: { brackets: ["(", "[", "{", "\""] }, indentOnInput: /^\s*[\])}]$/ },
});
