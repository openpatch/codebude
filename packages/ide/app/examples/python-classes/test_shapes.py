from math import pi

from shapes import Circle, Rectangle


def test_area_of_a_circle():
    assert abs(Circle(2).area() - 4 * pi) < 0.001


def test_area_of_a_rectangle():
    assert Rectangle(3, 4).area() == 12


def test_square():
    assert Rectangle(5, 5).is_square()


def test_no_square():
    assert not Rectangle(4, 3).is_square()
