// What the methods of Java do that lessons use most, in few words: class → "name": [en, de].
export const jdkHelp = {
  String: {
    length: ["The number of characters.", "Die Anzahl der Zeichen."], charAt: ["The character at this position; the first one is 0.", "Das Zeichen an dieser Stelle; das erste hat die 0."],
    substring: ["The part from the first position up to, but without, the second one.", "Der Teil ab der ersten Stelle bis vor die zweite."],
    equals: ["Whether both texts are the same. Use this instead of ==.", "Ob beide Texte gleich sind. Nimm das statt ==."], equalsIgnoreCase: ["Like equals, but A and a are the same.", "Wie equals, aber A und a sind gleich."],
    indexOf: ["The first position where this occurs, or -1.", "Die erste Stelle, an der das vorkommt, oder -1."], contains: ["Whether this occurs in the text.", "Ob das im Text vorkommt."],
    startsWith: ["Whether the text begins with this.", "Ob der Text damit beginnt."], endsWith: ["Whether the text ends with this.", "Ob der Text damit endet."], isEmpty: ["Whether there are no characters.", "Ob es keine Zeichen gibt."],
    toUpperCase: ["A new text in capital letters.", "Ein neuer Text in Großbuchstaben."], toLowerCase: ["A new text in small letters.", "Ein neuer Text in Kleinbuchstaben."], trim: ["A new text without spaces at both ends.", "Ein neuer Text ohne Leerzeichen an beiden Enden."],
    replace: ["A new text in which each of these is replaced.", "Ein neuer Text, in dem jedes davon ersetzt ist."], split: ["Cuts the text at this separator into an array.", "Zerteilt den Text an diesem Trennzeichen in ein Array."],
    compareTo: ["Negative if this text comes first in the alphabet, 0 if equal, else positive.", "Negativ, wenn dieser Text im Alphabet zuerst kommt, 0 bei Gleichheit, sonst positiv."], valueOf: ["Makes a text of any value.", "Macht aus einem beliebigen Wert einen Text."],
    format: ["Puts values into a text, for example \"%.2f\" for two decimal places.", "Setzt Werte in einen Text ein, zum Beispiel \"%.2f\" für zwei Nachkommastellen."], repeat: ["The text this many times.", "Der Text so oft hintereinander."], toCharArray: ["The characters as an array.", "Die Zeichen als Array."],
  },
  Math: {
    random: ["A random number from 0 up to, but without, 1.", "Eine Zufallszahl ab 0 und kleiner als 1."], abs: ["The number without its sign.", "Die Zahl ohne Vorzeichen."], sqrt: ["The square root.", "Die Quadratwurzel."],
    pow: ["The first number to the power of the second.", "Die erste Zahl hoch die zweite."], round: ["The nearest whole number.", "Die nächste ganze Zahl."], floor: ["Rounds down.", "Rundet ab."], ceil: ["Rounds up.", "Rundet auf."],
    max: ["The larger number.", "Die größere Zahl."], min: ["The smaller number.", "Die kleinere Zahl."], sin: ["The sine of an angle in radians.", "Der Sinus eines Winkels im Bogenmaß."], cos: ["The cosine of an angle in radians.", "Der Kosinus eines Winkels im Bogenmaß."], toRadians: ["Turns degrees into radians.", "Wandelt Grad ins Bogenmaß um."],
  },
  List: {
    add: ["Adds an element at the end, or at a position.", "Fügt ein Element am Ende oder an einer Stelle an."], get: ["The element at this position; the first one is 0.", "Das Element an dieser Stelle; das erste hat die 0."],
    set: ["Replaces the element at this position.", "Ersetzt das Element an dieser Stelle."], remove: ["Takes out the element at a position, or this element.", "Entfernt das Element an einer Stelle oder dieses Element."],
    size: ["The number of elements.", "Die Anzahl der Elemente."], isEmpty: ["Whether there are no elements.", "Ob es keine Elemente gibt."], clear: ["Takes out all elements.", "Entfernt alle Elemente."],
    contains: ["Whether this element is in it.", "Ob dieses Element enthalten ist."], indexOf: ["The position of this element, or -1.", "Die Stelle dieses Elements oder -1."], sort: ["Puts the elements in order; null for the natural one.", "Sortiert die Elemente; null für die natürliche Ordnung."],
    removeIf: ["Takes out all elements for which this is true.", "Entfernt alle Elemente, für die das gilt."], forEach: ["Does this with each element.", "Macht das mit jedem Element."], getFirst: ["The first element.", "Das erste Element."], getLast: ["The last element.", "Das letzte Element."],
  },
  Map: {
    put: ["Stores the value under this key.", "Speichert den Wert unter diesem Schlüssel."], get: ["The value of this key, or null.", "Der Wert zu diesem Schlüssel oder null."], getOrDefault: ["The value of this key, or the second value.", "Der Wert zu diesem Schlüssel oder der zweite Wert."],
    containsKey: ["Whether there is a value for this key.", "Ob es zu diesem Schlüssel einen Wert gibt."], remove: ["Takes out this key and its value.", "Entfernt diesen Schlüssel und seinen Wert."], keySet: ["All keys.", "Alle Schlüssel."], values: ["All values.", "Alle Werte."], size: ["The number of keys.", "Die Anzahl der Schlüssel."], entrySet: ["All pairs of key and value.", "Alle Paare aus Schlüssel und Wert."],
  },
  Scanner: {
    nextInt: ["Reads a whole number.", "Liest eine ganze Zahl."], nextDouble: ["Reads a number.", "Liest eine Zahl."], nextLine: ["Reads the rest of the line.", "Liest den Rest der Zeile."], next: ["Reads the next word.", "Liest das nächste Wort."], hasNext: ["Whether there is more.", "Ob noch etwas kommt."], hasNextLine: ["Whether there is another line.", "Ob noch eine Zeile kommt."],
  },
  Random: { nextInt: ["A random whole number from 0 up to, but without, this one.", "Eine ganze Zufallszahl ab 0 und kleiner als diese."], nextDouble: ["A random number from 0 up to, but without, 1.", "Eine Zufallszahl ab 0 und kleiner als 1."], nextBoolean: ["true or false by chance.", "Zufällig true oder false."] },
  Integer: { parseInt: ["Makes a number of a text like \"42\".", "Macht aus einem Text wie \"42\" eine Zahl."] }, Double: { parseDouble: ["Makes a number of a text like \"3.5\".", "Macht aus einem Text wie \"3.5\" eine Zahl."] },
  PrintStream: { println: ["Shows the value in the console and starts a new line.", "Zeigt den Wert in der Konsole und beginnt eine neue Zeile."], print: ["Shows the value in the console.", "Zeigt den Wert in der Konsole."], printf: ["Shows a text with values put in.", "Zeigt einen Text mit eingesetzten Werten."] },
  Object: { toString: ["The object as text.", "Das Objekt als Text."], equals: ["Whether both objects count as equal.", "Ob beide Objekte als gleich gelten."], getClass: ["The class of the object.", "Die Klasse des Objekts."] },
  Arrays: { toString: ["The array as text.", "Das Array als Text."], sort: ["Puts the array in order.", "Sortiert das Array."], fill: ["Sets every place to this value.", "Setzt jede Stelle auf diesen Wert."], asList: ["A list of these elements.", "Eine Liste aus diesen Elementen."] },
};
/** Classes that share their descriptions. */
export const sameAs = { Collection: "List", ArrayList: "List", LinkedList: "List", Iterable: "List", Set: "List", HashSet: "List", Deque: "List", Queue: "List", HashMap: "Map", TreeMap: "Map", CharSequence: "String", Comparable: "String" };
