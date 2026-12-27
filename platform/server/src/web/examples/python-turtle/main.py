import turtle


def branch(length):
    """Draws a branch with everything that grows on it, and goes back."""
    if length < 8:
        turtle.dot(7, "#e0719c")
        return
    turtle.pensize(length / 9)
    turtle.forward(length)
    turtle.left(28)
    branch(length * 0.74)
    turtle.right(56)
    branch(length * 0.74)
    turtle.left(28)
    turtle.penup()
    turtle.backward(length)
    turtle.pendown()


turtle.bgcolor("#eaf6f3")
turtle.color("#5b3a1e")
turtle.speed(0)
turtle.tracer(6)

turtle.penup()
turtle.goto(0, -180)
turtle.setheading(90)
turtle.pendown()
branch(88)

turtle.hideturtle()
turtle.update()
