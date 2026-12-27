from pythonscad import *


class Tower:
    def __init__(self, x, y, height, radius=6):
        self.x = x
        self.y = y
        self.height = height
        self.radius = radius

    def build(self):
        body = cylinder(r=self.radius, h=self.height, fn=32).color("lightgray")
        roof = cylinder(r1=self.radius + 2, r2=0, h=self.radius * 1.6, fn=32).up(self.height).color("firebrick")
        return (body | roof).translate([self.x, self.y, 0])


def wall(length, height, thickness=3):
    """A wall along the x axis with battlements."""
    parts = cube([length, thickness, height])
    for x in range(0, length - 2, 5):
        parts |= cube([2.5, thickness, 2.5]).translate([x, 0, height])
    return parts.color("silver")
