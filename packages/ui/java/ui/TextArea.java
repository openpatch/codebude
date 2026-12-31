package ui;

import java.util.ArrayList;
import ui.internal.UiHost;

/**
 * A multi-line text area, for displaying or editing longer texts.
 *
 * <pre>
 * TextArea history = new TextArea(10, 30);
 * history.setEditable(false);
 * window.add(history);
 * history.appendLine("First message");
 * history.appendLine("Second message");
 * </pre>
 */
public class TextArea extends Component {
  private final ArrayList<ChangeListener> listeners = new ArrayList<>();

  /** Creates a text area with the given number of rows and columns. */
  public TextArea(int rows, int columns) {
    this(rows, columns, true);
  }

  /** Creates a text area with the given size and whether the user can edit it. */
  public TextArea(int rows, int columns, boolean editable) {
    super(UiHost.createTextArea(rows, columns, editable), 0, 0);
  }

  /** Returns the entire text of the area. */
  public String getText() {
    return UiHost.getText(id);
  }

  /** Sets the entire text of the area. */
  public void setText(String text) {
    UiHost.setText(id, text);
  }

  /** Appends a line of text at the end. */
  public void appendLine(String line) {
    UiHost.appendLine(id, line);
  }

  /** Sets whether the user can edit the text. */
  public void setEditable(boolean editable) {
    UiHost.setEditable(id, editable);
  }

  /**
   * Called when the user changes the text.
   * Override this method to react to the change.
   */
  public void onTextChanged() {}

  /** Registers a listener that is called when the text changes. */
  public void setChangeListener(ChangeListener listener) {
    if (listener != null) this.listeners.add(listener);
  }

  @Override
  public void textFromHost() {
    onTextChanged();
    for (ChangeListener l : new ArrayList<>(listeners)) l.onChange();
  }
}
