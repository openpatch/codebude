package nrw;

/** A binary tree: empty, or an object with a left and a right tree, which may be empty. */
public class BinaryTree<ContentType> {
  private ContentType content;
  private BinaryTree<ContentType> left;
  private BinaryTree<ContentType> right;

  /** An empty tree. */
  public BinaryTree() {}

  /** A tree with two empty subtrees; an empty tree for null. */
  public BinaryTree(ContentType pContent) {
    this(pContent, null, null);
  }

  /** A tree with these subtrees, null standing for an empty one; an empty tree for a null content. */
  public BinaryTree(ContentType pContent, BinaryTree<ContentType> pLeftTree, BinaryTree<ContentType> pRightTree) {
    if (pContent != null) {
      this.content = pContent;
      this.left = pLeftTree == null ? new BinaryTree<>() : pLeftTree;
      this.right = pRightTree == null ? new BinaryTree<>() : pRightTree;
    }
  }

  public boolean isEmpty() {
    return this.content == null;
  }

  /** Replaces the object; an empty tree gets two empty subtrees. Null changes nothing. */
  public void setContent(ContentType pContent) {
    if (pContent == null) {
      return;
    }
    if (this.isEmpty()) {
      this.left = new BinaryTree<>();
      this.right = new BinaryTree<>();
    }
    this.content = pContent;
  }

  /** The object, or null if the tree is empty. */
  public ContentType getContent() {
    return this.content;
  }

  /** Replaces the left tree; an empty tree, or null, changes nothing. */
  public void setLeftTree(BinaryTree<ContentType> pTree) {
    if (!this.isEmpty() && pTree != null) {
      this.left = pTree;
    }
  }

  /** Replaces the right tree; an empty tree, or null, changes nothing. */
  public void setRightTree(BinaryTree<ContentType> pTree) {
    if (!this.isEmpty() && pTree != null) {
      this.right = pTree;
    }
  }

  /** The left tree, or null if this tree is empty. */
  public BinaryTree<ContentType> getLeftTree() {
    return this.left;
  }

  /** The right tree, or null if this tree is empty. */
  public BinaryTree<ContentType> getRightTree() {
    return this.right;
  }
}
