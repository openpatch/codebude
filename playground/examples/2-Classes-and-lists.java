import java.util.ArrayList;
import java.util.List;

interface Shape {
  double area();
}

record Circle(double radius) implements Shape {
  public double area() {
    return Math.PI * radius * radius;
  }
}

record Rectangle(double width, double height) implements Shape {
  public double area() {
    return width * height;
  }
}

public class Main {
  static int factorial(int n) {
    if (n <= 1) {
      return 1;
    }
    return n * factorial(n - 1);
  }

  public static void main(String[] args) {
    List<Shape> shapes = new ArrayList<>();
    shapes.add(new Circle(2));
    shapes.add(new Rectangle(3, 4));
    double sum = 0;
    for (Shape shape : shapes) {
      System.out.println(shape + " has the area " + shape.area());
      sum += shape.area();
    }
    System.out.println("Sum: " + sum);
    System.out.println("5! = " + factorial(5));
  }
}
