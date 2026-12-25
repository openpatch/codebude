package nrw;

/** An undirected graph with weighted edges: at most one between two vertices, none from a vertex to itself. */
public class Graph {
  private final List<Vertex> vertices = new List<>();
  private final List<Edge> edges = new List<>();

  public Graph() {}

  /** All vertices, in a new list. */
  public List<Vertex> getVertices() {
    List<Vertex> result = new List<>();
    for (this.vertices.toFirst(); this.vertices.hasAccess(); this.vertices.next()) {
      result.append(this.vertices.getContent());
    }
    result.toFirst();
    return result;
  }

  /** All edges, in a new list. */
  public List<Edge> getEdges() {
    List<Edge> result = new List<>();
    for (this.edges.toFirst(); this.edges.hasAccess(); this.edges.next()) {
      result.append(this.edges.getContent());
    }
    result.toFirst();
    return result;
  }

  /** The vertex with this name, or null. */
  public Vertex getVertex(String pID) {
    for (this.vertices.toFirst(); this.vertices.hasAccess(); this.vertices.next()) {
      if (this.vertices.getContent().getID().equals(pID)) {
        return this.vertices.getContent();
      }
    }
    return null;
  }

  /** Adds a vertex, unless there is one with the same name already. */
  public void addVertex(Vertex pVertex) {
    if (pVertex != null && pVertex.getID() != null && this.getVertex(pVertex.getID()) == null) {
      this.vertices.append(pVertex);
    }
  }

  /** Adds an edge between two different vertices of the graph that have none yet. */
  public void addEdge(Edge pEdge) {
    if (pEdge == null) {
      return;
    }
    Vertex[] v = pEdge.getVertices();
    if (v[0] != null && v[1] != null && v[0] != v[1] && this.getVertex(v[0].getID()) == v[0]
        && this.getVertex(v[1].getID()) == v[1] && this.getEdge(v[0], v[1]) == null) {
      this.edges.append(pEdge);
    }
  }

  /** Removes a vertex and all its edges. */
  public void removeVertex(Vertex pVertex) {
    this.edges.toFirst();
    while (this.edges.hasAccess()) {
      Vertex[] v = this.edges.getContent().getVertices();
      if (v[0] == pVertex || v[1] == pVertex) {
        this.edges.remove();
      } else {
        this.edges.next();
      }
    }
    this.vertices.toFirst();
    while (this.vertices.hasAccess() && this.vertices.getContent() != pVertex) {
      this.vertices.next();
    }
    this.vertices.remove();
  }

  public void removeEdge(Edge pEdge) {
    this.edges.toFirst();
    while (this.edges.hasAccess() && this.edges.getContent() != pEdge) {
      this.edges.next();
    }
    this.edges.remove();
  }

  public void setAllVertexMarks(boolean pMark) {
    for (this.vertices.toFirst(); this.vertices.hasAccess(); this.vertices.next()) {
      this.vertices.getContent().setMark(pMark);
    }
  }

  public boolean allVerticesMarked() {
    for (this.vertices.toFirst(); this.vertices.hasAccess(); this.vertices.next()) {
      if (!this.vertices.getContent().isMarked()) {
        return false;
      }
    }
    return true;
  }

  public void setAllEdgeMarks(boolean pMark) {
    for (this.edges.toFirst(); this.edges.hasAccess(); this.edges.next()) {
      this.edges.getContent().setMark(pMark);
    }
  }

  public boolean allEdgesMarked() {
    for (this.edges.toFirst(); this.edges.hasAccess(); this.edges.next()) {
      if (!this.edges.getContent().isMarked()) {
        return false;
      }
    }
    return true;
  }

  /** All vertices that an edge connects with this one; the new list has no current object yet. */
  public List<Vertex> getNeighbours(Vertex pVertex) {
    List<Vertex> result = new List<>();
    for (this.edges.toFirst(); this.edges.hasAccess(); this.edges.next()) {
      Vertex[] v = this.edges.getContent().getVertices();
      if (v[0] == pVertex) {
        result.append(v[1]);
      } else if (v[1] == pVertex) {
        result.append(v[0]);
      }
    }
    return result;
  }

  /** All edges of a vertex; the new list has no current object yet. */
  public List<Edge> getEdges(Vertex pVertex) {
    List<Edge> result = new List<>();
    for (this.edges.toFirst(); this.edges.hasAccess(); this.edges.next()) {
      Vertex[] v = this.edges.getContent().getVertices();
      if (v[0] == pVertex || v[1] == pVertex) {
        result.append(this.edges.getContent());
      }
    }
    return result;
  }

  /** The edge between two vertices, or null. */
  public Edge getEdge(Vertex pVertex, Vertex pAnotherVertex) {
    for (this.edges.toFirst(); this.edges.hasAccess(); this.edges.next()) {
      Vertex[] v = this.edges.getContent().getVertices();
      if (v[0] == pVertex && v[1] == pAnotherVertex || v[0] == pAnotherVertex && v[1] == pVertex) {
        return this.edges.getContent();
      }
    }
    return null;
  }

  public boolean isEmpty() {
    return this.vertices.isEmpty();
  }
}
