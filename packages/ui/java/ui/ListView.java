package ui;

import java.util.ArrayList;
import ui.internal.UiHost;

/**
 * A list of entries that the user can select.
 *
 * <pre>
 * ListView list = new ListView() {
 *   public void onSelectionChanged() {
 *     System.out.println("Selected: " + getSelectedItem());
 *   }
 * };
 * list.add("First entry");
 * list.add("Second entry");
 * window.add(list);
 * </pre>
 */
public class ListView extends Component {
  private final ArrayList<String> items = new ArrayList<>();
  private final ArrayList<SelectionListener> listeners = new ArrayList<>();
  private int selected = -1;

  /** Creates an empty list. */
  public ListView() {
    super(UiHost.createList(), 0, 0);
  }

  /** Appends an entry to the list. */
  public void add(String item) {
    items.add(item);
    UiHost.setItems(id, items.toArray(new String[0]));
  }

  /** Removes the entry at the given index, keeping the selected item when possible. */
  public void remove(int index) {
    if (index < 0 || index >= items.size()) return;
    items.remove(index);
    if (selected > index) selected--;
    else if (selected == index && selected >= items.size()) selected = items.size() - 1;
    UiHost.setItems(id, items.toArray(new String[0]));
    UiHost.setSelectedIndex(id, selected);
  }

  /** Removes all entries. */
  public void clear() {
    items.clear();
    selected = -1;
    UiHost.setItems(id, new String[0]);
    UiHost.setSelectedIndex(id, -1);
  }

  /** Returns the number of entries. */
  public int size() {
    return items.size();
  }

  /** Returns the currently selected entry, or null if none is selected. */
  public String getSelectedItem() {
    return selected >= 0 && selected < items.size() ? items.get(selected) : null;
  }

  /** Returns the index of the selected entry, or -1 if none is selected. */
  public int getSelectedIndex() {
    return selected;
  }

  /** Selects the entry at the given index. */
  public void setSelectedIndex(int index) {
    if (index < -1 || index >= items.size()) return;
    selected = index;
    UiHost.setSelectedIndex(id, index);
  }

  /**
   * Called when the user selects a different entry.
   * Override this method to react to the change.
   */
  public void onSelectionChanged() {}

  /** Registers a listener that is called when the selection changes. */
  public void setSelectionListener(SelectionListener listener) {
    if (listener != null) this.listeners.add(listener);
  }

  @Override
  public void selectFromHost(int index) {
    selected = index;
    onSelectionChanged();
    for (SelectionListener l : new ArrayList<>(listeners)) l.onSelectionChanged();
  }
}
