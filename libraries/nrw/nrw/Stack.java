package nrw;

/** A stack: what was put on last is taken off first. */
public class Stack<ContentType> {
  private static class Node<T> {
    final T content;
    final Node<T> below;

    Node(T content, Node<T> below) {
      this.content = content;
      this.below = below;
    }
  }

  private Node<ContentType> top;

  public Stack() {}

  public boolean isEmpty() {
    return this.top == null;
  }

  /** Puts an object on top; null changes nothing. */
  public void push(ContentType pContent) {
    if (pContent != null) {
      this.top = new Node<>(pContent, this.top);
    }
  }

  /** Takes the top object off, if there is one. */
  public void pop() {
    if (this.top != null) {
      this.top = this.top.below;
    }
  }

  /** The top object, or null if the stack is empty. */
  public ContentType top() {
    return this.top == null ? null : this.top.content;
  }

  @Override
  public String toString() {
    StringBuilder text = new StringBuilder("[");
    for (Node<ContentType> n = this.top; n != null; n = n.below) {
      text.append(n == this.top ? "" : ", ").append(n.content);
    }
    return text.append("]").toString();
  }
}
