// A key ring with your name: change it in the code or below the model.

// Name
name = "Alex";
// Length in mm
length = 60; // [30:1:120]
// Size of the letters
size = 12; // [6:1:20]
// Thickness of the plate
thickness = 3; // [2:0.5:6]

/* [Colours] */
plate = "teal"; // [teal, orange, royalblue, dimgray]
letters = "white"; // [white, gold, black]

$fn = 60;
height = size + 10;

color(plate) difference() {
  plate_shape();
  // the hole for the ring
  translate([height / 2, height / 2, -1]) cylinder(d = 6, h = thickness + 2);
}

color(letters)
  translate([height, height / 2, thickness])
  linear_extrude(1.5)
  text(name, size = size, valign = "center");

module plate_shape() {
  hull() {
    translate([height / 2, height / 2]) cylinder(d = height, h = thickness);
    translate([length - height / 2, height / 2]) cylinder(d = height, h = thickness);
  }
}
