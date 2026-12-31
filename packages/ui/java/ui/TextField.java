package ui;

import java.util.ArrayList;
import ui.internal.UiHost;

/**
 * A single-line text input field.
 *
 * <pre>
 * TextField input = new TextField(20);
 * window.add(input);
 * Button ok = new Button("OK") {
 *   public void onClick() {
 *     System.out.println("Input: " + input.getText());
 *   }
 * };
 * window.add(ok);
 * </pre>
 */
public class TextField extends Component {
  private final ArrayList<ChangeListener> listeners = new ArrayList<>();

  /** Creates an empty text field. */
  public TextField() {
    this("", 10);
  }

  /** Creates a text field with the given initial text. */
  public TextField(String text) {
    this(text, 10);
  }

  /** Creates an empty text field with room for about {@code columns} characters. */
  public TextField(int columns) {
    this("", columns);
  }

  /** Creates a text field with the given initial text and width in characters. */
  public TextField(String text, int columns) {
    super(UiHost.createTextField(text, columns), 0, 0);
  }

  /** Returns the current text of the field. */
  public String getText() {
    return UiHost.getText(id);
  }

  /** Sets the text of the field. */
  public void setText(String text) {
    UiHost.setText(id, text);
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
