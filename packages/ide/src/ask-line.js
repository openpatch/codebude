// Input as in a terminal: a program that waits for a line gets one that is typed at the end of its output.

/** `box`: the output. `answer` gets the line, or null for Ctrl+D (no more input). `isCalm`: does not scroll there. */
export function askLine(box, label, answer, isCalm = false) {
  const input = document.createElement("input");
  input.className = "asked";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("autocapitalize", "none");
  input.enterKeyHint = "send";
  input.ariaLabel = input.placeholder = label;
  input.onkeydown = e => {
    e.stopPropagation();
    const isEnd = e.ctrlKey && e.key === "d";
    if (e.key !== "Enter" && !isEnd || e.isComposing) return;
    e.preventDefault();
    // the next line that is asked for gets the keyboard, too
    const hasFocus = input.getRootNode().activeElement === input;
    input.remove();
    if (hasFocus) box.focus({ preventScroll: true });
    answer(isEnd ? null : input.value);
  };
  box.append(input);
  if (!isCalm) input.scrollIntoView({ block: "nearest" });
  return input;
}
