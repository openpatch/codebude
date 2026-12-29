export const svg = (paths: string) => {
  const box = document.createElement("template");
  box.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  return box.content.firstChild;
};
export const icons = {
  home: '<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2 .9 3.5 2.900 3.5 5.5"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 17 5-5 4 4 3-3 6 5"/><circle cx="15.5" cy="8.5" r="1.200"/>', admin: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  library: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
  assets: '<path d="M4 4h7v7H4zM13 13h7v7h-7zM4 13h7v7H4zM16.500 3.500l4 7h-8z"/>',
  down: '<path d="m6 9 6 6 6-6"/>', burger: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
};
export const symbols = {
  burger: () => svg(icons.burger),
  down: () => svg(icons.down),
};
