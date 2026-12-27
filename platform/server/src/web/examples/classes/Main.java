import java.util.ArrayList;
import java.util.List;

public class Main {
  public static void main(String[] args) {
    List<Shape> shapes = new ArrayList<>();
    shapes.add(new Circle(2));
    shapes.add(new Rectangle(3, 4));

    double sum = 0;
    for (Shape shape : shapes) {
      System.out.println(shape.getName() + " has the area " + shape.getArea());
      sum += shape.getArea();
    }
    System.out.println("Together: " + sum);
  }
}
