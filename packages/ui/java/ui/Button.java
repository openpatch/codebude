package ui;

import java.util.ArrayList;
import ui.internal.UiHost;

/**
 * A button that the user can click.
 *
 * There are two ways to react to a click:
 *
 * <p><b>1. Override {@link #onClick()}</b> (simplest):
 * <pre>
 * Button button = new Button("Click me") {
 *   public void onClick() {
 *     System.out.println("Clicked!");
 *   }
 * };
 * </pre>
 *
 * <p><b>2. Register a {@link ClickListener}</b> (teaches interfaces):
 * <pre>
 * Button button = new Button("Click me");
 * button.setClickListener(new ClickListener() {
 *   public void onClick() {
 *     System.out.println("Clicked!");
 *   }
 * });
 * </pre>
 */
public class Button extends Component {
  private String text;
  private final ArrayList<ClickListener> listeners = new ArrayList<>();

  /** Creates a button with the given label. */
  public Button(String text) {
    super(UiHost.createButton(text), 0, 0);
    this.text = text;
  }

  /**
   * Called when the user clicks the button.
   * Override this method to react to the click.
   */
  public void onClick() {}

  /** Registers a listener that is called when the button is clicked. */
  public void setClickListener(ClickListener listener) {
    if (listener != null) this.listeners.add(listener);
  }

  /** Sets the label of the button. */
  public void setText(String text) {
    this.text = text;
    UiHost.setText(id, text);
  }

  /** Returns the label of the button. */
  public String getText() {
    return text;
  }

  @Override
  public void clickFromHost() {
    onClick();
    for (ClickListener l : new ArrayList<>(listeners)) l.onClick();
  }
}
