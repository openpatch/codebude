import nrw.Queue;

public class Main {
  public static void main(String[] args) {
    Queue<Patient> waiting = new Queue<>();
    waiting.enqueue(new Patient("Ada", 12));
    waiting.enqueue(new Patient("Linus", 15));
    waiting.enqueue(new Patient("Grace", 9));

    while (!waiting.isEmpty()) {
      Patient next = waiting.front();
      System.out.println(next.getName() + " (" + next.getAge() + ")");
      waiting.dequeue();
    }
  }
}
