package bench;

/** Plain learner code without Scratch: loops, arrays, recursion, strings, objects. */
public class Compute {
  interface Shape { double area(); }
  record Rect(double w, double h) implements Shape { public double area() { return w * h; } }
  record Circle(double r) implements Shape { public double area() { return Math.PI * r * r; } }

  static int fib(int n) {
    return n < 2 ? n : fib(n - 1) + fib(n - 2);
  }

  static int primes(int max) {
    boolean[] composite = new boolean[max + 1];
    int count = 0;
    for (int i = 2; i <= max; i++) {
      if (!composite[i]) {
        count++;
        for (long j = (long) i * i; j <= max; j += i) {
          composite[(int) j] = true;
        }
      }
    }
    return count;
  }

  static int bubble(int n) {
    int[] a = new int[n];
    int seed = 42;
    for (int i = 0; i < n; i++) {
      seed = seed * 1103515245 + 12345;
      a[i] = (seed >>> 8) % 10000;
    }
    for (int i = 0; i < n; i++) {
      for (int j = 0; j < n - 1 - i; j++) {
        if (a[j] > a[j + 1]) {
          int t = a[j];
          a[j] = a[j + 1];
          a[j + 1] = t;
        }
      }
    }
    int h = 0;
    for (int x : a) {
      h = h * 31 + x;
    }
    return h;
  }

  static double shapes(int n) {
    Shape[] all = new Shape[100];
    for (int i = 0; i < all.length; i++) {
      all[i] = i % 2 == 0 ? new Rect(i, i + 1) : new Circle(i);
    }
    double sum = 0;
    for (int k = 0; k < n; k++) {
      sum += all[k % 100].area();
    }
    return sum;
  }

  public static void endless() {
    int i = 0;
    while (true) {
      i++;
    }
  }

  public static String run(String what) {
    return switch (what) {
      case "fib" -> "" + fib(30);
      case "primes" -> "" + primes(1_000_000);
      case "bubble" -> "" + bubble(3000);
      case "shapes" -> "" + shapes(5_000_000);
      default -> "?";
    };
  }
}
