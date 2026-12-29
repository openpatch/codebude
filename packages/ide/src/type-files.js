// The names of the types of projects, and what a file is called that a project of each type needs to run.
// Without anything else, so that the server can read it too (platform/server/src/shared/project-types.js).
export const STARTS = {
  java: /\.java$/, python: /\.py$/i, web: /\.html?$/i, typst: /\.typ$/i, sql: /\.sql$/i, openscad: /\.scad$/i, p5: /\.js$/i, pythonscad: /\.py$/i,
  ev3: /\.blocks$/i, calliope: /\.calliope$/i, blockflow: /[^/]\/code\.scratch$/i, assembler: /\.asm$/i,
};
