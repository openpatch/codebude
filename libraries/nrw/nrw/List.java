package nrw;

/** A list with one current object, or none ({@link #hasAccess()}). */
public class List<ContentType> {
  private static class Node<T> {
    T content;
    Node<T> previous;
    Node<T> next;

    Node(T content) {
      this.content = content;
    }
  }

  private Node<ContentType> first;
  private Node<ContentType> last;
  private Node<ContentType> current;

  public List() {}

  public boolean isEmpty() {
    return this.first == null;
  }

  /** Whether there is a current object. */
  public boolean hasAccess() {
    return this.current != null;
  }

  /** The object after the current one becomes the current one; behind the last there is none. */
  public void next() {
    if (this.current != null) {
      this.current = this.current.next;
    }
  }

  public void toFirst() {
    this.current = this.first;
  }

  public void toLast() {
    this.current = this.last;
  }

  /** The current object, or null if there is none. */
  public ContentType getContent() {
    return this.current == null ? null : this.current.content;
  }

  /** Replaces the current object; without one, or with null, nothing changes. */
  public void setContent(ContentType pContent) {
    if (pContent != null && this.current != null) {
      this.current.content = pContent;
    }
  }

  /**
   * Inserts an object before the current one, which stays current. An empty list then holds just
   * this object and still has no current one; otherwise nothing happens without a current object.
   */
  public void insert(ContentType pContent) {
    if (pContent == null) {
      return;
    }
    if (this.first == null) {
      this.append(pContent);
    } else if (this.current != null) {
      Node<ContentType> node = new Node<>(pContent);
      node.previous = this.current.previous;
      node.next = this.current;
      if (node.previous == null) {
        this.first = node;
      } else {
        node.previous.next = node;
      }
      this.current.previous = node;
    }
  }

  /** Adds an object at the end; null changes nothing. The current object stays the same. */
  public void append(ContentType pContent) {
    if (pContent == null) {
      return;
    }
    Node<ContentType> node = new Node<>(pContent);
    node.previous = this.last;
    if (this.last == null) {
      this.first = node;
    } else {
      this.last.next = node;
    }
    this.last = node;
  }

  /** Moves everything from the other list to the end of this one. */
  public void concat(List<ContentType> pList) {
    if (pList == null || pList == this || pList.first == null) {
      return;
    }
    if (this.first == null) {
      this.first = pList.first;
    } else {
      this.last.next = pList.first;
      pList.first.previous = this.last;
    }
    this.last = pList.last;
    pList.first = null;
    pList.last = null;
    pList.current = null;
  }

  /** Removes the current object; the one behind it becomes the current one. */
  public void remove() {
    Node<ContentType> node = this.current;
    if (node == null) {
      return;
    }
    if (node.previous == null) {
      this.first = node.next;
    } else {
      node.previous.next = node.next;
    }
    if (node.next == null) {
      this.last = node.previous;
    } else {
      node.next.previous = node.previous;
    }
    this.current = node.next;
  }

  @Override
  public String toString() {
    StringBuilder text = new StringBuilder("[");
    for (Node<ContentType> n = this.first; n != null; n = n.next) {
      text.append(n == this.first ? "" : ", ").append(n.content);
    }
    return text.append("]").toString();
  }
}
