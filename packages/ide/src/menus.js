// What is in the menus at a right click, and the buttons that only one type of project has. The IDE says what is possible and does it: `act` holds a function for each entry.

/** For a file, a folder (with "/" at the end) or a sprite in the tree; `path` is "" below the files. `hasClass`: a Java file with the class it is named after; `isLast`: a project needs one file to start; `isShort`: only what is done with the thing itself, for a tile below the stage. */
export function treeEntries({ T, path, isSprite, isStage, isFixed, isWritten, isLast, hasClass, isShort, may }, act) {
  const isFolder = path.endsWith("/"), add = [{ text: T.menu.newFile, action: act.create, disabled: !may("create") }, { text: T.menu.upload, action: act.upload, disabled: !may("upload") }];
  if (isShort) return [
    { text: isSprite ? T.menu.renameSprite : T.menu.renameFile, action: act.rename, disabled: isFixed || isWritten || !may("rename") }, { text: T.menu.duplicate, action: act.duplicate, disabled: !may("create") || isStage },
    { text: T.menu.remove, action: act.remove, disabled: isFixed || isLast || !may("delete") }, ...isFolder ? [] : [null, { text: T.menu.save, action: act.save }],
  ];
  return !path ? add : [
    ...isFolder ? [] : [{ text: T.menu.open, action: act.open }, null],
    ...hasClass ? [{ text: T.menu.renameClass, action: act.renameClass, disabled: isFixed || !may("rename") }] : [],
    { text: isSprite ? T.menu.renameSprite : isFolder ? T.menu.renameFolder : T.menu.renameFile, action: act.rename, disabled: isFixed || isWritten || !may("rename") },
    ...isFolder && !isSprite ? [] : [{ text: T.menu.duplicate, action: act.duplicate, disabled: !may("create") || isStage }],
    { text: T.menu.remove, action: act.remove, disabled: isFixed || isLast || !may("delete") }, null,
    ...isFolder ? [] : [{ text: T.menu.save, action: act.save }],
    { text: T.menu.copyPath, action: act.copyPath }, null, ...add,
  ];
}

/** For the tab of a file. In the compact layout a tab is only closed (`canRename` is false); renaming is in the tree. */
export function tabEntries({ T, isOnly, canRename, isSprite, isFixed, isWritten, hasClass }, act) {
  return [
    { text: T.close, action: act.close, disabled: isOnly }, { text: T.menu.closeOthers, action: act.closeOthers, disabled: isOnly }, null,
    ...canRename && hasClass ? [{ text: T.menu.renameClass, action: act.renameClass, disabled: isFixed }] : [],
    ...canRename ? [{ text: isSprite ? T.menu.renameSprite : T.menu.renameFile, action: act.rename, disabled: isFixed || isWritten }] : [],
    { text: T.menu.copyPath, action: act.copyPath },
  ];
}

/** For a place in the code. `name`: the name there, or null if it can not be followed; `depth`: how much can be undone. */
export function codeEntries({ T, name, selected, isFixed, depth, canComment, canPause }, act) {
  const ctrl = T.isGerman ? "Strg" : "Ctrl";
  return [
    ...name !== null ? [
      { text: T.menu.definition(name), hint: `${ctrl}+${T.menu.click}`, action: act.definition },
      { text: T.menu.usages(name), action: act.usages },
      { text: T.menu.renameName(name), hint: "F2", action: act.renameName, disabled: isFixed }, null,
    ] : [],
    { text: T.menu.undo, hint: ctrl + "+Z", disabled: isFixed || depth.undo === 0, action: act.undo },
    { text: T.menu.redo, hint: ctrl + "+Y", disabled: isFixed || depth.redo === 0, action: act.redo }, null,
    { text: T.menu.cut, hint: ctrl + "+X", disabled: isFixed || !selected, action: act.cut },
    { text: T.menu.copy, hint: ctrl + "+C", disabled: !selected, action: act.copy },
    { text: T.menu.paste, hint: ctrl + "+V", disabled: isFixed, action: act.paste },
    { text: T.menu.selectAll, hint: ctrl + "+A", action: act.selectAll },
    ...canComment ? [null, { text: T.commentHere, action: act.comment }] : [],
    ...canPause ? [null, { text: T.menu.breakpoint, hint: "F9", action: act.breakpoint }] : [],
  ];
}

/** The `actions` of a type (types.js), as menus and buttons show them. */
export const actionsOf = (type, T, isReady) => (type.actions ?? []).filter(a => a.isPossible?.() ?? true).map(({ id, isWithOutput = false, isExport = false }) => ({
  id, text: T.actions[id][0], menu: T.actions[id][2] ?? T.actions[id][0], isWithOutput, isExport, isEnabled: isWithOutput || isExport || isReady,
}));

/** Draws the buttons of a type. `markup(id)`: of one button. */
export function drawActions(root, actions, { T, markup, run }) {
  for (const b of root.querySelectorAll("button.own")) b.remove();
  for (const { id, isWithOutput, isExport, isEnabled } of actions) {
    if (isExport && !isWithOutput) continue;
    // on a full page, what belongs to the output is in the menu; a player has only that
    const next = isWithOutput ? root.querySelector("#head #stage-full") : root.querySelector("#actions #test");
    if (!next) continue;
    next.insertAdjacentHTML("beforebegin", markup(id));
    const button = next.previousElementSibling, [text, about] = T.actions[id];
    button.className = "own";
    button.lastElementChild.textContent = button.ariaLabel = text;
    if (about) button.title = about;
    button.disabled = !isEnabled;
    button.onclick = () => run(id);
  }
}
