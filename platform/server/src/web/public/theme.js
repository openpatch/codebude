// The colour theme before the first paint, so that a dark page does not flash white while app.js loads. app.js reads the same setting and offers the change in its menu.
let theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
try { theme = localStorage["codebude-app/theme"] ?? theme; } catch { }
document.documentElement.dataset.theme = theme;
