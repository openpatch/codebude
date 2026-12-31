package nrw;

/** Exercise the Java-to-classroom native bridge with changing simulation settings. */
public class Main {
  public static void main(String[] args) {
    Network.Link link = new Network.Link("10.0.0.1", 8000, 1);
    Network.setLossProbability(1);
    link.toClient.write("dropped");
    Network.setLossProbability(0);
    Network.setDelay(100);
    link.toClient.write("delayed");
    Network.setDelay(0);
    Network.setReordering(true);
    link.toClient.write("first");
    link.toClient.write("second");
    // A receiver must not apply a new delay to lines already simulated by the sender.
    Network.setDelay(10000);
    System.out.println("read1=" + link.toClient.read());
    System.out.println("read2=" + link.toClient.read());
    System.out.println("read3=" + link.toClient.read());
    System.out.println("passed");
  }
}
