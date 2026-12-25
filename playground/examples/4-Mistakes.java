/** Press Run to see compile errors. Repair them, then see what happens while it runs. */
public class Main {
  static int[] numbers = {4, 8, 15};

  static int get(int index) {
    return numbers[index];
  }

  public static void main(String[] args) {
    int count = "three";
    for (int i = 0; i <= numbers.length; i++) {
      System.out.println(get(i))
    }
  }
}
