package nrw;

/** A vertex of a graph, with a name and a mark. */
public class Vertex {
  private final String id;
  private boolean mark;

  public Vertex(String pID) {
    this.id = pID;
  }

  public String getID() {
    return this.id;
  }

  public void setMark(boolean pMark) {
    this.mark = pMark;
  }

  public boolean isMarked() {
    return this.mark;
  }
}
