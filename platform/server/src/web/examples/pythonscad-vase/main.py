# A twisted vase. The sliders below the model belong to add_parameter.
from math import cos, pi, sin

from pythonscad import *

corners = add_parameter("corners", 6, description="Waves", range=range(3, 13))
height = add_parameter("height", 70, description="Height in mm", range=range(20, 121, 5))
turn = add_parameter("turn", 90, description="Twist in degrees", range=range(0, 361, 15))
paint = add_parameter("paint", "tomato", description="Colour", options=["tomato", "teal", "gold", "slateblue"])


def outline(radius):
    """A circle with waves."""
    points = []
    for i in range(120):
        angle = 2 * pi * i / 120
        r = radius + 3 * sin(corners * angle)
        points.append([r * cos(angle), r * sin(angle)])
    return polygon(points)


outside = outline(22).linear_extrude(height, twist=turn, scale=[1.3, 1.3], slices=60)
inside = outline(20).linear_extrude(height, twist=turn, scale=[1.3, 1.3], slices=60).translate([0, 0, 2])

vase = outside - inside
vase.color(paint).show()
