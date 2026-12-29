// Line icons on a 24 x 24 grid, in the colour of the text.
const PATHS = {
  console: "M4 5l7 7-7 7M12 19h8", classes: "M8 3h8v6H8zM3 16h7v5H3zM14 16h7v5h-7zM12 9v4M6 16v-3h12v3",
  objects: "M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10", debugger: "M7 8h10v8a5 5 0 0 1-10 0zM9 8V5a3 3 0 0 1 6 0v3M3 7l4 4m10 0 4-4M2 14h5m10 0h5M3 21l4-4m10 0 4 4",
  run: "M5 21V4h13l-3 5 3 5H5", test: "M4 12l5 5L20 6", pause: "M8 5v14M16 5v14", stop: "M8 3h8l5 5v8l-5 5H8l-5-5V8z", fold: "M6 9l6 6 6-6",
  "to-board": "M12 19V5M6 11l6-6 6 6", "to-file": "M12 4v12M7 11l5 5 5-5M4 20h16",
  tree: "M3 5h6l2 3h10v11H3z", tutorial: "M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14", new: "M12 5v14M5 12h14", library: "M4 4h7v7H4zM13 13h7v7h-7zM4 13h7v7H4zM16.500 3.500l4 7h-8z", upload: "M12 16V4M7 9l5-5 5 5M4 20h16", rename: "M4 20h4L20 8l-4-4L4 16z", remove: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  reset: "M4 5v5h5M4.5 10A8 8 0 1 1 4 14", open: "M3 19V5h6l2 3h8v3M3 19l3-8h16l-3 8z", download: "M12 4v12M7 11l5 5 5-5M4 20h16", full: "M8 3H3v5M21 8V3h-5M16 21h5v-5M3 16v5h5",
  "stage-full": "M3 5h18v14H3zM12 9h5v5M12 15H7v-5", "leave-full": "M3 8h5V3M16 3v5h5M21 16h-5v5M8 21v-5H3",
  picture: "M12 4v12M7 11l5 5 5-5M4 20h16", bigger: "M12 5v14M5 12h14", whole: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5", smaller: "M5 12h14",
};
PATHS.code = "M9 7l-5 5 5 5M15 7l5 5-5 5"; PATHS.stage = "M3 5h18v14H3zM10 9.500v5l4.500-2.500z";
PATHS.memory = "M4 4h16v16H4zM4 9.500h16M4 14.500h16M10 4v16";
PATHS.back = "M19 12H5M11 6l-6 6 6 6"; PATHS.forward = "M5 12h14M13 6l6 6-6 6"; PATHS.reload = "M20 5v5h-5M19.5 10A8 8 0 1 0 20 14";
export const hasIcon = name => Object.hasOwn(PATHS, name);
export const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
