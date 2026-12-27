// The IDE bundle is about 1 MB, and most pages never open a project: they load it only then, not when the app starts.
// `ideLib()` is null until the bundle has loaded; wherever a <codebude-ide> is open, loading has always finished.
let lib = null, loading = null;
export const ideLib = () => lib;
/** The IDE bundle, as one promise shared by everybody. On a server, web projects run in a frame of their own (web-frame.html). */
export function loadIde() {
  return loading ??= import("../standalone/codebude-ide.js").then(m => {
    if (document.querySelector('meta[name="codebude-server"]')) m.CodebudeIde.webFrame = "/web-frame.html";
    return lib = m;
  });
}
