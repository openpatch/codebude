// Line icons on a 24 x 24 grid, in the colour of the text.
const PATHS = {
  run: "M5 21V4h13l-3 5 3 5H5", test: "M4 12l5 5L20 6", pause: "M8 5v14M16 5v14", stop: "M8 3h8l5 5v8l-5 5H8l-5-5V8z", fold: "M6 9l6 6 6-6",
  tree: "M3 5h6l2 3h10v11H3z", new: "M12 5v14M5 12h14", upload: "M12 16V4M7 9l5-5 5 5M4 20h16", rename: "M4 20h4L20 8l-4-4L4 16z", remove: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  reset: "M4 5v5h5M4.5 10A8 8 0 1 1 4 14", open: "M3 19V5h6l2 3h8v3M3 19l3-8h16l-3 8z", download: "M12 4v12M7 11l5 5 5-5M4 20h16", full: "M8 3H3v5M21 8V3h-5M16 21h5v-5M3 16v5h5",
  "stage-full": "M3 5h18v14H3zM12 9h5v5M12 15H7v-5", "leave-full": "M3 8h5V3M16 3v5h5M21 16h-5v5M8 21v-5H3",
  picture: "M12 4v12M7 11l5 5 5-5M4 20h16", bigger: "M12 5v14M5 12h14", whole: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5", smaller: "M5 12h14",
};
PATHS.back = "M19 12H5M11 6l-6 6 6 6"; PATHS.forward = "M5 12h14M13 6l6 6-6 6"; PATHS.reload = "M20 5v5h-5M19.5 10A8 8 0 1 0 20 14";
export const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
