from shapes import Circle, Rectangle

shapes = [Circle(2), Rectangle(3, 4), Rectangle(5, 5)]

for shape in shapes:
    print(shape)

largest = max(shapes, key=lambda shape: shape.area())
print("The largest one:", largest.name)
