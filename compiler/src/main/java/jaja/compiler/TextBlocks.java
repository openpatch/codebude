package jaja.compiler;

import java.util.ArrayList;

/** String.stripIndent as Java defines it. TeaVM 0.17's leaves the text as it is if it has an empty line. */
public final class TextBlocks {
  private TextBlocks() {}

  public static String stripIndent(String s) {
    if (s.isEmpty()) {
      return s;
    }
    var lines = new ArrayList<String>();
    int start = 0;
    for (int i = 0; i < s.length(); i++) {
      char c = s.charAt(i);
      if (c == '\n' || c == '\r') {
        lines.add(s.substring(start, i));
        if (c == '\r' && i + 1 < s.length() && s.charAt(i + 1) == '\n') {
          i++;
        }
        start = i + 1;
      }
    }
    lines.add(s.substring(start));
    int min = Integer.MAX_VALUE;
    for (int i = 0; i < lines.size(); i++) {
      int indent = indent(lines.get(i));
      if (indent < lines.get(i).length() || i == lines.size() - 1) { // blank lines do not count, the last one does
        min = Math.min(min, indent);
      }
    }
    var out = new StringBuilder();
    for (int i = 0; i < lines.size(); i++) {
      String line = lines.get(i);
      int end = line.length();
      while (end > 0 && Character.isWhitespace(line.charAt(end - 1))) {
        end--;
      }
      out.append(i == 0 ? "" : "\n").append(end == 0 ? "" : line.substring(min, end));
    }
    return out.toString();
  }

  private static int indent(String line) {
    int i = 0;
    while (i < line.length() && Character.isWhitespace(line.charAt(i))) {
      i++;
    }
    return i;
  }
}
