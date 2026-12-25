package nrw;

/** An edge between two vertices, with a weight and a mark. */
public class Edge {
  private final Vertex[] vertices;
  private double weight;
  private boolean mark;

  public Edge(Vertex pVertex, Vertex pAnotherVertex, double pWeight) {
    this.vertices = new Vertex[] {pVertex, pAnotherVertex};
    this.weight = pWeight;
  }

  /** Both vertices, in a new array. */
  public Vertex[] getVertices() {
    return new Vertex[] {this.vertices[0], this.vertices[1]};
  }

  public void setWeight(double pWeight) {
    this.weight = pWeight;
  }

  public double getWeight() {
    return this.weight;
  }

  public void setMark(boolean pMark) {
    this.mark = pMark;
  }

  public boolean isMarked() {
    return this.mark;
  }
}
