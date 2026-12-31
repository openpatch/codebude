// The same stylesheet travels with the UI in the IDE and in exported programs.
export const style = `
.jaja-ui {
  --ui-paper: var(--background, #fff);
  --ui-ink: var(--text, #152925);
  --ui-accent: var(--accent, #007864);
  --ui-on-accent: var(--on-accent, #fff);
  --ui-line: color-mix(in srgb, var(--ui-ink) 14%, var(--ui-paper));
  --ui-tint: color-mix(in srgb, var(--ui-accent) 8%, var(--ui-paper));
  display: flex;
  flex: none;
  flex-wrap: wrap;
  justify-content: center;
  align-items: flex-start;
  align-content: flex-start;
  gap: 16px;
  width: 100%;
  min-width: 0;
  padding: 6px 4px 12px;
  font: 14px/1.5 var(--font, system-ui, sans-serif);
  text-align: start;
  color: var(--ui-ink);
  accent-color: var(--ui-accent);
}
.jaja-ui, .jaja-ui * { box-sizing: border-box; }
.jaja-ui [hidden], .jaja-ui .ui-row:not(:has(> :not([hidden]))) { display: none; }
.jaja-ui .ui-window {
  max-width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  border: 1px solid var(--ui-line);
  border-radius: 14px;
  background: var(--ui-paper);
  box-shadow: 0 2px 3px #102e2610, 0 5px 14px #102e260d;
}
.jaja-ui .ui-title {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 18px;
  border-radius: 13px 13px 0 0;
  border-bottom: 1px solid var(--ui-line);
  background: var(--ui-tint);
  color: color-mix(in srgb, var(--ui-accent) 40%, var(--ui-ink));
  font-size: 16px;
  font-weight: 650;
  letter-spacing: -.015em;
}
.jaja-ui .ui-title::before {
  content: "";
  flex: none;
  width: 16px;
  height: 13px;
  color: var(--ui-accent);
  border: 2px solid currentColor;
  border-radius: 4px;
  background: linear-gradient(currentColor, currentColor) 0 3px / 100% 2px no-repeat;
}
.jaja-ui .ui-body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 18px;
}
.jaja-ui .ui-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; width: 100%; }
.jaja-ui .ui-body * { min-width: 0; max-width: 100%; }
.jaja-ui .ui-label { font-weight: 500; }
.jaja-ui .ui-body > .ui-label:has(+ :is(input, select, textarea, .ui-row)) { margin-bottom: -5px; }
.jaja-ui :is(button, input, textarea, select) {
  margin: 0;
  padding: 8px 11px;
  border: 1px solid color-mix(in srgb, var(--ui-ink) 36%, var(--ui-paper));
  border-radius: 8px;
  font: inherit;
  color: inherit;
  background: var(--ui-paper);
}
.jaja-ui .ui-row input:not(.ui-fixed-width) { flex: 1 1 8em; }
.jaja-ui textarea, .jaja-ui select { width: 100%; }
.jaja-ui textarea { resize: vertical; }
.jaja-ui textarea:read-only {
  background: color-mix(in srgb, var(--ui-ink) 3%, var(--ui-paper));
  border-color: var(--ui-line);
  line-height: 1.65;
}
.jaja-ui select { padding: 4px; }
.jaja-ui option { padding: 6px 9px; border-radius: 5px; }
.jaja-ui option:hover { background: var(--ui-tint); }
.jaja-ui option:checked {
  background: var(--ui-accent);
  color: var(--ui-on-accent);
  font-weight: 600;
}
.jaja-ui button {
  cursor: pointer;
  padding-inline: 16px;
  background: var(--ui-accent);
  color: var(--ui-on-accent);
  border-color: transparent;
  font-weight: 600;
  box-shadow: 0 1px 2px #102e2626;
}
.jaja-ui button:hover { background: color-mix(in srgb, var(--ui-accent) 88%, var(--ui-ink)); }
.jaja-ui button:active { box-shadow: inset 0 2px 4px #0003; }
.jaja-ui :is(input, textarea, select):focus {
  border-color: var(--ui-accent);
  outline: 3px solid color-mix(in srgb, var(--ui-accent) 18%, transparent);
  outline-offset: 0;
}
.jaja-ui button:focus-visible { outline: 2px solid var(--ui-accent); outline-offset: 3px; }
`;
