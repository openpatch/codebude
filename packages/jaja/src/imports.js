// Which import may be missing when javac does not know a name. Java alone decides what has to be imported.

const JDK = {
  "java.util": "ArrayList Arrays Collection Collections Comparator Deque ArrayDeque HashMap HashSet Iterator LinkedHashMap LinkedHashSet LinkedList List Map NoSuchElementException Objects Optional PriorityQueue Queue Random Scanner Set Stack TreeMap TreeSet Vector",
  "java.util.function": "BiFunction BinaryOperator Consumer Function Predicate Supplier UnaryOperator",
  "java.util.stream": "Collectors IntStream Stream",
  "java.io": "IOException Serializable",
  "java.nio.file": "Files Path",
  "java.time": "LocalDate LocalDateTime LocalTime",
};

/** All classes that can be imported, and those of java.lang that lessons use: [{ name, path }]. */
export const importable = manifests => [
  ..."String Math Integer Double Boolean Character Object System StringBuilder Thread Runnable Comparable Iterable Exception RuntimeException IllegalArgumentException".split(" ").map(name => ({ name, path: "java.lang." + name })),
  ...Object.entries(JDK).flatMap(([pkg, names]) => names.split(" ").map(name => ({ name, path: `${pkg}.${name}` }))),
  ...manifests.flatMap(m => m.classes.map(path => ({ name: path.split(".").at(-1), path }))),
];

/** The imports that would make the unknown name in this message known. */
export function missingImports(text, manifests) {
  const name = /symbol: +(?:class|variable) (\w+)/.exec(text)?.[1];
  if (name) {
    const classes = [
      ...Object.entries(JDK).filter(([, names]) => names.split(" ").includes(name)).map(([pkg]) => `${pkg}.${name}`),
      ...manifests.flatMap(m => m.classes.filter(c => c.endsWith("." + name))),
    ];
    return classes.map(c => `import ${c};`);
  }
  const method = /symbol: +method (\w+)\(/.exec(text)?.[1];
  return method ? manifests.flatMap(m => m.staticImports ?? []).filter(s => s.methods.includes(method)).map(s => `import static ${s.class}.*;`) : [];
}
