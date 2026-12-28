// Vim key bindings for the code editor, opt-in via the `vim` attribute.
// Uses @replit/codemirror-vim; `:w` saves the file, as in hyperbook's editor.
import { Vim, vim } from "@replit/codemirror-vim";
import { Facet, Prec } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

/** What `:w` does in an editor: save its file. */
const saveFacet = Facet.define();

let commandsDefined = false;

/** `:w` (and `:wa`, `:x`, `:wq`, which cannot close a tab here) save the file. */
function defineCommands() {
  if (commandsDefined) return;
  commandsDefined = true;
  const save = cm => {
    for (const run of cm.cm6.state.facet(saveFacet)) run();
  };
  Vim.defineEx("write", "w", save);
  Vim.defineEx("wall", "wa", save);
  Vim.defineEx("xit", "x", save);
  Vim.defineEx("wq", "wq", save);
}

/** The fat cursor and the status line in Codebude's colors, light and dark. */
const vimTheme = Prec.highest(
  EditorView.theme({
    ".cm-fat-cursor": {
      background: "color-mix(in srgb, var(--accent) 55%, transparent)",
      color: "var(--text)",
    },
    "&:not(.cm-focused) .cm-fat-cursor": {
      background: "none",
      outline: "solid 1px var(--accent)",
    },
    ".cm-vim-panel": {
      fontFamily: "var(--code-font, ui-monospace, monospace)",
      color: "var(--text)",
      background: "var(--panel)",
      borderColor: "var(--line)",
    },
  }),
);

/**
 * Vim key bindings, with the mode in a status line under the text. They go
 * first among the editor's extensions, so Vim sees the keys before the
 * editor's own keymaps. `onSave` is called by `:w`.
 */
export function vimMode(onSave) {
  defineCommands();
  return [vim({ status: true }), saveFacet.of(onSave), vimTheme];
}
