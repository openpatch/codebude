# A castle from loops and a class of its own.
from pythonscad import *

from castle import Tower, wall

SIZE = 50

castle = [cube([SIZE, SIZE, 1]).color("yellowgreen")]

for x in (0, SIZE):
    for y in (0, SIZE):
        castle.append(Tower(x, y, 22).build())

castle.append(Tower(SIZE / 2, SIZE / 2, 32, radius=8).build())

gate = cylinder(r=5, h=10, fn=32).rotate([90, 0, 0]).translate([SIZE / 2, 5, 0])
castle.append((wall(SIZE, 13) - gate).translate([0, -1.5, 0]))
castle.append(wall(SIZE, 13).translate([0, SIZE - 1.5, 0]))
castle.append(wall(SIZE, 13).rotate([0, 0, 90]).translate([1.5, 0, 0]))
castle.append(wall(SIZE, 13).rotate([0, 0, 90]).translate([SIZE + 1.5, 0, 0]))

show(castle)
print("Parts:", len(castle))
