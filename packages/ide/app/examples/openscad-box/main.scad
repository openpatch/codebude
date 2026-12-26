// A box with a lid, made with the library BOSL2.
include <BOSL2/std.scad>

// Outside, in mm
width = 50; // [30:5:100]
depth = 35; // [30:5:100]
height = 25; // [10:5:60]
wall = 2; // [1:0.5:4]
// Show the lid
lid = true;

box();
if (lid) right(width + 10) cover();

module box() color("steelblue") diff()
  cuboid([width, depth, height], rounding = 5, edges = "Z", anchor = BOTTOM, $fn = 48)
    tag("remove") up(wall) position(BOTTOM)
      cuboid([width - 2 * wall, depth - 2 * wall, height], rounding = 4, edges = "Z", anchor = BOTTOM);

module cover() color("orange") {
  cuboid([width, depth, wall], rounding = 5, edges = "Z", anchor = BOTTOM, $fn = 48);
  // the rim that goes into the box, with a little room
  up(wall) rect_tube(size = [width - 2 * wall - 0.4, depth - 2 * wall - 0.4], wall = 1.5, h = 3, rounding = 3.8, anchor = BOTTOM, $fn = 48);
}
