import nrw.*;

/** The classes of the NRW Abitur: List, Stack, Queue, BinaryTree, BinarySearchTree, Graph … */
public class Main {
  public static void main(String[] args) {
    List<String> guests = new List<>();
    guests.append("Ada");
    guests.append("Linus");
    guests.append("Grace");
    for (guests.toFirst(); guests.hasAccess(); guests.next()) {
      System.out.println("Hello " + guests.getContent());
    }

    Graph map = new Graph();
    for (String city : new String[] {"Essen", "Bochum", "Dortmund"}) {
      map.addVertex(new Vertex(city));
    }
    map.addEdge(new Edge(map.getVertex("Essen"), map.getVertex("Bochum"), 17));
    map.addEdge(new Edge(map.getVertex("Bochum"), map.getVertex("Dortmund"), 22));

    List<Vertex> near = map.getNeighbours(map.getVertex("Bochum"));
    for (near.toFirst(); near.hasAccess(); near.next()) {
      Edge way = map.getEdge(map.getVertex("Bochum"), near.getContent());
      System.out.println("From Bochum to " + near.getContent().getID() + ": " + way.getWeight() + " km");
    }
  }
}
