package ui.internal;

/** The part of a UI component that the browser host can call back into. */
public interface UiTarget {
  /** A button was clicked. */
  default void clickFromHost() {}

  /** The text of a text field or text area changed. */
  default void textFromHost() {}

  /** The selection of a list changed. */
  default void selectFromHost(int index) {}
}
