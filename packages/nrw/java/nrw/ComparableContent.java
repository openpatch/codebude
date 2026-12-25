package nrw;

/** Objects that can be put in order, as a BinarySearchTree needs them. */
public interface ComparableContent<ContentType> {
  boolean isGreater(ContentType pContent);

  boolean isEqual(ContentType pContent);

  boolean isLess(ContentType pContent);
}
