// The pictures on the buttons for sprites.
import { make } from "./texts.js";

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>', dots: '<path d="M12 5.500v.01M12 12v.01M12 18.500v.01" stroke-width="3.500"/>', eye: '<path d="M2.500 12C5 7.500 8 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.500 6.500-9.500 6.500S5 16.500 2.500 12z"/><circle cx="12" cy="12" r="3"/>', hidden: '<path d="M2.500 12C5 7.500 8 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.500 6.500-9.500 6.500S5 16.500 2.500 12zM4 20L20 4"/>', note: '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', brush: '<path d="M19 4L10 13M9 14c-3 0-3 3-5 5 3 1 7 0 7-3z"/><path d="M18 14v7M14.500 17.500h7"/>', sound: '<path d="M3 9v6h4l5 4V5L7 9z"/><path d="M18 9v7M14.500 12.500h7"/>',
  place: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', across: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>', up: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>', arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>', fold: '<path d="M12 6l-6 6 6 6M19 6l-6 6 6 6"/>', more: '<path d="M4 5h4l1.500 1.500h2L13 5h7v6h-7l-1.500 1.500h-2L8 11H4zM16 14.500v7M12.500 18h7"/>',
};
export const icon = name => {
  const box = make("i", { ariaHidden: "true" });
  box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return box;
};
