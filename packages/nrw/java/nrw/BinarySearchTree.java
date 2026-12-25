package nrw;

/** A search tree: everything smaller is on the left, everything greater on the right. */
public class BinarySearchTree<ContentType extends ComparableContent<ContentType>> {
  private ContentType content;
  private BinarySearchTree<ContentType> left;
  private BinarySearchTree<ContentType> right;

  /** An empty tree. */
  public BinarySearchTree() {}

  public boolean isEmpty() {
    return this.content == null;
  }

  /** Adds an object at its place; null, or an object equal to one in the tree, changes nothing. */
  public void insert(ContentType pContent) {
    if (pContent == null) {
      return;
    }
    if (this.isEmpty()) {
      this.content = pContent;
      this.left = new BinarySearchTree<>();
      this.right = new BinarySearchTree<>();
    } else if (pContent.isLess(this.content)) {
      this.left.insert(pContent);
    } else if (pContent.isGreater(this.content)) {
      this.right.insert(pContent);
    }
  }

  /** The left tree, or null if this tree is empty. */
  public BinarySearchTree<ContentType> getLeftTree() {
    return this.left;
  }

  /** The right tree, or null if this tree is empty. */
  public BinarySearchTree<ContentType> getRightTree() {
    return this.right;
  }

  /** The object, or null if the tree is empty. */
  public ContentType getContent() {
    return this.content;
  }

  /** Removes the object equal to this one, if there is one. */
  public void remove(ContentType pContent) {
    if (pContent == null || this.isEmpty()) {
      return;
    }
    if (pContent.isLess(this.content)) {
      this.left.remove(pContent);
    } else if (pContent.isGreater(this.content)) {
      this.right.remove(pContent);
    } else if (this.left.isEmpty()) {
      this.become(this.right);
    } else if (this.right.isEmpty()) {
      this.become(this.left);
    } else {
      // the smallest object on the right takes its place
      BinarySearchTree<ContentType> smallest = this.right;
      while (!smallest.left.isEmpty()) {
        smallest = smallest.left;
      }
      this.content = smallest.content;
      smallest.become(smallest.right);
    }
  }

  private void become(BinarySearchTree<ContentType> other) {
    this.content = other.content;
    BinarySearchTree<ContentType> l = other.left;
    this.right = other.right;
    this.left = l;
  }

  /** The object in the tree equal to this one, or null. */
  public ContentType search(ContentType pContent) {
    if (pContent == null || this.isEmpty()) {
      return null;
    }
    if (pContent.isLess(this.content)) {
      return this.left.search(pContent);
    }
    return pContent.isGreater(this.content) ? this.right.search(pContent) : this.content;
  }
}
