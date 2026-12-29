// Experiment runtime: the part of the JDK that Scratch's core uses, plus the debugger's hooks.
const $N = globalThis.$N ??= { resources: new Map(), images: new Map(), out: s => console.log(s), err: s => console.error(s) };

// ---- debugger hooks
class $Stop { constructor(m) { this.message = m; } }
const $D = {
  fuel: 1e9, watch: false, /* statements until stop() is asked again */ left: 0, /* may short learner methods run in their plain version? */ fast: false, /* the host finds the Java lines of a JavaScript stack */ where: null, breakpoints: new Set(), mode: null, depth: 0, frames: [], stops: 0, Stop: $Stop,
  out() { throw new $Stop("budget"); },
  enter(name, file, self, scope) { const f = { name, file, self, scope, line: 0 }; this.frames.push(f); return f; },
  leave() { this.frames.pop(); },
  fail(e) { if (e instanceof Object && !(e instanceof $Stop) && !e.$trace) e.$trace = [...this.where ? this.where(e.$at ?? e.js?.stack ?? e.stack ?? "") : [], ...this.frames.slice(-50).reverse()].map(f => new java_lang_StackTraceElement(f)); return e; },
  stop(f) {
    if (--this.fuel < 0) this.out();
    const m = this.mode, n = this.frames.length;
    if (m === "into" || m === "over" && n <= this.depth || m === "out" && n < this.depth) { this.stops++; return true; }
    return this.breakpoints.size > 0 && this.breakpoints.has(f.file + ":" + f.line);
  },
};

// ---- classes
class java_lang_Object {
  $init$$c$java_lang_Object() { return this; }
  equals$Object(o) { return this === o; }
  hashCode$() { return this.$h ??= ($hashSeed = Math.imul($hashSeed, 1103515245) + 12345 | 0) >>> 4; }
  toString$() { return $getClass(this).getName$() + "@" + this.hashCode$().toString(16); }
  clone$() { const c = Object.create(Object.getPrototypeOf(this)); Object.assign(c, this); delete c.$h; return c; }
}
let $hashSeed = 42;
const $names = new Map();
function $iface(C, name, ifs, isIface) {
  C.$interfaces = ifs; C.$name = name; C.$isIface = !!isIface; const cn = name.replaceAll(".", "_"); $names.set(name, C);
  const p = C.prototype; Object.defineProperty(p, C.$tag = "$t_" + cn, { value: true });
  for (const I of ifs) {
    for (const k of Object.getOwnPropertyNames(I.prototype)) if (k !== "constructor" && !(k in p)) Object.defineProperty(p, k, { value: I.prototype[k], writable: true });
  }
}
const $I = (name, methods = {}, ifs = []) => { const C = class extends java_lang_Object {}; for (const k in methods) Object.defineProperty(C.prototype, k, { value: methods[k], writable: true }); $iface(C, name, ifs, true); return C; };
$iface(java_lang_Object, "java.lang.Object", []);

class java_lang_Class extends java_lang_Object {
  constructor(c, n) { super(); this.c = c; this.n = n; }
  getName$() { return this.n; }
  getSimpleName$() { let s = this.n.slice(this.n.lastIndexOf(".") + 1); s = s.slice(s.lastIndexOf("$") + 1); return s.replace(/^\d+/, ""); }
  isInstance$Object(o) { return o != null && o[this.c.$tag] === true; }
  cast$Object(o) { return $cast(o, this.c); }
  getClassLoader$() { return $loader; }
  getResource$String(p) {
    $nn(p);
    const pkg = this.getPackageName$().replaceAll(".", "/");
    return $loader.getResource$String(p.startsWith("/") ? p.slice(1) : pkg ? pkg + "/" + p : p);
  }
  getResourceAsStream$String(p) { return this.getResource$String(p)?.openStream$() ?? null; }
  static forName$String(n) { return this.forName$String$boolean$ClassLoader(n, true, $loader); }
  static forName$String$boolean$ClassLoader(n, init) { const c = $names.get(n); if (!c) throw new java_lang_ClassNotFoundException().$msg(n); if (init) c.$clinit?.(); return $classOf(c); }
  toString$() { return "class " + this.n; }
  getDeclaredConstructor$Class_A(ps) { const begin = "$init$" + ps.map(p => $simple(p.n)).join("$") + "$c$", m = Object.getOwnPropertyNames(this.c.prototype).find(k => k.startsWith(begin)); if (!m) throw new java_lang_NoSuchMethodException().$msg(this.n); return new java_lang_reflect_Constructor(this.c, m, ps); }
}
const $simple = n => n.slice(Math.max(n.lastIndexOf("."), n.lastIndexOf("$")) + 1);
class java_lang_reflect_Constructor extends java_lang_Object { constructor(c, m, ps) { super(); this.c = c; this.m = m; this.ps = ps; } setAccessible$boolean() {}
  newInstance$Object_A(a) { this.c.$clinit?.(); return new this.c()[this.m](...a.map((x, i) => typeof this.ps[i].c === "string" ? $unbox(x) : x)); } }
$iface(java_lang_Class, "java.lang.Class", []);
const $classes = new Map();
function $classOf(c) { let k = $classes.get(c); if (!k) $classes.set(c, k = new java_lang_Class(c, typeof c === "string" ? c : c.$name)); return k; }
let $getClass = function (o) { switch (typeof o) { case "string": return $classOf(java_lang_String); case "number": return $classOf(java_lang_Integer); case "bigint": return $classOf(java_lang_Long); case "boolean": return $classOf(java_lang_Boolean); } return $classOf(o.constructor); };
class java_net_URL extends java_lang_Object {
  constructor(path, bytes) { super(); this.path = path; this.bytes = bytes; }
  openStream$() { return new java_io_InputStream(this.bytes); }
  getPath$() { return "/" + this.path; }
  getFile$() { return this.getPath$(); }
  getProtocol$() { return "resource"; }
  toExternalForm$() { return "resource:/" + this.path; }
  toString$() { return this.toExternalForm$(); }
}
$iface(java_net_URL, "java.net.URL", []);
class java_lang_ClassLoader extends java_lang_Object {
  static getSystemClassLoader$() { return $loader; }
  static getSystemResource$String(p) { return $loader.getResource$String(p); }
  static getSystemResourceAsStream$String(p) { return $loader.getResourceAsStream$String(p); }
  getResource$String(p) { const b = $N.resources.get($nn(p)); return b ? new java_net_URL(p, b) : null; }
  getResourceAsStream$String(p) { return this.getResource$String(p)?.openStream$() ?? null; }
}
$iface(java_lang_ClassLoader, "java.lang.ClassLoader", []);
const $loader = new java_lang_ClassLoader();
class java_lang_Record extends java_lang_Object {} $iface(java_lang_Record, "java.lang.Record", []);

const java_lang_Comparable = $I("java.lang.Comparable"), java_lang_CharSequence = $I("java.lang.CharSequence"), java_lang_Cloneable = $I("java.lang.Cloneable"), java_lang_AutoCloseable = $I("java.lang.AutoCloseable"), java_io_Closeable = $I("java.io.Closeable", {}, [java_lang_AutoCloseable]), java_lang_Runnable = $I("java.lang.Runnable");
const java_lang_Iterable = $I("java.lang.Iterable", { forEach$Consumer(f) { for (const i = this.iterator$(); i.hasNext$();) f.accept$Object(i.next$()); } });
const java_util_function_Consumer = $I("java.util.function.Consumer"), java_util_function_BiConsumer = $I("java.util.function.BiConsumer"), java_util_function_Supplier = $I("java.util.function.Supplier"), java_util_function_Function = $I("java.util.function.Function"),
  java_util_function_Predicate = $I("java.util.function.Predicate"), java_util_function_IntConsumer = $I("java.util.function.IntConsumer"), java_util_function_BooleanSupplier = $I("java.util.function.BooleanSupplier"),
  java_util_function_IntFunction = $I("java.util.function.IntFunction"), java_util_function_BinaryOperator = $I("java.util.function.BinaryOperator"), java_util_Comparator = $I("java.util.Comparator"), java_util_Iterator = $I("java.util.Iterator");

// ---- exceptions
class java_lang_Throwable extends java_lang_Object {
  constructor() { super(); this.message = null; this.cause = null; if ($D.fast && $D.where) this.$at = new Error().stack; }
  $msg(m, c) { this.message = m; this.cause = c ?? null; return this; }
  getMessage$() { return this.message; } getCause$() { return this.cause; } addSuppressed$Throwable() {} getStackTrace$() { return this.$trace ?? []; }
  printStackTrace$() { $print("err", [this.toString$(), ...(this.$trace ?? []).map(t => "\tat " + t.toString$())].join("\n"), true); }
  toString$() { const n = $getClass(this).getName$(), m = this.getMessage$(); return m === null ? n : n + ": " + m; }
}
const $ctors = (C, n, own = n) => { const c = "$c$" + n.replaceAll(".", "_"), p = C.prototype;
  p["$init$" + c] = function () { return this; };
  for (const t of ["Throwable", "IOException"]) { p["$init$" + t + c] = function (e) { return this.$msg(e === null ? null : e.toString$(), e); }; p["$init$String$" + t + c] = function (m, e) { return this.$msg(m, e); }; }
  for (const t of ["String", "Object"]) p["$init$" + t + c] = function (m) { return this.$msg(m === null ? null : $str(m)); }; };
$iface(java_lang_Throwable, "java.lang.Throwable", []); $ctors(java_lang_Throwable, "java.lang.Throwable");
const $ex = (n, S) => { const C = class extends S {}; $iface(C, n, []); $ctors(C, n); return C; };
const java_lang_Exception = $ex("java.lang.Exception", java_lang_Throwable), java_lang_Error = $ex("java.lang.Error", java_lang_Throwable), java_lang_RuntimeException = $ex("java.lang.RuntimeException", java_lang_Exception),
  java_lang_IllegalArgumentException = $ex("java.lang.IllegalArgumentException", java_lang_RuntimeException), java_lang_NumberFormatException = $ex("java.lang.NumberFormatException", java_lang_IllegalArgumentException), java_lang_IllegalStateException = $ex("java.lang.IllegalStateException", java_lang_RuntimeException),
  java_nio_file_InvalidPathException = $ex("java.nio.file.InvalidPathException", java_lang_IllegalArgumentException), java_lang_NullPointerException = $ex("java.lang.NullPointerException", java_lang_RuntimeException), java_lang_ArithmeticException = $ex("java.lang.ArithmeticException", java_lang_RuntimeException),
  java_lang_ClassCastException = $ex("java.lang.ClassCastException", java_lang_RuntimeException), java_lang_IndexOutOfBoundsException = $ex("java.lang.IndexOutOfBoundsException", java_lang_RuntimeException), java_lang_StringIndexOutOfBoundsException = $ex("java.lang.StringIndexOutOfBoundsException", java_lang_IndexOutOfBoundsException), java_lang_NegativeArraySizeException = $ex("java.lang.NegativeArraySizeException", java_lang_RuntimeException), java_lang_ArrayIndexOutOfBoundsException = $ex("java.lang.ArrayIndexOutOfBoundsException", java_lang_IndexOutOfBoundsException),
  java_lang_UnsupportedOperationException = $ex("java.lang.UnsupportedOperationException", java_lang_RuntimeException), java_lang_MatchException = $ex("java.lang.MatchException", java_lang_RuntimeException), java_util_NoSuchElementException = $ex("java.util.NoSuchElementException", java_lang_RuntimeException), java_util_InputMismatchException = $ex("java.util.InputMismatchException", java_util_NoSuchElementException),
  java_io_UncheckedIOException = $ex("java.io.UncheckedIOException", java_lang_RuntimeException), java_io_IOException = $ex("java.io.IOException", java_lang_Exception), java_lang_CloneNotSupportedException = $ex("java.lang.CloneNotSupportedException", java_lang_Exception),
  java_lang_ReflectiveOperationException = $ex("java.lang.ReflectiveOperationException", java_lang_Exception), java_lang_NoSuchMethodException = $ex("java.lang.NoSuchMethodException", java_lang_ReflectiveOperationException), java_lang_reflect_InvocationTargetException = $ex("java.lang.reflect.InvocationTargetException", java_lang_ReflectiveOperationException), java_lang_ClassNotFoundException = $ex("java.lang.ClassNotFoundException", java_lang_ReflectiveOperationException), java_lang_InterruptedException = $ex("java.lang.InterruptedException", java_lang_Exception),
  java_lang_LinkageError = $ex("java.lang.LinkageError", java_lang_Error), java_util_ServiceConfigurationError = $ex("java.util.ServiceConfigurationError", java_lang_Error), java_lang_StackOverflowError = $ex("java.lang.StackOverflowError", java_lang_Error), java_lang_NoSuchFieldError = $ex("java.lang.NoSuchFieldError", java_lang_LinkageError), java_lang_AssertionError = $ex("java.lang.AssertionError", java_lang_Error);
/** What a Java catch sees: JavaScript's own errors become the Java exceptions they stand for. */
function $catch(e) {
  if ($D.frames.length) $D.fail(e);
  if (e instanceof java_lang_Throwable) return e;
  if (e instanceof $Stop) throw e;
  if (e instanceof RangeError && /call stack/.test(e.message)) return new java_lang_StackOverflowError();
  if (e instanceof TypeError && !/is not a function|not a constructor/.test(e.message)) { const x = new java_lang_NullPointerException().$msg(e.message); x.js = e; x.$trace = e.$trace; return x; }
  throw e;
}
const $npe = e => e ?? new java_lang_NullPointerException();
const $nn = x => { if (x == null) throw new java_lang_NullPointerException(); return x; };
function $cast(o, C) { if (o === null || o[C.$tag] === true) return o; throw new java_lang_ClassCastException().$msg("class " + $getClass(o).getName$() + " cannot be cast to class " + C.$name); }
const $is = (o, C) => o != null && o[C.$tag] === true;
function $isArr(o, t) { if (o == null) return false; const k = { "int[]": Int32Array, "double[]": Float64Array, "float[]": Float32Array, "byte[]": Int8Array, "char[]": Uint16Array, "long[]": BigInt64Array, "short[]": Int16Array }[t]; return k ? o instanceof k : Array.isArray(o); }

// ---- numbers, arrays
const $ix = (a, i) => i >= 0 && i < a.length ? i : $oob(i, a.length);
function $oob(i, n) { throw new java_lang_ArrayIndexOutOfBoundsException().$msg("Index " + i + " out of bounds for length " + n); }
const $len = n => { if (n < 0) throw new java_lang_NegativeArraySizeException().$msg("" + n); return n; };
const $newArr = n => new Array($len(n)).fill(null), $arr = a => a;
function $BoolArray(n) { return new Array(n).fill(false); } $BoolArray.of = (...a) => a;
const $multi = (d, f, i = 0) => i === d.length - 1 ? f(d[i]) : Array.from({ length: d[i] }, () => $multi(d, f, i + 1));
const $div = (a, b) => { if (b === 0) throw new java_lang_ArithmeticException().$msg("/ by zero"); return a / b | 0; };
const $rem = (a, b) => { if (b === 0) throw new java_lang_ArithmeticException().$msg("/ by zero"); return a % b | 0; };
const $ldiv = (a, b) => { if (b === 0n) throw new java_lang_ArithmeticException().$msg("/ by zero"); return BigInt.asIntN(64, a / b); };
const $lrem = (a, b) => { if (b === 0n) throw new java_lang_ArithmeticException().$msg("/ by zero"); return a % b; };
const $d2i = x => x >= -2147483648 && x <= 2147483647 ? x | 0 : x !== x ? 0 : x < 0 ? -2147483648 : 2147483647;
const $d2l = x => x !== x ? 0n : x >= 9223372036854775807 ? 9223372036854775807n : x <= -9223372036854775808 ? -9223372036854775808n : BigInt(Math.trunc(x));
function $dstr(x) {
  if (x !== x) return "NaN"; if (x === Infinity) return "Infinity"; if (x === -Infinity) return "-Infinity"; if (x === 0) return 1 / x < 0 ? "-0.0" : "0.0";
  const a = Math.abs(x); let s = String(a);
  if (a >= 1e-3 && a < 1e7) s = s.includes(".") ? s : s + ".0";
  else {
    let [m, e] = a.toExponential().split("e");
    // Java prints at least two significant digits, closest first: JavaScript's shortest can be a
    // single digit ("5e-324"), where Java chooses the closer two-digit decimal ("4.9E-324").
    if (!m.includes(".")) { const t = a.toExponential(1); if (Number(t) === a) [m, e] = t.split("e"); else m += ".0"; }
    s = m + "E" + +e;
  }
  return x < 0 ? "-" + s : s;
}
const $fstr = x => { for (let p = 1; p < 10; p++) { const v = Number(x.toPrecision(p)); if (Math.fround(v) === x) return $dstr(v); } return $dstr(x); };
class java_lang_Number extends java_lang_Object {} $iface(java_lang_Number, "java.lang.Number", []);
class java_lang_Double extends java_lang_Number {
  constructor(v) { super(); this.v = v; }
  doubleValue$() { return this.v; } intValue$() { return $d2i(this.v); } longValue$() { return $d2l(this.v); } floatValue$() { return Math.fround(this.v); }
  equals$Object(o) { return o instanceof java_lang_Double && Object.is(o.v, this.v); } hashCode$() { return $lhash($bits(this.v)); } toString$() { return $dstr(this.v); }
  compareTo$Object(o) { return java_lang_Double.compare$double$double(this.v, o.v); } compareTo$Double(o) { return this.compareTo$Object(o); }
  static valueOf$double(v) { return new java_lang_Double(v); } static isNaN$double(v) { return v !== v; } static isInfinite$double(v) { return v === Infinity || v === -Infinity; } static isFinite$double(v) { return Number.isFinite(v); }
  static parseDouble$String(s) { const t = s.trim(); if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[dDfF]?$/.test(t)) throw new java_lang_NumberFormatException().$msg('For input string: "' + s + '"'); return parseFloat(t); }
  static compare$double$double(a, b) { return a < b ? -1 : a > b ? 1 : 0; } static doubleToLongBits$double(v) { return $bits(v); }
}
Object.assign(java_lang_Double, { _MAX_VALUE: Number.MAX_VALUE, _POSITIVE_INFINITY: Infinity, _NEGATIVE_INFINITY: -Infinity, _NaN: NaN });
$iface(java_lang_Double, "java.lang.Double", [java_lang_Comparable]);
class java_lang_Float extends java_lang_Double { toString$() { return $fstr(this.v); } static valueOf$float(v) { return new java_lang_Float(v); } } $iface(java_lang_Float, "java.lang.Float", []); java_lang_Float._BYTES = 4;
const $dv = new DataView(new ArrayBuffer(8)); const $bits = v => { $dv.setFloat64(0, v); return $dv.getBigInt64(0); }; const $lhash = l => Number(BigInt.asIntN(32, l ^ BigInt.asUintN(64, l) >> 32n));
class java_lang_Character extends java_lang_Object { constructor(v) { super(); this.v = v; } charValue$() { return this.v; } equals$Object(o) { return o instanceof java_lang_Character && o.v === this.v; } hashCode$() { return this.v; } toString$() { return String.fromCharCode(this.v); }
  static valueOf$char(v) { return new java_lang_Character(v); } static toChars$int(c) { return Uint16Array.from(String.fromCodePoint(c), x => x.charCodeAt(0)); } }
$iface(java_lang_Character, "java.lang.Character", [java_lang_Comparable]);
const $boxD = v => new java_lang_Double(v), $boxF = v => new java_lang_Float(v), $boxC = v => new java_lang_Character(v), $unbox = o => typeof o === "object" ? o.v : o;
class java_lang_Integer extends java_lang_Number { static valueOf$int(v) { return v; } static toString$int(v) { return "" + v; } static toHexString$int(v) { return (v >>> 0).toString(16); } static compare$int$int(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  static parseInt$String(s) { if (s === null || !/^[+-]?\d+$/.test(s) || Math.abs(+s) > 2147483648) throw new java_lang_NumberFormatException().$msg('For input string: "' + s + '"'); return +s; } }
Object.assign(java_lang_Integer, { _MAX_VALUE: 2147483647, _MIN_VALUE: -2147483648 }); $iface(java_lang_Integer, "java.lang.Integer", [java_lang_Comparable]);
class java_lang_Long extends java_lang_Number { static valueOf$long(v) { return v; } } java_lang_Long._MAX_VALUE = 9223372036854775807n; $iface(java_lang_Long, "java.lang.Long", [java_lang_Comparable]);
class java_lang_Boolean extends java_lang_Object { static valueOf$boolean(v) { return v; } static getBoolean$String() { return false; } } java_lang_Boolean._TRUE = true; java_lang_Boolean._FALSE = false; $iface(java_lang_Boolean, "java.lang.Boolean", [java_lang_Comparable]);
class java_lang_Math extends java_lang_Object {
  static round$double(x) { return $d2l(Math.floor(x + 0.5)); } static round$float(x) { return $d2i(Math.floor(x + 0.5)); }
  static rint$double(x) { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; }
  static signum$double(x) { return Math.sign(x); } static toRadians$double(d) { return d * 0.017453292519943295; } static toDegrees$double(r) { return r * 57.29577951308232; }
  static abs$int(x) { return x < 0 ? -x | 0 : x; } static abs$long(x) { return x < 0n ? BigInt.asIntN(64, -x) : x; } static abs$double(x) { return Math.abs(x); } static abs$float(x) { return Math.abs(x); }
  static max$long$long(a, b) { return a > b ? a : b; } static min$long$long(a, b) { return a < b ? a : b; } static floorMod$int$int(a, b) { const m = $rem(a, b); return m !== 0 && (m ^ b) < 0 ? m + b : m; }
  static clamp$double$double$double(v, a, b) { return Math.min(b, Math.max(v, a)); } static floorDiv$int$int(a, b) { return Math.floor(a / b) | 0; }
  static max$int$int(a, b) { return a > b ? a : b; } static min$int$int(a, b) { return a < b ? a : b; }
}
for (const f of ["sin", "cos", "tan", "atan", "asin", "acos", "sqrt", "floor", "ceil", "exp", "log", "log10"]) java_lang_Math[f + "$double"] = Math[f];
for (const f of ["atan2", "pow", "hypot"]) java_lang_Math[f + "$double$double"] = Math[f];
for (const f of ["max", "min"]) { java_lang_Math[f + "$double$double"] = Math[f]; java_lang_Math[f + "$float$float"] = Math[f]; }
java_lang_Math._PI = Math.PI; $iface(java_lang_Math, "java.lang.Math", []);

// ---- strings: Java strings are JavaScript strings, their methods live on the prototype under mangled names
const $str = o => o === null || o === undefined ? "null" : typeof o === "object" ? o.toString$ ? o.toString$() : "[" + o.constructor.name : "" + o;
const $shash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return h; };
const $sioobe = (i, n) => { throw new java_lang_StringIndexOutOfBoundsException().$msg("Index " + i + " out of bounds for length " + n); };
class java_lang_String extends java_lang_Object {
  $init$char_A$c$java_lang_String(a) { return String.fromCharCode(...a); } $init$int_A$int$int$c$java_lang_String(a, o, n) { return String.fromCodePoint(...a.subarray(o, o + n)); } $init$byte_A$Charset$c$java_lang_String(b) { return new TextDecoder().decode(b); }
  static valueOf$Object(o) { return $str(o); } static valueOf$double(d) { return $dstr(d); } static valueOf$long(l) { return "" + l; } static valueOf$int(l) { return "" + l; } static valueOf$char(l) { return String.fromCharCode(l); }
  static join$CharSequence$Iterable(s, l) { const r = []; for (const i = l.iterator$(); i.hasNext$();) r.push($str(i.next$())); return r.join(s); }
  static format$String$Object_A(f, a) { return $format(f, a); } static format$Locale$String$Object_A(l, f, a) { return $format(f, a); }
}
$iface(java_lang_String, "java.lang.String", [java_lang_Comparable, java_lang_CharSequence]);
let $format = function (f, a) { let n = 0; return f.replace(/%([-0+, ]*)(\d*)(?:\.(\d+))?([a-zA-Z%])/g, (_, fl, w, p, c) => {
  if (c === "%") return "%"; if (c === "n") return "\n"; const v = a[n++]; let s;
  if (c === "d") { s = $str(v); if (fl.includes(",")) s = s.replace(/\B(?=(\d{3})+$)/g, ","); } else if (c === "f") s = $unbox(v).toFixed(p ?? 6); else if (c === "x") s = (v >>> 0).toString(16); else { s = $str(v); if (p) s = s.slice(0, p); }
  return fl.includes("-") ? s.padEnd(+w) : s.padStart(+w, fl.includes("0") ? "0" : " "); }); }
const $def = (p, ms) => { for (const k in ms) Object.defineProperty(p, k, { value: ms[k], writable: true, configurable: true }); };
const $cmpS = (a, b) => { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) { const d = a.charCodeAt(i) - b.charCodeAt(i); if (d) return d; } return a.length - b.length; };
const $re = (r, f) => new RegExp(r, (f ?? "") + "g");
$def(String.prototype, {
  length$() { return this.length; }, charAt$int(i) { if (i < 0 || i >= this.length) $sioobe(i, this.length); return this.charCodeAt(i); }, isEmpty$() { return this.length === 0; }, isBlank$() { return this.trim() === ""; },
  equals$Object(o) { return "" + this === o; }, hashCode$() { return $shash(this); }, toString$() { return "" + this; }, compareTo$Object(o) { return $cmpS(this, o); }, compareTo$String(o) { return $cmpS(this, o); },
  equalsIgnoreCase$String(o) { return o !== null && this.toLowerCase() === o.toLowerCase(); }, contains$CharSequence(s) { return this.includes($str(s)); }, startsWith$String(s) { return this.startsWith(s); }, endsWith$String(s) { return this.endsWith(s); },
  indexOf$int(c) { return this.indexOf(String.fromCodePoint(c)); }, indexOf$String(s) { return this.indexOf(s); }, indexOf$int$int(c, i) { return this.indexOf(String.fromCodePoint(c), i); }, lastIndexOf$int(c) { return this.lastIndexOf(String.fromCodePoint(c)); },
  substring$int(a) { if (a < 0 || a > this.length) $sioobe(a, this.length); return this.slice(a); }, substring$int$int(a, b) { if (a < 0 || b > this.length || a > b) $sioobe(a, this.length); return this.slice(a, b); },
  replace$char$char(a, b) { return this.replaceAll(String.fromCharCode(a), String.fromCharCode(b)); }, replace$CharSequence$CharSequence(a, b) { return this.replaceAll(a, () => b); }, replaceAll$String$String(r, s) { return this.replace($re(r), s); },
  split$String(r) { const a = this.split(new RegExp(r)); while (a.length > 1 && a.at(-1) === "") a.pop(); return a; }, split$String$int(r, n) { if (n <= 0) return this.split(new RegExp(r)); const out = []; let s = "" + this; while (out.length < n - 1) { const m = new RegExp(r).exec(s); if (!m) break; out.push(s.slice(0, m.index)); s = s.slice(m.index + m[0].length); } out.push(s); return out; },
  trim$() { return this.trim(); }, strip$() { return this.trim(); }, toLowerCase$() { return this.toLowerCase(); }, toUpperCase$() { return this.toUpperCase(); }, toLowerCase$Locale() { return this.toLowerCase(); }, toUpperCase$Locale() { return this.toUpperCase(); },
  codePoints$() { return new java_util_stream_IntStream(Array.from(this, c => c.codePointAt(0))); }, codePointAt$int(i) { return this.codePointAt(i); },
  offsetByCodePoints$int$int(i, n) { return $offset(this, i, n); }, doubleValue$() { throw new TypeError(); },
});
function $offset(s, i, n) { for (; n > 0; n--) i += s.codePointAt(i) > 65535 ? 2 : 1; for (; n < 0; n++) i -= i > 1 && s.codePointAt(i - 2) > 65535 ? 2 : 1; return i; }
$def(Number.prototype, { intValue$() { return this | 0; }, doubleValue$() { return +this; }, longValue$() { return BigInt(+this); }, equals$Object(o) { return o === +this; }, hashCode$() { return this | 0; }, toString$() { return "" + this; }, compareTo$Object(o) { return this - o; }, compareTo$Integer(o) { return this - o; } });
$def(BigInt.prototype, { longValue$() { return BigInt(this); }, intValue$() { return Number(BigInt.asIntN(32, BigInt(this))); }, doubleValue$() { return Number(this); }, equals$Object(o) { return o === BigInt(this); }, hashCode$() { return $lhash(BigInt(this)); }, toString$() { return "" + this; } });
$def(Boolean.prototype, { booleanValue$() { return this == true; }, equals$Object(o) { return o === (this == true); }, hashCode$() { return this == true ? 1231 : 1237; }, toString$() { return "" + this; } });
for (const [p, ts] of [[String, "java_lang_String java_lang_Comparable java_lang_CharSequence"], [Number, "java_lang_Integer java_lang_Number java_lang_Comparable"], [BigInt, "java_lang_Long java_lang_Number java_lang_Comparable"], [Boolean, "java_lang_Boolean java_lang_Comparable"]]) for (const t of (ts + " java_lang_Object").split(" ")) $def(p.prototype, { ["$t_" + t]: true });
class java_lang_StringBuilder extends java_lang_Object {
  constructor() { super(); this.s = ""; }
  $init$$c$java_lang_StringBuilder() { return this; } $init$String$c$java_lang_StringBuilder(s) { this.s = s; return this; } $init$int$c$java_lang_StringBuilder() { return this; }
  append$String(x) { this.s += x; return this; } append$Object(x) { this.s += $str(x); return this; } append$char(c) { this.s += String.fromCharCode(c); return this; } append$int(x) { this.s += x; return this; } append$long(x) { this.s += x; return this; } append$double(x) { this.s += $dstr(x); return this; } append$boolean(x) { this.s += x; return this; }
  appendCodePoint$int(c) { this.s += String.fromCodePoint(c); return this; } length$() { return this.s.length; } setLength$int(n) { this.s = this.s.slice(0, n); } offsetByCodePoints$int$int(i, n) { return $offset(this.s, i, n); } toString$() { return this.s; } charAt$int(i) { return this.s.charCodeAt(i); } isEmpty$() { return this.s === ""; }
}
$iface(java_lang_StringBuilder, "java.lang.StringBuilder", [java_lang_CharSequence]);

// ---- enums, records, pattern switches
class java_lang_Enum extends java_lang_Object {
  $init$String$int$c$java_lang_Enum(n, o) { this.$n = n; this.$o = o; return this; }
  name$() { return this.$n; } ordinal$() { return this.$o; } toString$() { return this.$n; } compareTo$Object(o) { return this.$o - o.$o; } compareTo$Enum(o) { return this.$o - o.$o; } getDeclaringClass$() { const c = $getClass(this); return c.isEnum$() ? c : c.getSuperclass$(); }
  static valueOf$Class$String(c, n) { for (const e of $enums(c)) if (e.$n === n) return e; throw new java_lang_IllegalArgumentException().$msg("No enum constant " + c.n.replaceAll("$", ".") + "." + n); }
}
$iface(java_lang_Enum, "java.lang.Enum", [java_lang_Comparable]);
const $enums = c => { c.c.$clinit?.(); return c.c._$VALUES; };
const $eqF = (a, b, t) => t === "double" ? Object.is(a, b) : a === b || a !== null && typeof a === "object" && !ArrayBuffer.isView(a) && !Array.isArray(a) && a.equals$Object(b);
const $hash = (v, t) => v === null ? 0 : t === "double" ? $lhash($bits(v)) : t === "float" ? v * 1000 | 0 : typeof v === "object" ? v.hashCode$ ? v.hashCode$() : 1 : v.hashCode$();
const $record_equals = (a, b, fs, n, C) => b instanceof C && fs.every(([, f, t]) => $eqF(a[f], b[f], t));
const $record_hashCode = (a, fs) => { let h = 0; for (const [, f, t] of fs) h = Math.imul(h, 31) + $hash(a[f], t) | 0; return h; };
const $record_toString = (a, fs, n) => n + "[" + fs.map(([k, f, t]) => k + "=" + (t === "double" ? $dstr(a[f]) : t === "float" ? $fstr(a[f]) : t === "char" ? String.fromCharCode(a[f]) : $str(a[f]))).join(", ") + "]";
function $typeSwitch(o, i, ls) { if (o === null) return -1; for (; i < ls.length; i++) { const l = ls[i]; if (typeof l === "function" ? $is(o, l) : typeof l === "string" && l.endsWith("[]") ? $isArr(o, l) : o === l) return i; } return ls.length; }
const $enumSwitch = (o, i, ls) => { if (o === null) return -1; for (; i < ls.length; i++) { const l = ls[i]; if (typeof l === "function" ? $is(o, l) : o.$n === l) return i; } return ls.length; };

// ---- collections
const $plain = java_lang_Object.prototype.equals$Object;
const $it = (a, remove) => new $ArrIt(a, remove);
class java_util_AbstractCollection extends java_lang_Object {
  isEmpty$() { return this.size$() === 0; } *$() { for (const i = this.iterator$(); i.hasNext$();) yield i.next$(); }
  addAll$Collection(c) { let r = false; for (const x of $all(c)) r = this.add$Object(x) || r; return r; } removeAll$Collection(c) { return this.removeIf$(x => c.contains$Object(x)); } containsAll$Collection(c) { return $all(c).every(x => this.contains$Object(x)); }
  removeIf$Predicate(p) { return this.removeIf$(x => p.test$Object(x)); } forEach$Consumer(f) { for (const x of $all(this)) f.accept$Object(x); } toArray$() { return $all(this); } toArray$Object_A() { return $all(this); } toArray$IntFunction() { return $all(this); }
  stream$() { return new java_util_stream_Stream($all(this)); } toString$() { return "[" + $all(this).map($str).join(", ") + "]"; }
}
const $all = c => c.a ? c.a.slice() : [...c.$()];
class $ArrIt extends java_lang_Object { constructor(a, rm) { super(); this.a = a; this.i = 0; this.rm = rm; } hasNext$() { return this.i < this.a.length; } next$() { if (this.i >= this.a.length) throw new java_util_NoSuchElementException(); return this.a[this.i++]; } remove$() { this.rm(this); } }
$iface($ArrIt, "java.util.ArrayList$Itr", [java_util_Iterator]);
const java_util_Collection = $I("java.util.Collection", {}, [java_lang_Iterable]), java_util_List = $I("java.util.List", {}, [java_util_Collection]), java_util_Set = $I("java.util.Set", {}, [java_util_Collection]), java_util_Queue = $I("java.util.Queue", {}, [java_util_Collection]);
$iface(java_util_AbstractCollection, "java.util.AbstractCollection", [java_util_Collection]);
const $eq = (a, b) => a === b || a !== null && a.equals$Object(b);
class java_util_ArrayList extends java_util_AbstractCollection {
  constructor(a) { super(); this.a = a ?? []; }
  $init$$c$java_util_ArrayList() { return this; } $init$int$c$java_util_ArrayList() { return this; } $init$Collection$c$java_util_ArrayList(c) { this.a = $all(c); return this; }
  size$() { return this.a.length; } isEmpty$() { return this.a.length === 0; } $chk(i, n) { if (i < 0 || i >= n) throw new java_lang_IndexOutOfBoundsException().$msg("Index " + i + " out of bounds for length " + this.a.length); }
  get$int(i) { const a = this.a; if (i < 0 || i >= a.length) this.$chk(i, a.length); return a[i]; } getFirst$() { return this.get$int(0); } getLast$() { return this.get$int(this.a.length - 1); } set$int$Object(i, x) { this.$chk(i, this.a.length); const o = this.a[i]; this.a[i] = x; return o; }
  add$Object(x) { this.a.push(x); return true; } add$int$Object(i, x) { this.$chk(i, this.a.length + 1); this.a.splice(i, 0, x); } addAll$Collection(c) { const b = $all(c); for (const x of b) this.a.push(x); return b.length > 0; } clear$() { this.a.length = 0; }
  indexOf$Object(x) { for (let i = 0; i < this.a.length; i++) if (x === null ? this.a[i] === null : x === this.a[i] || x.equals$Object(this.a[i])) return i; return -1; } contains$Object(x) { return this.indexOf$Object(x) >= 0; }
  remove$int(i) { this.$chk(i, this.a.length); return this.a.splice(i, 1)[0]; } remove$Object(x) { const i = this.indexOf$Object(x); if (i >= 0) this.a.splice(i, 1); return i >= 0; } removeLast$() { return this.remove$int(this.a.length - 1); }
  iterator$() { return new $ArrIt(this.a, it => this.a.splice(--it.i, 1)); } removeIf$(p) { const b = this.a.filter(x => !p(x)), r = b.length !== this.a.length; if (r) { this.a.length = 0; for (const x of b) this.a.push(x); } return r; }
  sort$Comparator(c) { this.a.sort(c === null ? (x, y) => x.compareTo$Object(y) : (x, y) => c.compare$Object$Object(x, y)); } subList$int$int(a, b) { return new java_util_ArrayList(this.a.slice(a, b)); }
  equals$Object(o) { return o === this || $is(o, java_util_List) && o.size$() === this.a.length && $all(o).every((x, i) => $eq(this.a[i], x)); } hashCode$() { let h = 1; for (const x of this.a) h = Math.imul(h, 31) + $hash(x) | 0; return h; }
}
$iface(java_util_ArrayList, "java.util.ArrayList", [java_util_List]);
class $ImmList extends java_util_ArrayList { $no() { throw new java_lang_UnsupportedOperationException(); } add$Object() { this.$no(); } add$int$Object() { this.$no(); } remove$int() { this.$no(); } remove$Object() { this.$no(); } clear$() { this.$no(); } set$int$Object() { this.$no(); } addAll$Collection() { this.$no(); } sort$Comparator() { this.$no(); } } $iface($ImmList, "java.util.ImmutableCollections$ListN", []);
java_util_List.copyOf$Collection = c => c instanceof $ImmList ? c : new $ImmList($all(c)); java_util_List.of$Object_A = a => new $ImmList(a.slice()); for (let i = 0; i <= 10; i++) java_util_List["of$" + Array(i).fill("Object").join("$")] = (...a) => new $ImmList(a);
class java_util_concurrent_CopyOnWriteArrayList extends java_util_ArrayList { $init$$c$java_util_concurrent_CopyOnWriteArrayList() { return this; } iterator$() { return new $ArrIt(this.a.length ? this.a.slice() : this.a); } } $iface(java_util_concurrent_CopyOnWriteArrayList, "java.util.concurrent.CopyOnWriteArrayList", []);
class java_util_concurrent_ConcurrentLinkedQueue extends java_util_ArrayList { $init$$c$java_util_concurrent_ConcurrentLinkedQueue() { return this; } poll$() { return this.a.length ? this.a.shift() : null; } peek$() { return this.a[0] ?? null; } } $iface(java_util_concurrent_ConcurrentLinkedQueue, "java.util.concurrent.ConcurrentLinkedQueue", [java_util_Queue]);

const java_util_Map$Entry = $I("java.util.Map$Entry"), java_util_Map = $I("java.util.Map");
class $Entry extends java_lang_Object { constructor(k, v) { super(); this.k = k; this.v = v; } getKey$() { return this.k; } getValue$() { return this.v; } setValue$Object(v) { const o = this.v; this.v = v; return o; } toString$() { return $str(this.k) + "=" + $str(this.v); } } $iface($Entry, "java.util.HashMap$Node", [java_util_Map$Entry]);
/** Insertion ordered. Keys with their own equals are looked up through their hash, all others directly. */
class java_util_HashMap extends java_lang_Object {
  constructor() { super(); this.m = new Map(); this.h = null; this.access = false; }
  $key(k, add) {
    if (k === null || typeof k !== "object" || k.equals$Object === $plain) return k;
    const h = k.hashCode$(); this.h ??= new Map(); let b = this.h.get(h); if (b) for (const x of b) if (x.equals$Object(k)) return x;
    if (add) { if (!b) this.h.set(h, b = []); b.push(k); } return k;
  }
  size$() { return this.m.size; } isEmpty$() { return this.m.size === 0; }
  get$Object(k) { k = this.$key(k); const e = this.m.get(k); if (e === undefined) return null; if (this.access) { this.m.delete(k); this.m.set(k, e); } return e.v; }
  getOrDefault$Object$Object(k, d) { const e = this.m.get(this.$key(k)); return e === undefined ? d : e.v; } containsKey$Object(k) { return this.m.has(this.$key(k)); }
  put$Object$Object(k, v) { k = this.$key(k, true); const e = this.m.get(k); if (e !== undefined) { const o = e.v; e.v = v; return o; } this.m.set(k, new $Entry(k, v)); this.o = null; if (this.m.size > (this.max ?? 0)) this.max = this.m.size; return null; }
  putIfAbsent$Object$Object(k, v) { const o = this.get$Object(k); if (o === null) this.put$Object$Object(k, v); return o; }
  computeIfAbsent$Object$Function(k, f) { let v = this.get$Object(k); if (v === null && (v = f.apply$Object(k)) !== null) this.put$Object$Object(k, v); return v; }
  remove$Object(k) { k = this.$key(k); const e = this.m.get(k); if (e === undefined) return null; this.o = null; this.m.delete(k); if (this.h && typeof k === "object" && k !== null) { const b = this.h.get(k.hashCode$()); if (b) b.splice(b.indexOf(k), 1); } return e.v; }
  clear$() { this.m.clear(); this.h = null; this.o = null; } putAll$Map(o) { for (const e of $all(o.entrySet$())) this.put$Object$Object(e.k, e.v); } forEach$BiConsumer(f) { for (const e of [...this.m.values()]) f.accept$Object$Object(e.k, e.v); }
  $es() { return [...this.m.values()]; } keySet$() { return new $View(this, e => e.k); } values$() { return new $View(this, e => e.v); } entrySet$() { return new $View(this, e => e); }
  toString$() { return "{" + this.$es().map(e => e.toString$()).join(", ") + "}"; }
}
$iface(java_util_HashMap, "java.util.HashMap", [java_util_Map]);
class $View extends java_util_AbstractCollection { constructor(m, f) { super(); this.m = m; this.f = f; } size$() { return this.m.size$(); } iterator$() { const es = this.m.$es(); return new $ArrIt(es.map(this.f), it => this.m.remove$Object(es[it.i - 1].k)); } contains$Object(x) { return $all(this).some(y => $eq(x, y)); } removeIf$(p) { let r = false; for (const e of this.m.$es()) if (p(this.f(e))) { this.m.remove$Object(e.k); r = true; } return r; } } $iface($View, "java.util.HashMap$View", [java_util_Set]);
const $map = (n, extra = {}) => { const C = class extends java_util_HashMap {}; $iface(C, n, []); C.prototype["$init$$c$" + n.replaceAll(".", "_")] = function () { return this; }; Object.assign(C.prototype, extra); return C; };
java_util_HashMap.prototype.$init$$c$java_util_HashMap = function () { return this; }; java_util_HashMap.prototype.$init$Map$c$java_util_HashMap = function (m) { this.putAll$Map(m); return this; };
const java_util_LinkedHashMap = $map("java.util.LinkedHashMap", { $init$int$float$boolean$c$java_util_LinkedHashMap(a, b, o) { this.access = o; return this; }, $init$Map$c$java_util_LinkedHashMap(m) { this.putAll$Map(m); return this; } }), java_util_WeakHashMap = $map("java.util.WeakHashMap"), java_util_IdentityHashMap = $map("java.util.IdentityHashMap", { $key(k) { return k; } }), java_util_concurrent_ConcurrentHashMap = $map("java.util.concurrent.ConcurrentHashMap"),
  java_util_EnumMap = $map("java.util.EnumMap", { $init$Class$c$java_util_EnumMap() { return this; }, put$Enum$Object(k, v) { return this.put$Object$Object(k, v); }, $es() { return [...this.m.values()].sort((a, b) => a.k.$o - b.k.$o); } });
java_util_Map.of$ = () => new java_util_HashMap(); for (let i = 1; i <= 10; i++) java_util_Map["of$" + Array(2 * i).fill("Object").join("$")] = (...a) => { const m = new java_util_HashMap(); for (let j = 0; j < a.length; j += 2) m.put$Object$Object(a[j], a[j + 1]); return m; };
class java_util_HashSet extends java_util_AbstractCollection {
  constructor() { super(); this.m = new java_util_HashMap(); } $init$$c$java_util_HashSet() { return this; } $init$Collection$c$java_util_HashSet(c) { this.addAll$Collection(c); return this; }
  size$() { return this.m.m.size; } add$Object(x) { if (this.m.containsKey$Object(x)) return false; this.m.put$Object$Object(x, true); return true; } contains$Object(x) { return this.m.containsKey$Object(x); } remove$Object(x) { return this.m.remove$Object(x) !== null; } clear$() { this.m.clear$(); }
  $list() { return this.m.$es().map(e => e.k); } iterator$() { const a = this.$list(); return new $ArrIt(a, it => this.m.remove$Object(a[it.i - 1])); } removeIf$(p) { let r = false; for (const x of this.$list()) if (p(x)) { this.m.remove$Object(x); r = true; } return r; }
}
$iface(java_util_HashSet, "java.util.HashSet", [java_util_Set]);
class java_util_LinkedHashSet extends java_util_HashSet { $init$$c$java_util_LinkedHashSet() { return this; } $init$Collection$c$java_util_LinkedHashSet(c) { this.addAll$Collection(c); return this; } } $iface(java_util_LinkedHashSet, "java.util.LinkedHashSet", []);
class java_util_EnumSet extends java_util_HashSet { $list() { return super.$list().sort((a, b) => a.$o - b.$o); } static noneOf$Class() { return new java_util_EnumSet(); } static allOf$Class(c) { return $fill(new java_util_EnumSet(), $enums(c)); } } $iface(java_util_EnumSet, "java.util.EnumSet", []);
const $fill = (s, a) => { for (const x of a) s.add$Object(x); return s; };
for (let i = 1; i <= 5; i++) java_util_EnumSet["of$" + Array(i).fill("Enum").join("$")] = (...a) => $fill(new java_util_EnumSet(), a);
java_util_Set.of$Object_A = a => $fill(new java_util_HashSet(), a); java_util_Set.copyOf$Collection = c => $fill(new java_util_HashSet(), $all(c)); for (let i = 0; i <= 10; i++) java_util_Set["of$" + Array(i).fill("Object").join("$")] = (...a) => $fill(new java_util_HashSet(), a);
class java_util_Collections { static synchronizedMap$Map(m) { return m; } static unmodifiableList$List(l) { return l; } static unmodifiableCollection$Collection(l) { return l; } }
class java_util_Objects { static equals$Object$Object(a, b) { return $eq(a, b); } static requireNonNull$Object(o) { return $nn(o); } static hash$Object_A(a) { return new java_util_ArrayList(a).hashCode$(); } }
class java_util_Arrays { static copyOf$float_A$int(a, n) { const r = new a.constructor(n); r.set(a.subarray(0, n)); return r; } static fill$float_A$float(a, v) { a.fill(v); } static toString$Object_A(a) { return "[" + a.map($str).join(", ") + "]"; } static toString$int_A(a) { return "[" + Array.from(a).join(", ") + "]"; } static toString$double_A(a) { return "[" + Array.from(a, $dstr).join(", ") + "]"; } }
for (const t of ["int", "double", "byte", "float"]) { java_util_Arrays[`copyOf$${t}_A$int`] = java_util_Arrays.copyOf$float_A$int; java_util_Arrays[`copyOfRange$${t}_A$int$int`] = (a, x, y) => { const r = new a.constructor(y - x); r.set(a.subarray(x, Math.min(y, a.length))); return r; }; java_util_Arrays[`fill$${t}_A$${t}`] = (a, v) => { a.fill(v); }; java_util_Arrays[`equals$${t}_A$${t}_A`] = (a, b) => a === b || a !== null && b !== null && a.length === b.length && a.every((x, i) => Object.is(x, b[i])); }

// ---- the rest of the JDK that is used
class java_util_concurrent_atomic_AtomicBoolean extends java_lang_Object { constructor() { super(); this.v = false; } $init$$c$java_util_concurrent_atomic_AtomicBoolean() { return this; } get$() { return this.v; } set$boolean(v) { this.v = v; } compareAndSet$boolean$boolean(a, b) { if (this.v !== a) return false; this.v = b; return true; } }
class java_util_concurrent_atomic_AtomicInteger extends java_lang_Object { constructor() { super(); this.v = 0; } $init$$c$java_util_concurrent_atomic_AtomicInteger() { return this; } $init$int$c$java_util_concurrent_atomic_AtomicInteger(v) { this.v = v; return this; } get$() { return this.v; } getAndSet$int(v) { const o = this.v; this.v = v; return o; } incrementAndGet$() { return ++this.v; } getAndIncrement$() { return this.v++; } }
class java_io_InputStream extends java_lang_Object {
  constructor(bytes) { super(); this.b = bytes; this.i = 0; }
  close$() {}
  available$() { return this.b.length - this.i; }
  readAllBytes$() { const b = new Int8Array(this.b.subarray(this.i)); this.i = this.b.length; return b; }
  read$() { return this.i < this.b.length ? this.b[this.i++] & 255 : -1; }
  read$byte_A(b) { return this.read$byte_A$int$int(b, 0, b.length); }
  read$byte_A$int$int(b, off, len) { const n = Math.min(len, this.b.length - this.i); if (n <= 0) return len ? -1 : 0; b.set(this.b.subarray(this.i, this.i + n), off); this.i += n; return n; }
  skip$long(n) { const k = Math.max(0, Math.min(Number(n), this.b.length - this.i)); this.i += k; return BigInt(k); }
}
$iface(java_io_InputStream, "java.io.InputStream", [java_io_Closeable]);
class java_lang_StackTraceElement extends java_lang_Object { constructor(f) { super(); this.f = { name: f.name, file: f.file, line: f.line }; } getClassName$() { return this.f.name.slice(0, this.f.name.lastIndexOf(".")); } getMethodName$() { return this.f.name.slice(this.f.name.lastIndexOf(".") + 1); } getFileName$() { return this.f.file; } getLineNumber$() { return this.f.line; } toString$() { return `${this.f.name}(${this.f.file}:${this.f.line})`; } } $iface(java_lang_StackTraceElement, "java.lang.StackTraceElement", []);
const $print = (k, s, nl) => { if ($N.write) $N.write(k, nl ? s + "\n" : s); else $N[k](s); };
class java_io_PrintStream extends java_lang_Object { constructor(k) { super(); this.k = k; } println$() { $print(this.k, "", true); } printf$String$Object_A(f, a) { $print(this.k, $format(f, a), false); return this; } format$String$Object_A(f, a) { return this.printf$String$Object_A(f, a); } flush$() {} }
for (const [t, f] of [["String", $str], ["Object", $str], ["int", String], ["long", String], ["boolean", String], ["double", x => $dstr(x)], ["float", x => $fstr(x)], ["char", c => String.fromCharCode(c)], ["char_A", a => String.fromCharCode(...a)]]) { java_io_PrintStream.prototype["println$" + t] = function (x) { $print(this.k, f(x), true); }; java_io_PrintStream.prototype["print$" + t] = function (x) { $print(this.k, f(x), false); }; }
class java_lang_System { static nanoTime$() { return BigInt(Math.round(performance.now() * 1e6)); } static currentTimeMillis$() { return BigInt(Date.now()); } static getProperty$String(k) { return this.getProperty$String$String(k, null); }
  static getProperty$String$String(k, d) { if (!$nn(k)) throw new java_lang_IllegalArgumentException(); return $props.getProperty$String$String(k, d); } static identityHashCode$Object(o) { return java_lang_Object.prototype.hashCode$.call(o); }
  static arraycopy$Object$int$Object$int$int(a, i, b, j, n) { if (i < 0 || j < 0 || n < 0 || i + n > a.length || j + n > b.length) $oob(i, a.length); if (a !== b && a.subarray) b.set(a.subarray(i, i + n), j); else if (a !== b || i > j) for (let k = 0; k < n; k++) b[j + k] = a[i + k]; else for (let k = n - 1; k >= 0; k--) b[j + k] = a[i + k]; } }
java_lang_System._out = new java_io_PrintStream("out"); java_lang_System._err = new java_io_PrintStream("err");
class java_lang_Thread extends java_lang_Object { static currentThread$() { return $thread; } static sleep$long() { throw new java_lang_UnsupportedOperationException().$msg("Thread.sleep is not possible here"); } static *sleep$long$$g(ms) { yield Number(ms); } interrupt$() {} getContextClassLoader$() { return $loader; } } const $thread = new java_lang_Thread();
// input: one line at a time; the page's prompt unless the host has something better
const $readLine = text => { const l = $N.readLine ? $N.readLine(text) : typeof prompt === "function" ? prompt(text) : null; return l ?? null; };
class java_lang_IO { static println$Object(o) { $print("out", $str(o), true); } static println$() { $print("out", "", true); } static print$Object(o) { $print("out", $str(o), false); } static readln$() { return $readLine(""); } static readln$String(p) { return $readLine($str(p)); }
  static *readln$$$g() { return yield* java_lang_IO.readln$String$$g(""); } static *readln$String$$g(p) { if (!$N.askLine) return $readLine($str(p)); $print("out", $str(p), false); const l = yield* $askLine(); if (l !== null) $print("out", l, true); return l; } }
/** Waits until the page has a line; null: there is no more. */
function* $askLine() { let l; $N.askLine(x => { l = x ?? null; }); while (l === undefined) yield 20; return l; }
java_lang_System._in = {};
class java_util_Scanner extends java_lang_Object {
  $init$InputStream$c$java_util_Scanner() { this.s = null; return this; } $init$String$c$java_util_Scanner(s) { this.s = ""; this.rest = s; return this; }
  /** Fills the line that the plain versions below read from. */
  *$fill(token) {
    if (this.rest !== undefined || !$N.askLine) return;
    while (!this.$end && (token ? !this.s?.trim() : !this.s && !this.$left)) {
      const l = yield* $askLine();
      if (l === null) this.$end = true;
      else { $print("out", l, true); this.s = l; if (!l) this.$left = true; }
    }
  }
  $more() { if (this.$end) return false; if (this.rest !== undefined) { if (this.rest === null) return false; const i = this.rest.indexOf("\n"); this.s = i < 0 ? this.rest : this.rest.slice(0, i); this.rest = i < 0 ? null : this.rest.slice(i + 1); return true; } const l = $readLine("Input:"); if (l === null) return false; $print("out", l, true); this.s = l; return true; }
  nextLine$() { if (!this.s && !this.$left) { if (!this.$more()) throw new java_util_NoSuchElementException().$msg("No line found"); } const r = this.s; this.s = ""; this.$left = false; return r; }
  next$() { while (!this.s || !this.s.trim()) if (!this.$more()) throw new java_util_NoSuchElementException(); const m = /^\s*(\S+)/.exec(this.s); this.s = this.s.slice(m[0].length); this.$left = true; return m[1]; }
  $num(re, f) { const t = this.next$(); if (!re.test(t)) { this.s = t + this.s; throw new java_util_InputMismatchException().$msg('For input string: "' + t + '"'); } return f(t); }
  nextInt$() { return this.$num(/^[+-]?\d+$/, Number); } nextLong$() { return this.$num(/^[+-]?\d+$/, BigInt); } nextDouble$() { return this.$num(/^[+-]?\d*[.,]?\d+$/, t => Number(t.replace(",", "."))); } nextBoolean$() { return this.$num(/^(true|false)$/i, t => t.toLowerCase() === "true"); }
  $has(re) { while (!this.s || !this.s.trim()) if (!this.$more()) return false; return re.test(/\S+/.exec(this.s)[0]); }
  hasNext$() { return this.$has(/./); } hasNextInt$() { return this.$has(/^[+-]?\d+$/); } hasNextDouble$() { return this.$has(/^[+-]?\d*[.,]?\d+$/); }
  hasNextLine$() { if (this.s || this.$left) return true; if (this.rest !== undefined) return this.rest !== null; if (!this.$more()) return false; this.$left = true; return true; }
  close$() {}
}
for (const m of ["next", "nextLine", "nextInt", "nextLong", "nextDouble", "nextBoolean", "hasNext", "hasNextLine", "hasNextInt", "hasNextDouble"]) java_util_Scanner.prototype[m + "$$$g"] = function* () { yield* this.$fill(!m.endsWith("Line")); return this[m + "$"](); };
$iface(java_util_Scanner, "java.util.Scanner", [java_io_Closeable]);
class java_lang_ref_WeakReference extends java_lang_Object { $init$Object$c$java_lang_ref_WeakReference(o) { this.o = o; return this; } $init$Object$ReferenceQueue$c$java_lang_ref_WeakReference(o) { this.o = o; return this; } get$() { return this.o; } } $iface(java_lang_ref_WeakReference, "java.lang.ref.WeakReference", []);
class java_lang_ref_ReferenceQueue extends java_lang_Object { $init$$c$java_lang_ref_ReferenceQueue() { return this; } poll$() { return null; } }
class java_nio_charset_StandardCharsets {} java_nio_charset_StandardCharsets._UTF_8 = {};
class java_nio_file_Path extends java_lang_Object { constructor(s) { super(); this.s = s; } toAbsolutePath$() { return this; } toString$() { return this.s; } static of$String$String_A(s) { return new java_nio_file_Path(s); } }
class java_nio_file_Files { static isRegularFile$Path$LinkOption_A() { return false; } static isDirectory$Path$LinkOption_A() { return false; } static readAllBytes$Path() { throw new java_io_IOException(); } }
class java_util_ServiceLoader extends java_lang_Object { iterator$() { return new $ArrIt(this.l); } static load$Class$ClassLoader(k) { const s = new java_util_ServiceLoader(); s.l = ($N.services?.[k.n] ?? []).filter(n => $names.has(n)).map(n => { const C = $names.get(n); C.$clinit?.(); return new C()["$init$$c$" + n.replaceAll(".", "_")](); }); return s; } } $iface(java_util_ServiceLoader, "java.util.ServiceLoader", [java_lang_Iterable]);
// the generator that the documentation of java.util.Random specifies
class java_util_Random extends java_lang_Object {
  $init$$c$java_util_Random() { return this.$init$long$c$java_util_Random(BigInt(Math.floor(Math.random() * 2 ** 48))); } $init$long$c$java_util_Random(s) { this.setSeed$long(s); return this; }
  setSeed$long(s) { this.s = (s ^ 0x5DEECE66Dn) & 0xFFFFFFFFFFFFn; this.g = null; } $next(b) { this.s = this.s * 0x5DEECE66Dn + 0xBn & 0xFFFFFFFFFFFFn; return Number(BigInt.asIntN(32, this.s >> BigInt(48 - b))); }
  nextInt$() { return this.$next(32); } nextInt$int(n) { if (n <= 0) throw new java_lang_IllegalArgumentException().$msg("bound must be positive"); let r = this.$next(31); if ((n & -n) === n) return Number(BigInt(n) * BigInt(r) >> 31n); for (let u = r; u - (r = u % n) + (n - 1) > 2147483647; u = this.$next(31)); return r; }
  nextDouble$() { return (this.$next(26) * 134217728 + this.$next(27)) * 2 ** -53; } nextFloat$() { return this.$next(24) / 16777216; } nextBoolean$() { return this.$next(1) !== 0; } nextLong$() { return BigInt.asIntN(64, (BigInt(this.$next(32)) << 32n) + BigInt(this.$next(32))); }
  nextGaussian$() { if (this.g !== null) { const g = this.g; this.g = null; return g; } let a, b, s; do { a = 2 * this.nextDouble$() - 1; b = 2 * this.nextDouble$() - 1; s = a * a + b * b; } while (s >= 1 || s === 0); const m = Math.sqrt(-2 * Math.log(s) / s); this.g = b * m; return a * m; }
}
$iface(java_util_Random, "java.util.Random", []);

class java_util_regex_Matcher extends java_lang_Object { constructor(r, s) { super(); this.r = new RegExp(r.source, "g"); this.s = s; } find$() { this.m = this.r.exec(this.s); return this.m !== null; } group$int(i) { return this.m[i] ?? null; } group$() { return this.m[0]; } }
class java_util_regex_Pattern extends java_lang_Object { static compile$String(s) { const p = new java_util_regex_Pattern(); p.r = new RegExp(s); return p; } matcher$CharSequence(s) { return new java_util_regex_Matcher(this.r, $str(s)); } }
// used by the extensions
java_lang_Character.toString$int = c => String.fromCodePoint(c);
java_lang_Character.toUpperCase$char = c => { const u = String.fromCharCode(c).toUpperCase(); return u.length === 1 ? u.charCodeAt(0) : c; };
java_lang_Double._TYPE = $classOf("double");
java_lang_Character.isWhitespace$char = c => /\s/.test(String.fromCharCode(c)) && c !== 160;
Object.assign(java_lang_Integer, { parseInt$String$int(s, r) { const v = parseInt(s, r); if (v !== v) throw new java_lang_NumberFormatException().$msg('For input string: "' + s + '"'); return v; }, toUnsignedLong$int: v => BigInt(v >>> 0) });
java_lang_Long.parseLong$String = s => { if (!/^[+-]?\d+$/.test(s)) throw new java_lang_NumberFormatException().$msg('For input string: "' + s + '"'); return BigInt(s); };
$def(String.prototype, { codePointCount$int$int(a, b) { return [...this.slice(a, b)].length; }, indexOf$String$int(s, i) { return this.indexOf(s, i); }, lines$() { const a = this.split(/\r\n|\r|\n/); if (a.at(-1) === "") a.pop(); return new java_util_stream_Stream(a); }, matches$String(r) { return new RegExp("^(?:" + r + ")$").test(this); }, startsWith$String$int(s, i) { return this.startsWith(s, i); } });
$def(java_lang_StringBuilder.prototype, { append$CharSequence$int$int(s, a, b) { this.s += $str(s).slice(a, b); return this; } });
/** The host may run a thread next to main ($N.spawn); otherwise its code runs in one go, soon. */
$def(java_lang_Thread.prototype, { $init$$c$java_lang_Thread() { return this; }, $init$Runnable$c$java_lang_Thread(r) { this.r = r; return this; }, $init$String$c$java_lang_Thread(n) { this.n = n; return this; }, $init$Runnable$String$c$java_lang_Thread(r, n) { this.r = r; this.n = n; return this; }, getName$() { return this.n ?? "main"; }, setName$String(n) { this.n = n; }, setDaemon$boolean() {}, isInterrupted$() { return false; }, isAlive$() { return !!this.alive; }, run$() { this.r?.run$(); }, *run$$$g() { if (this.r?.run$$$g) yield* this.r.run$$$g(); else this.r?.run$(); },
  start$() { if (this.started) throw new java_lang_IllegalStateException(); this.started = this.alive = true; const own = Object.getPrototypeOf(this), g = own.run$ === java_lang_Thread.prototype.run$ || Object.hasOwn(own, "run$$$g") ? this.run$$$g() : null; if ($N.spawn && g) $N.spawn(this, g); else setTimeout(() => { this.run$(); this.alive = false; }); } });
$iface(java_lang_Thread, "java.lang.Thread", [java_lang_Runnable]);
java_nio_file_Files.createDirectories$Path$FileAttribute_A = p => p;
$def(java_nio_file_Path.prototype, { getParent$() { const i = this.s.lastIndexOf("/"); return i > 0 ? new java_nio_file_Path(this.s.slice(0, i)) : null; }, resolve$String(o) { return $path(this.s, o); } });
const $path = (...a) => new java_nio_file_Path(a.filter(x => x !== "").join("/").replace(/\/+/g, "/"));
class java_nio_file_Paths { static get$String$String_A(a, b) { return $path(a, ...b); } }
java_util_Arrays.fill$boolean_A$boolean = (a, v) => { a.fill(v); }; java_util_Arrays.stream$Object_A = a => new java_util_stream_Stream(a.slice());
class java_util_Base64$Decoder extends java_lang_Object { decode$String(s) { try { return Int8Array.from(atob(s), c => c.charCodeAt(0)); } catch { throw new java_lang_IllegalArgumentException().$msg("Illegal base64 character"); } } decode$byte_A(b) { return this.decode$String(String.fromCharCode(...b)); } }
class java_util_Base64$Encoder extends java_lang_Object { encodeToString$byte_A(b) { let s = ""; for (const x of b) s += String.fromCharCode(x & 255); return btoa(s); } }
class java_util_Base64 { static getDecoder$() { return new java_util_Base64$Decoder(); } static getEncoder$() { return new java_util_Base64$Encoder(); } }
Object.assign(java_util_Collections, { newSetFromMap$Map: () => new java_util_HashSet(), synchronizedSet$Set: s => s, unmodifiableSet$Set: s => s });
java_util_Objects.requireNonNull$Object$String = (o, m) => { if (o === null) throw new java_lang_NullPointerException().$msg(m); return o; };
$def(java_util_regex_Matcher.prototype, { replaceFirst$String(r) { return this.s.replace(new RegExp(this.r.source), r); } });
// ================================================================== what school programs use
const java_util_ConcurrentModificationException = $ex("java.util.ConcurrentModificationException", java_lang_RuntimeException), java_util_EmptyStackException = $ex("java.util.EmptyStackException", java_lang_RuntimeException);
const java_util_IllegalFormatException = $ex("java.util.IllegalFormatException", java_lang_IllegalArgumentException), java_util_MissingFormatArgumentException = $ex("java.util.MissingFormatArgumentException", java_util_IllegalFormatException), java_util_IllegalFormatConversionException = $ex("java.util.IllegalFormatConversionException", java_util_IllegalFormatException);
const $none = m => { throw new java_util_NoSuchElementException().$msg(m ?? null); };
/** An object of a functional interface made by the runtime. */
const $lams = new Map();
function $lam(I, m, f) { let C = $lams.get(I); if (!C) { C = class extends java_lang_Object {}; $iface(C, I.$name + "$$Lambda", [I]); $lams.set(I, C); } const o = new C(); Object.defineProperty(o, m, { value: f }); return o; }
const java_util_function_UnaryOperator = $I("java.util.function.UnaryOperator", {}, [java_util_function_Function]), java_util_function_BiFunction = $I("java.util.function.BiFunction");
const $fun = f => $lam(java_util_function_Function, "apply$Object", f), $pred = f => $lam(java_util_function_Predicate, "test$Object", f), $cmp = f => $lam(java_util_Comparator, "compare$Object$Object", f);
const $natural = (a, b) => $nn(a).compareTo$Object($nn(b)), $order = c => c === null || c === undefined ? $natural : (a, b) => c.compare$Object$Object(a, b), $sgn = (a, b) => a < b ? -1 : a > b ? 1 : 0;
$def(java_util_function_Function.prototype, { andThen$Function(g) { return $fun(x => g.apply$Object(this.apply$Object(x))); }, compose$Function(g) { return $fun(x => this.apply$Object(g.apply$Object(x))); } });
java_util_function_Function.identity$ = () => $fun(x => x); java_util_function_UnaryOperator.identity$ = () => $lam(java_util_function_UnaryOperator, "apply$Object", x => x);
$def(java_util_function_UnaryOperator.prototype, { andThen$Function: java_util_function_Function.prototype.andThen$Function, compose$Function: java_util_function_Function.prototype.compose$Function });
for (const I of [java_util_function_BiFunction, java_util_function_BinaryOperator]) $def(I.prototype, { andThen$Function(g) { return $lam(java_util_function_BiFunction, "apply$Object$Object", (a, b) => g.apply$Object(this.apply$Object$Object(a, b))); } });
$def(java_util_function_BinaryOperator.prototype, { ["$t_java_util_function_BiFunction"]: true });
$def(java_util_function_Predicate.prototype, { negate$() { return $pred(x => !this.test$Object(x)); }, and$Predicate(p) { return $pred(x => this.test$Object(x) && p.test$Object(x)); }, or$Predicate(p) { return $pred(x => this.test$Object(x) || p.test$Object(x)); } });
Object.assign(java_util_function_Predicate, { not$Predicate: p => p.negate$(), isEqual$Object: o => $pred(x => $eq(o, x)) });
$def(java_util_function_Consumer.prototype, { andThen$Consumer(g) { return $lam(java_util_function_Consumer, "accept$Object", x => { this.accept$Object(x); g.accept$Object(x); }); } });
const $by = (f, c = $natural) => $cmp((a, b) => c(f(a), f(b)));
$def(java_util_Comparator.prototype, { reversed$() { return $cmp((a, b) => this.compare$Object$Object(b, a)); }, $then(c) { return $cmp((a, b) => this.compare$Object$Object(a, b) || c.compare$Object$Object(a, b)); }, thenComparing$Comparator(c) { return this.$then(c); } });
Object.assign(java_util_Comparator, { comparing$Function: f => $by(x => f.apply$Object(x)), comparing$Function$Comparator: (f, c) => $by(x => f.apply$Object(x), $order(c)), comparingInt$ToIntFunction: f => $by(x => f.applyAsInt$Object(x), $sgn), comparingDouble$ToDoubleFunction: f => $by(x => f.applyAsDouble$Object(x), $sgn), comparingLong$ToLongFunction: f => $by(x => f.applyAsLong$Object(x), $sgn), naturalOrder$: () => $cmp($natural), reverseOrder$: () => $cmp((a, b) => $natural(b, a)) });
for (const m of ["comparing$Function", "comparing$Function$Comparator", "comparingInt$ToIntFunction", "comparingDouble$ToDoubleFunction", "comparingLong$ToLongFunction"]) $def(java_util_Comparator.prototype, { ["thenC" + m.slice(1)](...a) { return this.$then(java_util_Comparator[m](...a)); } });
$def(java_util_Iterator.prototype, { remove$() { throw new java_lang_UnsupportedOperationException().$msg("remove"); }, forEachRemaining$Consumer(f) { while (this.hasNext$()) f.accept$Object(this.next$()); } });
Object.assign(java_util_Map$Entry, { comparingByKey$: () => $by(e => e.getKey$()), comparingByValue$: () => $by(e => e.getValue$()), comparingByKey$Comparator: c => $by(e => e.getKey$(), $order(c)), comparingByValue$Comparator: c => $by(e => e.getValue$(), $order(c)) });
java_util_Map.entry$Object$Object = (k, v) => new $Entry(k, v); $def($Entry.prototype, { equals$Object(o) { return $is(o, java_util_Map$Entry) && $eq(this.k, o.getKey$()) && $eq(this.v, o.getValue$()); }, hashCode$() { return $hash(this.k) ^ $hash(this.v); } });

// ---- numbers and characters
const $exact = (v, t = "integer") => { if (t === "integer" ? v !== (v | 0) : BigInt.asIntN(64, v) !== v) throw new java_lang_ArithmeticException().$msg(t + " overflow"); return v; };
Object.assign(java_lang_Math, { random$: () => Math.random(), cbrt$double: Math.cbrt, clamp$long$int$int: (v, a, b) => Number(v < BigInt(a) ? a : v > BigInt(b) ? b : v), clamp$long$long$long: (v, a, b) => v < a ? a : v > b ? b : v, signum$float: Math.sign,
  addExact$int$int: (a, b) => $exact(a + b), subtractExact$int$int: (a, b) => $exact(a - b), multiplyExact$int$int: (a, b) => $exact(a * b), toIntExact$long: v => $exact(Number(v)), addExact$long$long: (a, b) => $exact(a + b, "long"), multiplyExact$long$long: (a, b) => $exact(a * b, "long"),
  floorMod$long$long: (a, b) => { const m = $lrem(a, b); return m !== 0n && (m < 0n) !== (b < 0n) ? m + b : m; }, floorMod$long$int: (a, b) => Number(java_lang_Math.floorMod$long$long(a, BigInt(b))), floorDiv$int$int: (a, b) => { if (b === 0) $div(a, b); return Math.floor(a / b) | 0; }, _E: Math.E });
for (const f of ["sinh", "cosh", "tanh"]) java_lang_Math[f + "$double"] = Math[f];
const $nfe = s => { throw new java_lang_NumberFormatException().$msg(s === null ? 'Cannot parse null string: null' : 'For input string: "' + s + '"'); };
java_lang_Integer.parseInt$String = s => { if (s === null || !/^[+-]?\d+$/.test(s) || +s > 2147483647 || +s < -2147483648) $nfe(s); return +s; };
Object.assign(java_lang_Integer, { valueOf$String: s => java_lang_Integer.parseInt$String(s), toBinaryString$int: v => (v >>> 0).toString(2), toOctalString$int: v => (v >>> 0).toString(8), toString$int$int: (v, r) => v.toString(r), sum$int$int: (a, b) => a + b | 0, max$int$int: (a, b) => a > b ? a : b, min$int$int: (a, b) => a < b ? a : b, signum$int: Math.sign, hashCode$int: v => v, bitCount$int: v => { let n = 0; for (v >>>= 0; v; v = v & v - 1) n++; return n; } });
Object.assign(java_lang_Long, { valueOf$String: s => java_lang_Long.parseLong$String(s), toString$long: v => "" + v, compare$long$long: $sgn, sum$long$long: (a, b) => BigInt.asIntN(64, a + b), max$long$long: (a, b) => a > b ? a : b, min$long$long: (a, b) => a < b ? a : b, _MIN_VALUE: -9223372036854775808n });
java_lang_Double.compare$double$double = (a, b) => a < b ? -1 : a > b ? 1 : Object.is(a, b) ? 0 : a !== a ? 1 : b !== b ? -1 : Object.is(a, 0) ? 1 : -1;
Object.assign(java_lang_Double, { toString$double: $dstr, valueOf$String: s => $boxD(java_lang_Double.parseDouble$String($nn(s))), sum$double$double: (a, b) => a + b, max$double$double: Math.max, min$double$double: Math.min, _MIN_VALUE: Number.MIN_VALUE }); java_lang_Float.toString$float = $fstr; java_lang_Float.parseFloat$String = s => Math.fround(java_lang_Double.parseDouble$String(s));
$def(java_lang_Double.prototype, { isNaN$() { return this.v !== this.v; } });
Object.assign(java_lang_Boolean, { parseBoolean$String: s => s !== null && s.toLowerCase() === "true", valueOf$String: s => java_lang_Boolean.parseBoolean$String(s), toString$boolean: v => "" + v, compare$boolean$boolean: (a, b) => a === b ? 0 : a ? 1 : -1 });
$def(Boolean.prototype, { compareTo$Object(o) { return java_lang_Boolean.compare$boolean$boolean(this == true, o); }, compareTo$Boolean(o) { return this.compareTo$Object(o); } });
$def(Number.prototype, { compareTo$Object(o) { return $sgn(+this, $nn(o)); }, compareTo$Integer(o) { return $sgn(+this, $nn(o)); }, floatValue$() { return Math.fround(+this); } });
$def(BigInt.prototype, { compareTo$Object(o) { return $sgn(BigInt(this), $nn(o)); }, compareTo$Long(o) { return this.compareTo$Object(o); } });
$def(java_lang_Character.prototype, { compareTo$Object(o) { return this.v - o.v; }, compareTo$Character(o) { return this.v - o.v; } });
for (const [n, re] of [["isDigit", /^\p{Nd}$/u], ["isLetter", /^\p{L}$/u], ["isLetterOrDigit", /^[\p{L}\p{Nd}]$/u], ["isUpperCase", /^\p{Uppercase}$/u], ["isLowerCase", /^\p{Lowercase}$/u], ["isAlphabetic", /^\p{Alphabetic}$/u]]) for (const t of ["char", "int"]) java_lang_Character[n + "$" + t] = c => re.test(String.fromCodePoint(c));
Object.assign(java_lang_Character, { getNumericValue$char: c => { const v = parseInt(String.fromCharCode(c), 36); return v === v ? v : -1; }, toString$char: c => String.fromCharCode(c), toLowerCase$char: c => { const u = String.fromCharCode(c).toLowerCase(); return u.length === 1 ? u.charCodeAt(0) : c; }, compare$char$char: (a, b) => a - b, hashCode$char: c => c, isSpaceChar$char: c => /[\p{Z}]/u.test(String.fromCharCode(c)), _MAX_VALUE: 65535, _MIN_VALUE: 0 });
/** The value of a digit or a Latin letter, also a full-width one, in this base, or -1. The digits of each script follow each other from 0 to 9. */
java_lang_Character.digit$int$int = (c, radix) => {
  let v = -1;
  if (java_lang_Character.isDigit$int(c)) { let zero = c; while (java_lang_Character.isDigit$int(zero - 1)) zero--; v = (c - zero) % 10; }
  else for (const a of [65, 97, 0xFF21, 0xFF41]) if (c >= a && c < a + 26) v = c - a + 10;
  return radix >= 2 && radix <= 36 && v < radix ? v : -1;
};
java_lang_Character.digit$char$int = java_lang_Character.digit$int$int;

// ---- strings
const $chars = s => Uint16Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)), $ofChars = a => { let s = ""; for (const c of a) s += String.fromCharCode(c); return s; };
const $range = (a, b, n) => { if (a < 0 || b > n || a > b) throw new java_lang_StringIndexOutOfBoundsException().$msg(`begin ${a}, end ${b}, length ${n}`); };
$def(java_lang_String.prototype, { $init$$c$java_lang_String() { return ""; }, $init$byte_A$c$java_lang_String(b) { return new TextDecoder().decode(b); }, $init$String$c$java_lang_String(s) { return $nn(s); }, $init$char_A$c$java_lang_String: $ofChars, $init$char_A$int$int$c$java_lang_String(a, o, n) { return $ofChars(a.subarray(o, o + n)); }, $init$StringBuilder$c$java_lang_String(b) { return b.s; } });
Object.assign(java_lang_String, { valueOf$boolean: v => "" + v, valueOf$float: $fstr, valueOf$char_A: $ofChars, copyValueOf$char_A: $ofChars, join$CharSequence$CharSequence_A: (d, a) => a.map($str).join($str(d)) });
$def(String.prototype, {
  substring$int(a) { $range(a, this.length, this.length); return this.slice(a); }, substring$int$int(a, b) { $range(a, b, this.length); return this.slice(a, b); }, subSequence$int$int(a, b) { return this.substring$int$int(a, b); },
  lastIndexOf$String(s) { return this.lastIndexOf(s); }, lastIndexOf$int$int(c, i) { return i < 0 ? -1 : this.lastIndexOf(String.fromCodePoint(c), i); }, lastIndexOf$String$int(s, i) { return i < 0 ? -1 : this.lastIndexOf(s, i); }, compareToIgnoreCase$String(o) { return $cmpS(this.toUpperCase().toLowerCase(), o.toUpperCase().toLowerCase()); }, concat$String(s) { return this + $nn(s); }, formatted$Object_A(a) { return $format("" + this, a); },
  repeat$int(n) { if (n < 0) throw new java_lang_IllegalArgumentException().$msg("count is negative: " + n); return this.repeat(n); }, toCharArray$() { return $chars(this); }, chars$() { return new java_util_stream_IntStream($chars(this)); }, stripLeading$() { return this.trimStart(); }, stripTrailing$() { return this.trimEnd(); }, replaceFirst$String$String(r, s) { return this.replace(new RegExp(r), s); }, contentEquals$CharSequence(s) { return "" + this === $str(s); }, intern$() { return "" + this; },
  split$String(r) { if (this.length === 0) return [""]; const a = this.split(new RegExp(r)); if (a.length === 1) return a; while (a.length > 0 && a.at(-1) === "") a.pop(); return a; } });
/** Digits of |x| with p places, rounded half up on the shortest decimal form, as java.util.Formatter does. */
function $fixed(x, p) {
  let [m, e] = Math.abs(x).toExponential().split("e"), d = m.replace(".", ""), k = d.length - 1 - +e; // |x| = d / 10^k
  let v = BigInt(d); if (k < p) v *= 10n ** BigInt(p - k); else if (k > p) { const q = 10n ** BigInt(k - p); v = (v + q / 2n) / q; }
  const s = v.toString().padStart(p + 1, "0"); return p ? s.slice(0, -p) + "." + s.slice(-p) : s;
}
$format = function (f, a) {
  let n = 0; return f.replace(/%(?:(\d+)\$)?([-#+ 0,(]*)(\d+)?(?:\.(\d+))?([a-zA-Z%])/g, (all, at, fl, w = 0, p, c) => {
    if (c === "%") return "%".padStart(+w); if (c === "n") return "\n"; const i = at ? at - 1 : n++; if (i >= a.length) throw new java_util_MissingFormatArgumentException().$msg("Format specifier '" + all + "'");
    const v = a[i], up = c !== c.toLowerCase(), t = c.toLowerCase(), left = fl.includes("-"), bad = () => { throw new java_util_IllegalFormatConversionException().$msg(c + " != " + $getClass(v).getName$()); }; let s, sign = "";
    const whole = typeof v === "number" || typeof v === "bigint", signed = neg => { sign = neg ? "-" : fl.includes("+") ? "+" : fl.includes(" ") ? " " : ""; };
    if (v === null || v === undefined) s = t === "b" ? "false" : "null";
    else if (t === "d") { if (!whole) bad(); signed(v < 0); s = ("" + v).replace("-", ""); if (fl.includes(",")) s = s.replace(/\B(?=(\d{3})+$)/g, ","); }
    else if (t === "f" || t === "e") { if (!(v instanceof java_lang_Double)) bad(); const x = v instanceof java_lang_Float ? Number($fstr(v.v)) : v.v; signed(x < 0 || Object.is(x, -0)); if (!Number.isFinite(x)) { if (x !== x) sign = ""; s = x !== x ? "NaN" : "Infinity"; fl = fl.replace("0", ""); } else if (t === "f") { s = $fixed(x, +(p ?? 6)); if (fl.includes(",")) s = s.replace(/^\d+/, d => d.replace(/\B(?=(\d{3})+$)/g, ",")); } else s = Math.abs(x).toExponential(+(p ?? 6)).replace(/e([+-])(\d)$/, "e$10$2"); }
    else if (t === "x" || t === "o") { if (!whole) bad(); s = (typeof v === "bigint" ? BigInt.asUintN(64, v) : v >>> 0).toString(t === "x" ? 16 : 8); }
    else if (t === "c") { if (typeof v === "number") s = String.fromCodePoint(v); else if (v instanceof java_lang_Character) s = v.toString$(); else bad(); }
    else if (t === "b") s = typeof v === "boolean" ? "" + v : "true"; else { s = $str(v); if (p !== undefined) s = s.slice(0, +p); }
    if (up) s = s.toUpperCase(); if (fl.includes("0") && !left && "dfexo".includes(t)) s = s.padStart(+w - sign.length, "0"); s = sign + s; return left ? s.padEnd(+w) : s.padStart(+w);
  });
};
const $sbix = (i, n) => { if (i < 0 || i >= n) throw new java_lang_StringIndexOutOfBoundsException().$msg(`index ${i},length ${n}`); };
$def(java_lang_StringBuilder.prototype, {
  $init$CharSequence$c$java_lang_StringBuilder(s) { this.s = $str(s); return this; }, append$float(x) { this.s += $fstr(x); return this; }, append$char_A(a) { this.s += $ofChars(a); return this; }, append$CharSequence(x) { this.s += $str(x); return this; }, charAt$int(i) { $sbix(i, this.s.length); return this.s.charCodeAt(i); }, setCharAt$int$char(i, c) { $sbix(i, this.s.length); this.s = this.s.slice(0, i) + String.fromCharCode(c) + this.s.slice(i + 1); }, deleteCharAt$int(i) { $sbix(i, this.s.length); this.s = this.s.slice(0, i) + this.s.slice(i + 1); return this; },
  delete$int$int(a, b) { b = Math.min(b, this.s.length); this.$r(a, b); this.s = this.s.slice(0, a) + this.s.slice(b); return this; }, replace$int$int$String(a, b, x) { b = Math.min(b, this.s.length); this.$r(a, b); this.s = this.s.slice(0, a) + x + this.s.slice(b); return this; }, $r(a, b) { if (a < 0 || a > b) throw new java_lang_StringIndexOutOfBoundsException().$msg(`start ${a}, end ${b}, length ${this.s.length}`); },
  reverse$() { this.s = [...this.s].reverse().join(""); return this; }, indexOf$String(s) { return this.s.indexOf(s); }, indexOf$String$int(s, i) { return this.s.indexOf(s, i); }, lastIndexOf$String(s) { return this.s.lastIndexOf(s); }, substring$int(a) { return this.s.substring$int(a); }, substring$int$int(a, b) { return this.s.substring$int$int(a, b); }, setLength$int(n) { this.s = this.s.slice(0, n).padEnd(n, "\0"); }, capacity$() { return Math.max(16, this.s.length); },
  $ins(i, x) { if (i < 0 || i > this.s.length) throw new java_lang_StringIndexOutOfBoundsException().$msg(`offset ${i}, length ${this.s.length}`); this.s = this.s.slice(0, i) + x + this.s.slice(i); return this; } });
for (const [t, f] of [["String", $str], ["Object", $str], ["int", String], ["long", String], ["boolean", String], ["double", $dstr], ["float", $fstr], ["char", c => String.fromCharCode(c)], ["char_A", $ofChars], ["CharSequence", $str]]) $def(java_lang_StringBuilder.prototype, { ["insert$int$" + t](i, x) { return this.$ins(i, f(x)); } });
class java_lang_StringBuffer extends java_lang_StringBuilder {} $iface(java_lang_StringBuffer, "java.lang.StringBuffer", []); for (const t of ["", "String", "int", "CharSequence"]) java_lang_StringBuffer.prototype["$init$" + t + "$c$java_lang_StringBuffer"] = java_lang_StringBuilder.prototype["$init$" + t + "$c$java_lang_StringBuilder"];

// ---- lists
/** Complains when the collection changed while it is being walked through. */
class $LiveIt extends java_lang_Object {
  constructor(a, size, rm) { super(); this.a = a; this.i = 0; this.size = size; this.n = size(); this.rm = rm; this.last = false; }
  hasNext$() { return this.i !== this.size(); }
  next$() { if (this.size() !== this.n) throw new java_util_ConcurrentModificationException(); if (this.i >= this.a.length) $none(); this.last = true; return this.a[this.i++]; }
  remove$() { if (!this.last) throw new java_lang_IllegalStateException(); if (this.size() !== this.n) throw new java_util_ConcurrentModificationException(); this.last = false; this.rm(this); this.n = this.size(); }
} $iface($LiveIt, "java.util.Iterator$Live", [java_util_Iterator]);
const java_util_ListIterator = $I("java.util.ListIterator", {}, [java_util_Iterator]);
class $ListIt extends $LiveIt { constructor(l, i) { super(l.a, () => l.a.length, it => { l.remove$int(it.at); it.i = it.at; }); this.l = l; this.i = i; this.at = -1; } next$() { this.at = this.i; return super.next$(); } hasPrevious$() { return this.i > 0; } previous$() { if (this.i <= 0) $none(); this.last = true; return this.a[this.at = --this.i]; } nextIndex$() { return this.i; } previousIndex$() { return this.i - 1; } set$Object(x) { this.l.set$int$Object(this.at, x); } add$Object(x) { this.l.add$int$Object(this.i++, x); this.n++; this.last = false; } } $iface($ListIt, "java.util.ArrayList$ListItr", [java_util_ListIterator]);
$def(java_util_AbstractCollection.prototype, { retainAll$Collection(c) { return this.removeIf$(x => !c.contains$Object(x)); }, contains$Object(x) { return $all(this).some(y => $eq(x, y)); }, parallelStream$() { return this.stream$(); }, add$Object() { throw new java_lang_UnsupportedOperationException(); }, removeIf$(p) { let r = false; for (const i = this.iterator$(); i.hasNext$();) if (p(i.next$())) { i.remove$(); r = true; } return r; }, clear$() { this.removeIf$(() => true); }, remove$Object(o) { for (const i = this.iterator$(); i.hasNext$();) if ($eq(o, i.next$())) { i.remove$(); return true; } return false; } });
const java_util_AbstractList = java_util_ArrayList, $P = java_util_ArrayList.prototype;
$def($P, {
  iterator$() { return new $LiveIt(this.a, () => this.a.length, it => this.a.splice(--it.i, 1)); }, listIterator$() { return new $ListIt(this, 0); }, listIterator$int(i) { return new $ListIt(this, i); }, lastIndexOf$Object(x) { for (let i = this.a.length - 1; i >= 0; i--) if ($eq(x, this.a[i])) return i; return -1; },
  $end() { if (this.a.length === 0) $none(); }, getFirst$() { this.$end(); return this.a[0]; }, getLast$() { this.$end(); return this.a.at(-1); }, removeFirst$() { this.$end(); return this.a.shift(); }, removeLast$() { this.$end(); return this.a.pop(); }, addFirst$Object(x) { this.a.unshift(x); }, addLast$Object(x) { this.a.push(x); }, addAll$int$Collection(i, c) { this.$chk(i, this.a.length + 1); const b = $all(c); this.a.splice(i, 0, ...b); return b.length > 0; }, ensureCapacity$int() {}, trimToSize$() {},
  replaceAll$UnaryOperator(f) { for (let i = 0; i < this.a.length; i++) this.a[i] = f.apply$Object(this.a[i]); }, reversed$() { return new java_util_ArrayList(this.a.toReversed()); }, clone$() { const c = new this.constructor(); c.a = this.a.slice(); return c; }, subList$int$int(a, b) { if (a < 0) throw new java_lang_IndexOutOfBoundsException().$msg("fromIndex = " + a); if (b > this.a.length) throw new java_lang_IndexOutOfBoundsException().$msg("toIndex = " + b); if (a > b) throw new java_lang_IllegalArgumentException().$msg(`fromIndex(${a}) > toIndex(${b})`); return new $SubList(this, a, b); },
  forEach$Consumer(f) { const n = this.a.length; for (let i = 0; i < n; i++) { if (this.a.length !== n) throw new java_util_ConcurrentModificationException(); f.accept$Object(this.a[i]); } if (this.a.length !== n) throw new java_util_ConcurrentModificationException(); } });
$def(java_util_concurrent_CopyOnWriteArrayList.prototype, { forEach$Consumer(f) { for (const x of this.a.slice()) f.accept$Object(x); } });
/** A part of a list. Clearing and setting reach the list itself, the rest works on a copy. */
class $SubList extends java_util_ArrayList { constructor(l, a, b) { super(l.a.slice(a, b)); this.l = l; this.o = a; } clear$() { this.l.a.splice(this.o, this.a.length); this.a.length = 0; } set$int$Object(i, x) { super.set$int$Object(i, x); return this.l.set$int$Object(this.o + i, x); } } $iface($SubList, "java.util.ArrayList$SubList", []);
for (const m of ["removeIf$", "removeFirst$", "removeLast$", "addFirst$Object", "addLast$Object", "replaceAll$UnaryOperator", "addAll$int$Collection"]) $def($ImmList.prototype, { [m]() { this.$no(); } });
/** Arrays.asList: fixed size, writes through to the array */
class $AsList extends java_util_ArrayList {} $iface($AsList, "java.util.Arrays$ArrayList", []); for (const m of ["add$Object", "add$int$Object", "remove$int", "remove$Object", "removeIf$", "clear$", "addAll$Collection", "addAll$int$Collection", "removeFirst$", "removeLast$", "addFirst$Object", "addLast$Object"]) $def($AsList.prototype, { [m]: $ImmList.prototype.$no });
java_util_Arrays.asList$Object_A = a => new $AsList(a);
const java_util_Deque = $I("java.util.Deque", {}, [java_util_Queue]);
class $Dq extends java_util_ArrayList {
  offer$Object(x) { this.a.push(x); return true; } offerLast$Object(x) { this.a.push(x); return true; } offerFirst$Object(x) { this.a.unshift(x); return true; } push$Object(x) { this.a.unshift(x); } pop$() { return this.removeFirst$(); } remove$() { return this.removeFirst$(); } element$() { return this.getFirst$(); }
  poll$() { return this.a.length ? this.a.shift() : null; } pollFirst$() { return this.poll$(); } pollLast$() { return this.a.length ? this.a.pop() : null; } peek$() { return this.a.length ? this.a[0] : null; } peekFirst$() { return this.peek$(); } peekLast$() { return this.a.length ? this.a.at(-1) : null; } descendingIterator$() { return new $ArrIt(this.a.toReversed()); }
}
const $sub = (S, n, ifs, inits = ["", "Collection"]) => { const C = class extends S {}, cn = n.replaceAll(".", "_"); $iface(C, n, ifs); for (const t of inits) C.prototype["$init$" + t + "$c$" + cn] = t === "Collection" ? function (c) { this.addAll$Collection(c); return this; } : function () { return this; }; return C; };
const java_util_LinkedList = $sub($Dq, "java.util.LinkedList", [java_util_Deque]), java_util_ArrayDeque = $sub($Dq, "java.util.ArrayDeque", [java_util_Deque], ["", "Collection", "int"]);
Object.defineProperty(java_util_ArrayDeque.prototype, "$t_java_util_List", { value: false }); $def(java_util_ArrayDeque.prototype, { equals$Object: $plain, hashCode$: java_lang_Object.prototype.hashCode$ });
for (const m of ["push$Object", "offer$Object", "offerFirst$Object", "offerLast$Object", "add$Object", "addFirst$Object", "addLast$Object"]) $def(java_util_ArrayDeque.prototype, { [m](x) { return $Dq.prototype[m].call(this, $nn(x)); } });
const java_util_concurrent_ConcurrentLinkedDeque = $sub($Dq, "java.util.concurrent.ConcurrentLinkedDeque", [java_util_Deque]);
/** The lists of java.util.concurrent may change while a program walks through them. */
for (const C of [java_util_concurrent_ConcurrentLinkedQueue, java_util_concurrent_ConcurrentLinkedDeque]) $def(C.prototype, { iterator$() { return new $ArrIt(this.a.slice(), it => { const i = this.a.indexOf(it.a[it.i - 1]); if (i >= 0) this.a.splice(i, 1); }); }, forEach$Consumer(f) { for (const x of this.a.slice()) f.accept$Object(x); } });
const java_util_Vector = $sub(java_util_ArrayList, "java.util.Vector", [], ["", "Collection", "int"]), java_util_Stack = $sub(java_util_Vector, "java.util.Stack", [], [""]);
$def(java_util_Vector.prototype, { elementAt$int(i) { return this.get$int(i); }, addElement$Object(x) { this.a.push(x); }, firstElement$() { return this.getFirst$(); }, lastElement$() { return this.getLast$(); }, removeAllElements$() { this.clear$(); } });
$def(java_util_Stack.prototype, { push$Object(x) { this.a.push(x); return x; }, pop$() { if (!this.a.length) throw new java_util_EmptyStackException(); return this.a.pop(); }, peek$() { if (!this.a.length) throw new java_util_EmptyStackException(); return this.a.at(-1); }, empty$() { return this.a.length === 0; }, search$Object(x) { const i = this.lastIndexOf$Object(x); return i < 0 ? -1 : this.a.length - i; } });
/** The same heap as Java's, so that printing it gives the same order. */
class java_util_PriorityQueue extends java_util_AbstractCollection {
  constructor() { super(); this.a = []; this.c = $natural; }
  $init$$c$java_util_PriorityQueue() { return this; } $init$int$c$java_util_PriorityQueue() { return this; } $init$Comparator$c$java_util_PriorityQueue(c) { this.c = $order(c); return this; } $init$int$Comparator$c$java_util_PriorityQueue(n, c) { this.c = $order(c); return this; } $init$Collection$c$java_util_PriorityQueue(c) { this.a = $all(c); for (let i = (this.a.length >>> 1) - 1; i >= 0; i--) this.$down(i); return this; }
  $up(k) { const a = this.a, x = a[k]; while (k > 0) { const p = k - 1 >>> 1; if (this.c(x, a[p]) >= 0) break; a[k] = a[p]; k = p; } a[k] = x; }
  $down(k) { const a = this.a, n = a.length, x = a[k]; while (k < n >>> 1) { let c = 2 * k + 1; if (c + 1 < n && this.c(a[c], a[c + 1]) > 0) c++; if (this.c(x, a[c]) <= 0) break; a[k] = a[c]; k = c; } a[k] = x; }
  $at(i) { const a = this.a, x = a.pop(); if (i < a.length) { a[i] = x; this.$down(i); if (a[i] === x) this.$up(i); } }
  size$() { return this.a.length; } add$Object(x) { $nn(x); if (!this.a.length) this.c(x, x); this.a.push(x); this.$up(this.a.length - 1); return true; } offer$Object(x) { return this.add$Object(x); } peek$() { return this.a.length ? this.a[0] : null; } element$() { return this.a.length ? this.a[0] : $none(); }
  poll$() { if (!this.a.length) return null; const r = this.a[0], x = this.a.pop(); if (this.a.length) { this.a[0] = x; this.$down(0); } return r; } remove$() { return this.a.length ? this.poll$() : $none(); } remove$Object(x) { const i = this.a.findIndex(y => $eq(x, y)); if (i >= 0) this.$at(i); return i >= 0; } clear$() { this.a.length = 0; }
  iterator$() { return new $LiveIt(this.a, () => this.a.length, it => this.$at(--it.i)); }
} $iface(java_util_PriorityQueue, "java.util.PriorityQueue", [java_util_Queue]);

// ---- maps and sets
const $table = n => { let c = 1; while (c < n) c *= 2; return c; }, $spread = h => h ^ h >>> 16;
$def(java_util_HashMap.prototype, {
  /** The order in which Java walks through its table; for keys without a hashCode of their own, and in linked maps, the order of insertion. */
  $es() {
    if (this.$linked) return [...this.m.values()]; if (this.o) return this.o.slice(); const es = [...this.m.values()]; let c = this.cap ?? 16; const n = Math.max(es.length, this.max ?? 0); while (n > c * 0.75) c *= 2; const at = [];
    for (const [i, e] of es.entries()) { const k = e.k; if (k !== null && typeof k === "object" && k.hashCode$ === java_lang_Object.prototype.hashCode$) { this.o = es; return es.slice(); } at.push([k === null ? 0 : $spread(k.hashCode$()) & c - 1, i, e]); }
    this.o = at.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]); return this.o.slice();
  },
  forEach$BiConsumer(f) { const n = this.m.size; for (const e of this.$es()) { f.accept$Object$Object(e.k, e.v); if (this.m.size !== n && !this.$calm) throw new java_util_ConcurrentModificationException(); } }, putAll$Map(o) { for (const i = o.entrySet$().iterator$(); i.hasNext$();) { const e = i.next$(); this.put$Object$Object(e.getKey$(), e.getValue$()); } },
  containsValue$Object(v) { return [...this.m.values()].some(e => $eq(v, e.v)); }, $setOr(k, v) { if (v === null) this.remove$Object(k); else this.put$Object$Object(k, v); return v; }, merge$Object$Object$BiFunction(k, v, f) { const o = this.get$Object(k); return this.$setOr(k, o === null ? v : f.apply$Object$Object(o, v)); }, compute$Object$BiFunction(k, f) { return this.$setOr(k, f.apply$Object$Object(k, this.get$Object(k))); }, computeIfPresent$Object$BiFunction(k, f) { const o = this.get$Object(k); return o === null ? null : this.$setOr(k, f.apply$Object$Object(k, o)); },
  replaceAll$BiFunction(f) { for (const e of this.$es()) e.v = f.apply$Object$Object(e.k, e.v); }, replace$Object$Object(k, v) { return this.containsKey$Object(k) ? this.put$Object$Object(k, v) : null; }, remove$Object$Object(k, v) { if (!this.containsKey$Object(k) || !$eq(this.get$Object(k), v)) return false; this.remove$Object(k); return true; },
  equals$Object(o) { return o === this || $is(o, java_util_Map) && o.size$() === this.size$() && this.$es().every(e => o.containsKey$Object(e.k) && $eq(e.v, o.get$Object(e.k))); }, hashCode$() { let h = 0; for (const e of this.$es()) h = h + e.hashCode$() | 0; return h; }, $init$int$c$java_util_HashMap(n) { this.cap = $table(n); return this; }, $init$Map$c$java_util_HashMap(m) { this.cap = $table(Math.floor(m.size$() / 0.75 + 1)); this.putAll$Map(m); return this; } });
for (const C of [java_util_LinkedHashMap, java_util_WeakHashMap, java_util_IdentityHashMap]) $def(C.prototype, { $linked: true }); $def(java_util_LinkedHashMap.prototype, { $init$int$c$java_util_LinkedHashMap() { return this; } });
$def(java_util_concurrent_ConcurrentHashMap.prototype, { $calm: true }); // it may change while a program walks through it
for (const C of [java_util_WeakHashMap, java_util_IdentityHashMap, java_util_concurrent_ConcurrentHashMap]) for (const p of ["int", "Map"]) $def(C.prototype, { ["$init$" + p + "$c$" + C.$name.replaceAll(".", "_")]: java_util_HashMap.prototype[`$init$${p}$c$java_util_HashMap`] });
/** What Map.of and Set.of give: no changes allowed. Java's order is random there, here it is the given one. */
class $ImmMap extends java_util_LinkedHashMap { put$Object$Object(k, v) { if (this.done) throw new java_lang_UnsupportedOperationException(); if (this.containsKey$Object(k)) throw new java_lang_IllegalArgumentException().$msg("duplicate key: " + $str(k)); return super.put$Object$Object($nn(k), $nn(v)); } remove$Object() { throw new java_lang_UnsupportedOperationException(); } clear$() { this.remove$Object(); } $end() { this.done = true; return this; } } $iface($ImmMap, "java.util.ImmutableCollections$MapN", []);
for (let i = 0; i <= 10; i++) java_util_Map["of$" + Array(2 * i).fill("Object").join("$")] = (...a) => { const m = new $ImmMap(); for (let j = 0; j < a.length; j += 2) m.put$Object$Object(a[j], a[j + 1]); return m.$end(); };
java_util_Map.copyOf$Map = o => { const m = new $ImmMap(); m.putAll$Map(o); return m.$end(); }; java_util_Map.ofEntries$Entry_A = a => { const m = new $ImmMap(); for (const e of a) m.put$Object$Object(e.k, e.v); return m.$end(); };
/** The entries of a TreeMap: sorted, found by binary search; the interface of the Map in HashMap */
class $Sorted { constructor(c) { this.c = c; this.e = []; } $i(k) { let a = 0, b = this.e.length - 1; while (a <= b) { const m = a + b >> 1, d = this.c(this.e[m].k, k); if (d < 0) a = m + 1; else if (d > 0) b = m - 1; else return m; } return ~a; } get size() { return this.e.length; } get(k) { return this.e[this.$i(k)]; } has(k) { return this.$i(k) >= 0; } set(k, e) { if (!this.e.length) this.c(k, k); const i = this.$i(k); if (i >= 0) this.e[i] = e; else this.e.splice(~i, 0, e); } delete(k) { const i = this.$i(k); if (i >= 0) this.e.splice(i, 1); } clear() { this.e = []; } values() { return this.e; } }
const java_util_SortedMap = $I("java.util.SortedMap", {}, [java_util_Map]), java_util_NavigableMap = $I("java.util.NavigableMap", {}, [java_util_SortedMap]), java_util_SortedSet = $I("java.util.SortedSet", {}, [java_util_Set]), java_util_NavigableSet = $I("java.util.NavigableSet", {}, [java_util_SortedSet]);
class java_util_TreeMap extends java_util_HashMap {
  constructor(c = $natural) { super(); this.m = new $Sorted(c); } $key(k) { return k; } $init$$c$java_util_TreeMap() { return this; } $init$Comparator$c$java_util_TreeMap(c) { this.m.c = $order(c); return this; } $init$Map$c$java_util_TreeMap(m) { this.putAll$Map(m); return this; }
  /** index of the entry: low = greatest below, high = smallest above; eq: the key itself counts too */
  $low(k, eq) { const i = this.m.$i(k); return i >= 0 ? eq ? i : i - 1 : ~i - 1; } $high(k, eq) { const i = this.m.$i(k); return i >= 0 ? eq ? i : i + 1 : ~i; } $k(i) { return this.m.e[i]?.k ?? null; } $n(i) { return this.m.e[i] ?? null; }
  firstKey$() { return this.m.size ? this.$k(0) : $none(); } lastKey$() { return this.m.size ? this.m.e.at(-1).k : $none(); } firstEntry$() { return this.$n(0); } lastEntry$() { return this.$n(this.m.size - 1); } $poll(i) { const e = this.$n(i); if (e) this.m.e.splice(i, 1); return e; } pollFirstEntry$() { return this.$poll(0); } pollLastEntry$() { return this.$poll(this.m.size - 1); }
  $part(a, b) { const t = new java_util_TreeMap(this.m.c); t.m.e = this.m.e.slice(Math.max(a, 0), Math.max(b, 0)); return t; } headMap$Object(k) { return this.$part(0, this.$high(k, true)); } headMap$Object$boolean(k, q) { return this.$part(0, this.$low(k, q) + 1); } tailMap$Object(k) { return this.$part(this.$high(k, true), Infinity); } tailMap$Object$boolean(k, q) { return this.$part(this.$high(k, q), Infinity); } subMap$Object$Object(a, b) { return this.$part(this.$high(a, true), this.$high(b, true)); } descendingMap$() { const c = this.m.c, t = new java_util_TreeMap((a, b) => c(b, a)); t.m.e = this.m.e.toReversed(); return t; } descendingKeySet$() { return this.descendingMap$().keySet$(); } navigableKeySet$() { return this.keySet$(); }
} $iface(java_util_TreeMap, "java.util.TreeMap", [java_util_NavigableMap]); $def(java_util_TreeMap.prototype, { $linked: true });
for (const [n, f, eq] of [["floor", "$low", true], ["lower", "$low", false], ["ceiling", "$high", true], ["higher", "$high", false]]) $def(java_util_TreeMap.prototype, { [n + "Key$Object"](k) { return this.$k(this[f](k, eq)); }, [n + "Entry$Object"](k) { return this.$n(this[f](k, eq)); } });
const $setEq = { equals$Object(o) { return o === this || $is(o, java_util_Set) && o.size$() === this.size$() && $all(o).every(x => this.contains$Object(x)); }, hashCode$() { let h = 0; for (const x of $all(this)) h = h + $hash(x) | 0; return h; } };
$def(java_util_HashSet.prototype, { ...$setEq, $init$int$c$java_util_HashSet(n) { this.m.cap = $table(n); return this; }, $init$Collection$c$java_util_HashSet(c) { this.m.cap = $table(Math.max(Math.floor(c.size$() / 0.75) + 1, 16)); this.addAll$Collection(c); return this; }, iterator$() { const a = this.$list(); return new $LiveIt(a, () => this.m.m.size, it => this.m.remove$Object(a[it.i - 1])); } });
$def($View.prototype, { ...$setEq, iterator$() { const es = this.m.$es(); return new $LiveIt(es.map(this.f), this.m.$calm ? () => es.length : () => this.m.m.size, it => this.m.remove$Object(es[it.i - 1].k)); } });
java_util_LinkedHashSet.prototype.$init$$c$java_util_LinkedHashSet = function () { this.m = new java_util_LinkedHashMap(); return this; }; java_util_LinkedHashSet.prototype.$init$Collection$c$java_util_LinkedHashSet = function (c) { this.m = new java_util_LinkedHashMap(); this.addAll$Collection(c); return this; };
class $ImmSet extends java_util_HashSet { constructor(a) { super(); this.m = new $ImmMap(); for (const x of a) this.m.put$Object$Object(x, true); this.m.$end(); } add$Object() { throw new java_lang_UnsupportedOperationException(); } remove$Object() { this.add$Object(); } clear$() { this.add$Object(); } } $iface($ImmSet, "java.util.ImmutableCollections$SetN", []);
java_util_Set.of$Object_A = a => new $ImmSet(a); java_util_Set.copyOf$Collection = c => new $ImmSet($all($fill(new java_util_LinkedHashSet().$init$$c$java_util_LinkedHashSet(), $all(c)))); for (let i = 0; i <= 10; i++) java_util_Set["of$" + Array(i).fill("Object").join("$")] = (...a) => new $ImmSet(a);
class java_util_TreeSet extends java_util_HashSet {
  constructor(m) { super(); this.m = m ?? new java_util_TreeMap(); } $init$$c$java_util_TreeSet() { return this; } $init$Comparator$c$java_util_TreeSet(c) { this.m.m.c = $order(c); return this; } $init$Collection$c$java_util_TreeSet(c) { this.addAll$Collection(c); return this; }
  first$() { return this.m.firstKey$(); } last$() { return this.m.lastKey$(); } getFirst$() { return this.first$(); } getLast$() { return this.last$(); } pollFirst$() { return this.m.pollFirstEntry$()?.k ?? null; } pollLast$() { return this.m.pollLastEntry$()?.k ?? null; } descendingSet$() { return new java_util_TreeSet(this.m.descendingMap$()); } descendingIterator$() { return this.descendingSet$().iterator$(); }
} $iface(java_util_TreeSet, "java.util.TreeSet", [java_util_NavigableSet]);
for (const n of ["floor", "lower", "ceiling", "higher"]) $def(java_util_TreeSet.prototype, { [n + "$Object"](k) { return this.m[n + "Key$Object"](k); } }); for (const [n, a] of [["head", "Object"], ["head", "Object$boolean"], ["tail", "Object"], ["tail", "Object$boolean"], ["sub", "Object$Object"]]) $def(java_util_TreeSet.prototype, { [n + "Set$" + a](...x) { return new java_util_TreeSet(this.m[n + "Map$" + a](...x)); } });

// ---- Arrays, Collections, Objects
const $showArr = a => a === null ? "null" : "[" + Array.from(a, a instanceof Float64Array ? $dstr : a instanceof Float32Array ? $fstr : a instanceof Uint16Array ? c => String.fromCharCode(c) : $str).join(", ") + "]", $isA = a => Array.isArray(a) || ArrayBuffer.isView(a);
const $deep = a => a === null ? "null" : Array.isArray(a) ? "[" + a.map(x => $isA(x) ? $deep(x) : $str(x)).join(", ") + "]" : $showArr(a), $deepEq = (a, b) => a === b || ($isA(a) && $isA(b) ? a.length === b.length && Array.prototype.every.call(a, (x, i) => $deepEq(x, b[i])) : $isA(a) || $isA(b) ? false : typeof a === "number" ? Object.is(a, b) : $eq(a, b));
const $bs = (a, x, c) => { let l = 0, h = a.length - 1; while (l <= h) { const m = l + h >>> 1, d = c(a[m], x); if (d < 0) l = m + 1; else if (d > 0) h = m - 1; else return m; } return -(l + 1); };
const $arRange = (a, x, y) => { if (x > y) throw new java_lang_IllegalArgumentException().$msg(`fromIndex(${x}) > toIndex(${y})`); if (x < 0 || y > a.length) throw new java_lang_ArrayIndexOutOfBoundsException().$msg("Array index out of range: " + (x < 0 ? x : y)); };
for (const t of ["int", "double", "float", "long", "char", "short", "byte", "boolean", "Object"]) {
  const A = java_util_Arrays, zero = t === "boolean" ? false : null, js = t === "boolean" || t === "Object";
  A[`toString$${t}_A`] = $showArr; A[`copyOf$${t}_A$int`] = (a, n) => { $len(n); if (js) return Array.from({ length: n }, (_, i) => i < a.length ? a[i] : zero); const r = new a.constructor(n); r.set(a.subarray(0, n)); return r; };
  A[`copyOfRange$${t}_A$int$int`] = (a, x, y) => { if (x > y) throw new java_lang_IllegalArgumentException().$msg(x + " > " + y); if (x < 0 || x > a.length) $oob(x, a.length); if (js) return Array.from({ length: y - x }, (_, i) => x + i < a.length ? a[x + i] : zero); const r = new a.constructor(y - x); r.set(a.subarray(x, Math.min(y, a.length))); return r; };
  A[`fill$${t}_A$${t}`] = (a, v) => { a.fill(v); }; A[`fill$${t}_A$int$int$${t}`] = (a, x, y, v) => { $arRange(a, x, y); a.fill(v, x, y); }; A[`equals$${t}_A$${t}_A`] = (a, b) => a === b || a !== null && b !== null && a.length === b.length && Array.prototype.every.call(a, (x, i) => t === "Object" ? $eq(x, b[i]) : Object.is(x, b[i])); A[`hashCode$${t}_A`] = a => { if (a === null) return 0; let h = 1; for (const x of a) h = Math.imul(h, 31) + (x === null ? 0 : $hash(x, t)) | 0; return h; };
  if (!js) { A[`sort$${t}_A`] = a => { a.sort(); }; A[`sort$${t}_A$int$int`] = (a, x, y) => { $arRange(a, x, y); a.subarray(x, y).sort(); }; A[`binarySearch$${t}_A$${t}`] = (a, x) => $bs(a, x, $sgn); }
}
Object.assign(java_util_Arrays, { sort$Object_A: a => { a.sort($natural); }, sort$Object_A$Comparator: (a, c) => { a.sort($order(c)); }, binarySearch$Object_A$Object: (a, x) => $bs(a, x, $natural), deepToString$Object_A: $deep, deepEquals$Object_A$Object_A: $deepEq, stream$int_A: a => new java_util_stream_IntStream(a), stream$double_A: a => new java_util_stream_DoubleStream(a), stream$long_A: a => new java_util_stream_LongStream(a), stream$Object_A: a => new java_util_stream_Stream(a),
  setAll$int_A$IntUnaryOperator: (a, f) => { for (let i = 0; i < a.length; i++) a[i] = f.applyAsInt$int(i); }, setAll$double_A$IntToDoubleFunction: (a, f) => { for (let i = 0; i < a.length; i++) a[i] = f.applyAsDouble$int(i); }, setAll$Object_A$IntFunction: (a, f) => { for (let i = 0; i < a.length; i++) a[i] = f.apply$int(i); } });
$def(Array.prototype, { clone$() { return this.slice(); } }); $def(Object.getPrototypeOf(Int8Array.prototype), { clone$() { return this.slice(); } });
const $best = (c, f) => { const a = $all(c); if (!a.length) $none(); return a.reduce((x, y) => f(y, x) ? y : x); }, $setAll = (l, a) => { for (let i = 0; i < a.length; i++) l.set$int$Object(i, a[i]); };
/** A read-only look at the list: it shows later changes of the original. */
const $ro = l => { if (!l.a) return new $ImmList($all(l)); const r = new $ImmList(); Object.defineProperty(r, "a", { get: () => l.a }); return r; };
Object.assign(java_util_Collections, { sort$List: l => l.sort$Comparator(null), sort$List$Comparator: (l, c) => l.sort$Comparator(c), reverse$List: l => $setAll(l, $all(l).reverse()), shuffle$List: l => java_util_Collections.shuffle$List$Random(l, new java_util_Random().$init$$c$java_util_Random()), shuffle$List$Random: (l, r) => { const a = $all(l); for (let i = a.length; i > 1; i--) { const j = r.nextInt$int(i), t = a[i - 1]; a[i - 1] = a[j]; a[j] = t; } $setAll(l, a); },
  max$Collection: c => $best(c, (y, x) => $natural(y, x) > 0), min$Collection: c => $best(c, (y, x) => $natural(y, x) < 0), max$Collection$Comparator: (c, o) => $best(c, (y, x) => $order(o)(y, x) > 0), min$Collection$Comparator: (c, o) => $best(c, (y, x) => $order(o)(y, x) < 0), frequency$Collection$Object: (c, x) => $all(c).filter(y => $eq(x, y)).length, swap$List$int$int: (l, i, j) => { l.set$int$Object(i, l.set$int$Object(j, l.get$int(i))); }, reverseOrder$: () => java_util_Comparator.reverseOrder$(), reverseOrder$Comparator: c => c.reversed$(),
  unmodifiableList$List: $ro, unmodifiableCollection$Collection: $ro, emptyList$: () => new $ImmList(), emptyMap$: () => new $ImmMap().$end(), emptySet$: () => new $ImmSet([]), singletonList$Object: x => new $ImmList([x]), singleton$Object: x => new $ImmSet([x]), nCopies$int$Object: (n, x) => new $ImmList(Array(n).fill(x)), addAll$Collection$Object_A: (c, a) => { let r = false; for (const x of a) r = c.add$Object(x) || r; return r; }, binarySearch$List$Object: (l, x) => $bs($all(l), x, $natural) });
Object.assign(java_util_Objects, { isNull$Object: o => o === null, nonNull$Object: o => o !== null, requireNonNullElse$Object$Object: (a, b) => a ?? $nn(b), toString$Object: $str, toString$Object$String: (o, d) => o === null ? d : $str(o), hashCode$Object: o => $hash(o) });

// ---- Optional and streams: streams are iterables, so nothing is computed before it is needed
class java_util_Optional extends java_lang_Object {
  constructor(v) { super(); this.v = v ?? null; } isPresent$() { return this.v !== null; } isEmpty$() { return this.v === null; } $got() { return this.v === null ? $none("No value present") : this.v; } get$() { return this.$got(); } orElseThrow$() { return this.$got(); } orElse$Object(o) { return this.v ?? o; } orElseGet$Supplier(s) { return this.v ?? s.get$(); } orElseThrow$Supplier(s) { if (this.v === null) throw s.get$(); return this.v; }
  ifPresent$Consumer(f) { if (this.v !== null) f.accept$Object(this.v); } ifPresentOrElse$Consumer$Runnable(f, r) { if (this.v !== null) f.accept$Object(this.v); else r.run$(); } map$Function(f) { return new java_util_Optional(this.v === null ? null : f.apply$Object(this.v)); } flatMap$Function(f) { return this.v === null ? this : f.apply$Object(this.v); } filter$Predicate(p) { return this.v === null || p.test$Object(this.v) ? this : new java_util_Optional(null); }
  toString$() { return this.v === null ? "Optional.empty" : "Optional[" + $str(this.v) + "]"; } equals$Object(o) { return o instanceof java_util_Optional && $eq(this.v, o.v); } hashCode$() { return $hash(this.v); } static of$Object(v) { return new java_util_Optional($nn(v)); } static ofNullable$Object(v) { return new java_util_Optional(v); } static empty$() { return new java_util_Optional(null); }
} $iface(java_util_Optional, "java.util.Optional", []);
const $take = function* (a, n) { if (n > 0) for (const x of a) { yield x; if (--n <= 0) return; } }, $drop = function* (a, n) { for (const x of a) if (n > 0) n--; else yield x; }, $mapped = function* (a, f) { for (const x of a) yield f(x); }, $kept = function* (a, p) { for (const x of a) if (p(x)) yield x; }, $times = function* (f) { for (;;) yield f(); }, $steps = function* (x, f, p) { for (; !p || p(x); x = f(x)) yield x; }, $later = function* (f) { yield* f(); }, $while = function* (a, p) { for (const x of a) { if (!p(x)) return; yield x; } }, $any = (a, p) => { for (const x of a) if (p(x)) return true; return false; }, $first = a => { for (const x of a) return x; return null; };
class java_util_stream_Stream extends java_lang_Object {
  constructor(a) { super(); this.a = a; } $s(a) { return new java_util_stream_Stream(a); } filter$Predicate(p) { return this.$s($kept(this.a, x => p.test$Object(x))); } map$Function(f) { return this.$s($mapped(this.a, x => f.apply$Object(x))); } flatMap$Function(f) { const a = this.a; return this.$s($later(function* () { for (const x of a) yield* f.apply$Object(x).a; })); } peek$Consumer(f) { return this.$s($mapped(this.a, x => (f.accept$Object(x), x))); } takeWhile$Predicate(p) { return this.$s($while(this.a, x => p.test$Object(x))); }
  sorted$() { return this.$s($later(() => [...this.a].sort($natural))); } sorted$Comparator(c) { return this.$s($later(() => [...this.a].sort($order(c)))); } distinct$() { return this.$s($later(() => $fill(new java_util_LinkedHashSet().$init$$c$java_util_LinkedHashSet(), this.a).$list())); } limit$long(n) { return this.$s($take(this.a, Number(n))); } skip$long(n) { return this.$s($drop(this.a, Number(n))); }
  mapToInt$ToIntFunction(f) { return new java_util_stream_IntStream($mapped(this.a, x => f.applyAsInt$Object(x))); } mapToDouble$ToDoubleFunction(f) { return new java_util_stream_DoubleStream($mapped(this.a, x => f.applyAsDouble$Object(x))); } mapToLong$ToLongFunction(f) { return new java_util_stream_LongStream($mapped(this.a, x => f.applyAsLong$Object(x))); }
  forEach$Consumer(f) { for (const x of this.a) f.accept$Object(x); } forEachOrdered$Consumer(f) { this.forEach$Consumer(f); } toList$() { return new $ImmList([...this.a]); } toArray$() { return [...this.a]; } toArray$IntFunction() { return [...this.a]; } collect$Collector(c) { return c([...this.a]); } count$() { return BigInt([...this.a].length); } iterator$() { return new $ArrIt([...this.a]); }
  anyMatch$Predicate(p) { return $any(this.a, x => p.test$Object(x)); } allMatch$Predicate(p) { return !$any(this.a, x => !p.test$Object(x)); } noneMatch$Predicate(p) { return !this.anyMatch$Predicate(p); } findFirst$() { return new java_util_Optional($first(this.a)); } findAny$() { return this.findFirst$(); } $b(f) { const a = [...this.a]; return new java_util_Optional(a.length ? a.reduce((x, y) => f(y, x) ? y : x) : null); } max$Comparator(c) { const o = $order(c); return this.$b((y, x) => o(y, x) >= 0); } min$Comparator(c) { const o = $order(c); return this.$b((y, x) => o(y, x) < 0); }
  reduce$Object$BinaryOperator(v, f) { for (const x of this.a) v = f.apply$Object$Object(v, x); return v; } reduce$BinaryOperator(f) { const a = [...this.a]; return new java_util_Optional(a.length ? a.reduce((x, y) => f.apply$Object$Object(x, y)) : null); }
  static of$Object_A(a) { return new java_util_stream_Stream(a); } static of$Object(a) { return new java_util_stream_Stream([a]); } static empty$() { return new java_util_stream_Stream([]); } static iterate$Object$UnaryOperator(x, f) { return new java_util_stream_Stream($steps(x, y => f.apply$Object(y))); } static iterate$Object$Predicate$UnaryOperator(x, p, f) { return new java_util_stream_Stream($steps(x, y => f.apply$Object(y), y => p.test$Object(y))); } static generate$Supplier(s) { return new java_util_stream_Stream($times(() => s.get$())); } static concat$Stream$Stream(a, b) { return new java_util_stream_Stream($later(function* () { yield* a.a; yield* b.a; })); }
} $iface(java_util_stream_Stream, "java.util.stream.Stream", []);
function $numbers(T, t, Arr, box, show, zero, plus) { // IntStream, LongStream, DoubleStream and their Optional
  const O = class extends java_lang_Object { constructor(v) { super(); this.v = v ?? null; } isPresent$() { return this.v !== null; } isEmpty$() { return this.v === null; } $got() { return this.v === null ? $none("No value present") : this.v; } orElseThrow$() { return this.$got(); } toString$() { return `Optional${T}` + (this.v === null ? ".empty" : `[${show(this.v)}]`); } }; $iface(O, "java.util.Optional" + T, []);
  $def(O.prototype, { [`getAs${T}$`]() { return this.$got(); }, [`orElse$${t}`](o) { return this.v ?? o; }, [`ifPresent$${T}Consumer`](f) { if (this.v !== null) f[`accept$${t}`](this.v); } });
  const S = class extends java_lang_Object {
    constructor(a) { super(); this.a = a; } $s(a) { return new S(a); } sum$() { let s = zero; for (const x of this.a) s = plus(s, x); return s; } $b(f) { const a = [...this.a]; return new O(a.length ? a.reduce((x, y) => f(y, x) ? y : x) : null); } max$() { return this.$b((y, x) => y > x); } min$() { return this.$b((y, x) => y < x); } count$() { return BigInt([...this.a].length); }
    average$() { let n = 0, s = 0; for (const x of this.a) { n++; s += Number(x); } return new java_util_OptionalDouble(n ? s / n : null); } toArray$() { return Arr.from([...this.a]); } boxed$() { return new java_util_stream_Stream($mapped(this.a, box)); } sorted$() { return this.$s($later(() => Arr.from([...this.a]).sort())); } distinct$() { return this.$s($later(() => new Set(this.a))); } limit$long(n) { return this.$s($take(this.a, Number(n))); } skip$long(n) { return this.$s($drop(this.a, Number(n))); } findFirst$() { return new O($first(this.a)); } asDoubleStream$() { return new java_util_stream_DoubleStream($mapped(this.a, Number)); } asLongStream$() { return new java_util_stream_LongStream($mapped(this.a, BigInt)); }
  }; $iface(S, `java.util.stream.${T}Stream`, []); const ap = `applyAs${T}$${t}`, bin = `applyAs${T}$${t}$${t}`, acc = `accept$${t}`, test = `test$${t}`, app = `apply$${t}`;
  $def(S.prototype, { [`map$${T}UnaryOperator`](f) { return this.$s($mapped(this.a, x => f[ap](x))); }, [`filter$${T}Predicate`](p) { return this.$s($kept(this.a, x => p[test](x))); }, [`mapToObj$${T}Function`](f) { return new java_util_stream_Stream($mapped(this.a, x => f[app](x))); }, [`forEach$${T}Consumer`](f) { for (const x of this.a) f[acc](x); }, [`anyMatch$${T}Predicate`](p) { return $any(this.a, x => p[test](x)); }, [`allMatch$${T}Predicate`](p) { return !$any(this.a, x => !p[test](x)); }, [`noneMatch$${T}Predicate`](p) { return !$any(this.a, x => p[test](x)); },
    [`reduce$${t}$${T}BinaryOperator`](v, f) { for (const x of this.a) v = f[bin](v, x); return v; }, [`reduce$${T}BinaryOperator`](f) { const a = [...this.a]; return new O(a.length ? a.reduce((x, y) => f[bin](x, y)) : null); }, [`peek$${T}Consumer`](f) { return this.$s($mapped(this.a, x => (f[acc](x), x))); }, [`mapToInt$${T}ToIntFunction`](f) { return new java_util_stream_IntStream($mapped(this.a, x => f[`applyAsInt$${t}`](x))); }, [`mapToDouble$${T}ToDoubleFunction`](f) { return new java_util_stream_DoubleStream($mapped(this.a, x => f[`applyAsDouble$${t}`](x))); }, [`mapToLong$${T}ToLongFunction`](f) { return new java_util_stream_LongStream($mapped(this.a, x => f[`applyAsLong$${t}`](x))); } });
  Object.assign(S, { [`of$${t}_A`]: a => new S(a), [`of$${t}`]: x => new S([x]), empty$: () => new S([]), [`iterate$${t}$${T}UnaryOperator`]: (x, f) => new S($steps(x, y => f[ap](y))), [`iterate$${t}$${T}Predicate$${T}UnaryOperator`]: (x, p, f) => new S($steps(x, y => f[ap](y), y => p[test](y))), [`generate$${T}Supplier`]: s => new S($times(() => s[`getAs${T}$`]())) });
  if (T !== "Double") { const one = T === "Int" ? 1 : 1n; S[`range$${t}$${t}`] = (a, b) => new S($steps(a, x => x + one, x => x < b)); S[`rangeClosed$${t}$${t}`] = (a, b) => new S($steps(a, x => x + one, x => x <= b)); } return [S, O];
}
const $nI = $numbers("Int", "int", Int32Array, x => x, String, 0, (a, b) => a + b | 0), $nL = $numbers("Long", "long", BigInt64Array, x => x, String, 0n, (a, b) => BigInt.asIntN(64, a + b)), $nD = $numbers("Double", "double", Float64Array, $boxD, $dstr, 0, (a, b) => a + b);
const java_util_stream_IntStream = $nI[0], java_util_OptionalInt = $nI[1], java_util_stream_LongStream = $nL[0], java_util_OptionalLong = $nL[1], java_util_stream_DoubleStream = $nD[0], java_util_OptionalDouble = $nD[1];
const $newList = a => new java_util_ArrayList(a.slice()), $group = (a, f, m, down) => { for (const x of a) { const k = f(x); let l = m.get$Object(k); if (l === null) m.put$Object$Object(k, l = []); l.push(x); } for (const e of m.m.values()) e.v = down(e.v); return m; }, $toMap = (a, k, v, f) => { const m = new java_util_HashMap(); for (const x of a) { const key = k.apply$Object(x), n = $nn(v.apply$Object(x)), o = m.get$Object(key); if (o !== null && !f) throw new java_lang_IllegalStateException().$msg(`Duplicate key ${$str(key)} (attempted merging values ${$str(o)} and ${$str(n)})`); m.put$Object$Object(key, o === null ? n : f.apply$Object$Object(o, n)); } return m; };
class java_util_stream_Collectors {
  static joining$() { return a => a.map($str).join(""); } static joining$CharSequence(d) { return a => a.map($str).join($str(d)); } static joining$CharSequence$CharSequence$CharSequence(d, p, s) { return a => $str(p) + a.map($str).join($str(d)) + $str(s); } static toList$() { return $newList; } static toUnmodifiableList$() { return a => new $ImmList(a); } static toSet$() { return a => $fill(new java_util_HashSet(), a); } static toCollection$Supplier(s) { return a => $fill(s.get$(), a); } static counting$() { return a => BigInt(a.length); }
  static toMap$Function$Function(k, v) { return a => $toMap(a, k, v); } static toMap$Function$Function$BinaryOperator(k, v, f) { return a => $toMap(a, k, v, f); } static groupingBy$Function(f) { return a => $group(a, x => f.apply$Object(x), new java_util_HashMap(), $newList); } static groupingBy$Function$Collector(f, c) { return a => $group(a, x => f.apply$Object(x), new java_util_HashMap(), c); } static groupingBy$Function$Supplier$Collector(f, s, c) { return a => $group(a, x => f.apply$Object(x), s.get$(), c); }
  static partitioningBy$Predicate(p) { return java_util_stream_Collectors.partitioningBy$Predicate$Collector(p, $newList); } static partitioningBy$Predicate$Collector(p, c) { return a => { const m = new java_util_LinkedHashMap(); for (const b of [false, true]) m.put$Object$Object(b, c(a.filter(x => p.test$Object(x) === b))); return m; }; } static mapping$Function$Collector(f, c) { return a => c(a.map(x => f.apply$Object(x))); } static filtering$Predicate$Collector(p, c) { return a => c(a.filter(x => p.test$Object(x))); }
  static summingInt$ToIntFunction(f) { return a => a.reduce((s, x) => s + f.applyAsInt$Object(x) | 0, 0); } static summingDouble$ToDoubleFunction(f) { return a => $boxD(a.reduce((s, x) => s + f.applyAsDouble$Object(x), 0)); } static averagingInt$ToIntFunction(f) { return a => $boxD(a.length ? a.reduce((s, x) => s + f.applyAsInt$Object(x), 0) / a.length : 0); } static averagingDouble$ToDoubleFunction(f) { return a => $boxD(a.length ? a.reduce((s, x) => s + f.applyAsDouble$Object(x), 0) / a.length : 0); }
}

// ---- other
$def(java_util_Random.prototype, { nextInt$int$int(a, b) { if (a >= b) throw new java_lang_IllegalArgumentException().$msg("bound must be greater than origin"); const n = b - a | 0, m = n - 1 | 0; let r = this.$next(32); if ((n & m) === 0) return (r & m) + a | 0; if (n > 0) { for (let u = r >>> 1; u + m - (r = u % n) > 2147483647; u = this.$next(32) >>> 1); return r + a; } while (r < a || r >= b) r = this.$next(32); return r; }, nextDouble$double(b) { return this.nextDouble$() * b; }, nextDouble$double$double(a, b) { return this.nextDouble$() * (b - a) + a; } });
class java_util_concurrent_ThreadLocalRandom extends java_util_Random { static current$() { return $tlr ??= new java_util_concurrent_ThreadLocalRandom().$init$$c$java_util_Random(); } } let $tlr = null; $iface(java_util_concurrent_ThreadLocalRandom, "java.util.concurrent.ThreadLocalRandom", []);
$def(java_util_concurrent_atomic_AtomicInteger.prototype, { set$int(v) { this.v = v; }, addAndGet$int(d) { return this.v = this.v + d | 0; }, getAndAdd$int(d) { const o = this.v; this.v = o + d | 0; return o; }, decrementAndGet$() { return this.v = this.v - 1 | 0; }, getAndDecrement$() { const o = this.v; this.v = o - 1 | 0; return o; }, intValue$() { return this.v; }, toString$() { return "" + this.v; } });
Object.assign(java_lang_System, { lineSeparator$: () => "\n", exit$int() { throw new $Stop("exit"); }, getenv$String: () => null });
const $initialProperties = { "java.version": "25", "os.name": "Browser", "user.home": "/home/user", "user.dir": "/", "user.name": "user", "line.separator": "\n", "file.separator": "/", ...$N.properties };
java_lang_Long.parseLong$String$int = (s, r) => { const neg = s.startsWith("-"), t = s.replace(/^[+-]/, "").toLowerCase(); if (!t) $nfe(s); let v = 0n; for (const c of t) { const d = parseInt(c, 36); if (!(d < r)) $nfe(s); v = v * BigInt(r) + BigInt(d); } return neg ? -v : v; };
const $enumOf = (n, names, extra = {}) => { const C = class extends java_lang_Enum { getValue$() { return this.$o + 1; } }; $iface(C, n, []); C._$VALUES = names.map((x, i) => C["_" + x] = new C().$init$String$int$c$java_lang_Enum(x, i)); C.values$ = () => C._$VALUES.slice(); C.valueOf$String = s => java_lang_Enum.valueOf$Class$String($classOf(C), s); return C; };
const java_time_Month = $enumOf("java.time.Month", "JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER".split(" ")), java_time_DayOfWeek = $enumOf("java.time.DayOfWeek", "MONDAY TUESDAY WEDNESDAY THURSDAY FRIDAY SATURDAY SUNDAY".split(" "));
const $p2 = (n, w = 2) => ("" + n).padStart(w, "0");
/** Date and time without a time zone: d counts milliseconds as if they were UTC. */
class $When extends java_lang_Object {
  constructor(d) { super(); this.d = new Date(d); } static $now() { const n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes(), n.getSeconds(), n.getMilliseconds()); }
  getYear$() { return this.d.getUTCFullYear(); } getMonthValue$() { return this.d.getUTCMonth() + 1; } getMonth$() { return java_time_Month._$VALUES[this.d.getUTCMonth()]; } getDayOfMonth$() { return this.d.getUTCDate(); } getDayOfWeek$() { return java_time_DayOfWeek._$VALUES[(this.d.getUTCDay() + 6) % 7]; } getDayOfYear$() { return Math.round((Date.UTC(this.getYear$(), this.d.getUTCMonth(), this.d.getUTCDate()) - Date.UTC(this.getYear$(), 0, 1)) / 864e5) + 1; }
  getHour$() { return this.d.getUTCHours(); } getMinute$() { return this.d.getUTCMinutes(); } getSecond$() { return this.d.getUTCSeconds(); } getNano$() { return this.d.getUTCMilliseconds() * 1000000; } equals$Object(o) { return o instanceof this.constructor && +o.d === +this.d; } hashCode$() { return this.d.getTime() / 1000 | 0; }
  $date() { return `${$p2(this.getYear$(), 4)}-${$p2(this.getMonthValue$())}-${$p2(this.getDayOfMonth$())}`; } $time() { const m = this.d.getUTCMilliseconds(), s = this.getSecond$(); return $p2(this.getHour$()) + ":" + $p2(this.getMinute$()) + (s || m ? ":" + $p2(s) : "") + (m ? "." + $p2(m, 3) : ""); }
}
const $dateOf = (y, m, d) => { const t = Date.UTC(y, m - 1, d); if (new Date(t).getUTCMonth() !== m - 1 || new Date(t).getUTCDate() !== d) throw new java_time_DateTimeException().$msg(`Invalid date ${y}-${m}-${d}`); return t; }, java_time_DateTimeException = $ex("java.time.DateTimeException", java_lang_RuntimeException);
class java_time_LocalDate extends $When { toString$() { return this.$date(); } plusDays$long(n) { return new java_time_LocalDate(+this.d + Number(n) * 864e5); } isBefore$ChronoLocalDate(o) { return this.d < o.d; } isAfter$ChronoLocalDate(o) { return this.d > o.d; } static now$() { return new java_time_LocalDate(Math.floor($When.$now() / 864e5) * 864e5); } static of$int$int$int(y, m, d) { return new java_time_LocalDate($dateOf(y, m, d)); } static of$int$Month$int(y, m, d) { return new java_time_LocalDate($dateOf(y, m.$o + 1, d)); } } $iface(java_time_LocalDate, "java.time.LocalDate", []);
class java_time_LocalDateTime extends $When { toString$() { return this.$date() + "T" + this.$time(); } toLocalDate$() { return new java_time_LocalDate(Math.floor(+this.d / 864e5) * 864e5); } static now$() { return new java_time_LocalDateTime($When.$now()); } } $iface(java_time_LocalDateTime, "java.time.LocalDateTime", []);
class java_time_LocalTime extends $When { toString$() { return this.$time(); } static now$() { return new java_time_LocalTime($When.$now() % 864e5); } } $iface(java_time_LocalTime, "java.time.LocalTime", []);
class java_time_temporal_ChronoUnit extends java_lang_Object { constructor(ms) { super(); this.ms = ms; } between$Temporal$Temporal(a, b) { return BigInt(Math.trunc((b.d - a.d) / this.ms)); } } $iface(java_time_temporal_ChronoUnit, "java.time.temporal.ChronoUnit", []); for (const [n, ms] of [["MILLIS", 1], ["SECONDS", 1e3], ["MINUTES", 6e4], ["HOURS", 36e5], ["DAYS", 864e5], ["WEEKS", 7 * 864e5]]) java_time_temporal_ChronoUnit["_" + n] = new java_time_temporal_ChronoUnit(ms);

// ================================================================== reflection, as far as saving objects needs it
const $prims = { int: ["Int32Array", x => x, 0], double: ["Float64Array", $boxD, 0], float: ["Float32Array", $boxF, 0], long: ["BigInt64Array", x => x, 0n], char: ["Uint16Array", $boxC, 0], short: ["Int16Array", x => x, 0], byte: ["Int8Array", x => x, 0], boolean: [null, x => x, false] };
const $typedNames = new Map(Object.entries($prims).filter(([, p]) => p[0]).map(([n, p]) => [globalThis[p[0]], n])), $byName = n => n in $prims || n === "void" || n.endsWith("[]") ? $classOf(n) : $names.has(n) ? $classOf($names.get(n)) : $classOf(java_lang_Object);
$getClass = function (o) {
  switch (typeof o) { case "string": return $classOf(java_lang_String); case "number": return $classOf(java_lang_Integer); case "bigint": return $classOf(java_lang_Long); case "boolean": return $classOf(java_lang_Boolean); }
  if (Array.isArray(o)) return $classOf(typeof o[0] === "boolean" ? "boolean[]" : "java.lang.Object[]"); const t = $typedNames.get(o.constructor); return $classOf(t ? t + "[]" : o.constructor);
};
const java_lang_reflect_Type = $I("java.lang.reflect.Type"), java_lang_reflect_ParameterizedType = $I("java.lang.reflect.ParameterizedType", {}, [java_lang_reflect_Type]), java_lang_reflect_GenericArrayType = $I("java.lang.reflect.GenericArrayType", {}, [java_lang_reflect_Type]);
$iface(java_lang_Class, "java.lang.Class", [java_lang_reflect_Type]);
class $PType extends java_lang_Object { constructor(r, a) { super(); this.r = r; this.a = a; } getRawType$() { return this.r; } getActualTypeArguments$() { return this.a; } } $iface($PType, "java.lang.reflect.ParameterizedTypeImpl", [java_lang_reflect_ParameterizedType]);
class $GArr extends java_lang_Object { constructor(t) { super(); this.t = t; } getGenericComponentType$() { return this.t; } } $iface($GArr, "java.lang.reflect.GenericArrayTypeImpl", [java_lang_reflect_GenericArrayType]);
const $ptype = (r, a) => new $PType(r, a), $garr = t => new $GArr(t);
$def(java_lang_Class.prototype, {
  $meta() { return typeof this.c !== "string" && Object.hasOwn(this.c, "$meta") ? this.$info ??= this.c.$meta() : { mods: 1, enclosing: null, fields: [], methods: [] }; },
  isArray$() { return typeof this.c === "string" && this.c.endsWith("[]"); }, isPrimitive$() { return typeof this.c === "string" && !this.c.endsWith("[]"); }, isInterface$() { return !!this.c.$isIface; }, isEnum$() { return Object.getPrototypeOf(this.c) === java_lang_Enum; }, isRecord$() { return Object.getPrototypeOf(this.c) === java_lang_Record; },
  getEnumConstants$() { return this.isEnum$() ? $enums(this).slice() : null; }, getComponentType$() { return this.isArray$() ? $byName(this.c.slice(0, -2)) : null; }, isAssignableFrom$Class(o) { return o === this || typeof o.c !== "string" && typeof this.c !== "string" && (this.c === java_lang_Object || o.c.prototype[this.c.$tag] === true); },
  getModifiers$() { return this.$meta().mods; }, getEnclosingClass$() { const e = this.$meta().enclosing; return e ? $classOf(e) : null; }, getSuperclass$() { if (typeof this.c === "string" || this.c === java_lang_Object || this.c.$isIface) return null; const s = Object.getPrototypeOf(this.c); return s.$name ? $classOf(s) : null; },
  getDeclaredFields$() { return this.$meta().fields.map(f => new java_lang_reflect_Field(this, f)); }, getMethods$() { const out = [], seen = new Set(); for (let c = this; c; c = c.getSuperclass$()) for (const m of c.$meta().methods) if (m[2] & 1 && !seen.has(m[1])) { seen.add(m[1]); out.push(new java_lang_reflect_Method(c, m)); } return out; }, getPackageName$() { const i = this.n.lastIndexOf("."); return i < 0 ? "" : this.n.slice(0, i); }, getTypeName$() { return this.n; },
});
class java_lang_reflect_Modifier {} for (const [n, b] of Object.entries({ Public: 1, Private: 2, Protected: 4, Static: 8, Final: 16, Transient: 128, Abstract: 1024 })) java_lang_reflect_Modifier[`is${n}$int`] = m => (m & b) !== 0;
const $boxAs = (t, v) => typeof t.c === "string" && t.c in $prims ? $prims[t.c][1](v) : v, $rawOf = t => t instanceof $PType ? t.r : t instanceof $GArr ? $classOf($rawOf(t.t).n + "[]") : t;
class $Member extends java_lang_Object { constructor(c, m) { super(); this.c = c; this.m = m; } getName$() { return this.m[0]; } getModifiers$() { return this.m[2]; } getDeclaringClass$() { return this.c; } setAccessible$boolean() {} isSynthetic$() { return false; } }
const java_lang_NoSuchFieldException = $ex("java.lang.NoSuchFieldException", java_lang_ReflectiveOperationException);
const java_lang_IllegalAccessException = $ex("java.lang.IllegalAccessException", java_lang_ReflectiveOperationException);
$def(java_lang_Class.prototype, {
  getDeclaredField$String(name) { return this.$findField(name, this.getDeclaredFields$()); },
  getField$String(name) { return this.$findField(name, this.getFields$()); },
  $findField(name, fields) {
    $nn(name);
    for (const f of fields) if (f.getName$() === name) return f;
    throw new java_lang_NoSuchFieldException().$msg(name);
  },
  getFields$() {
    const out = [], seen = new Set();
    function visit(c) {
      if (!c || seen.has(c)) return;
      seen.add(c);
      for (const f of c.getDeclaredFields$()) if (f.getModifiers$() & 1) out.push(f);
      for (const i of c.c.$interfaces ?? []) visit($classOf(i));
      visit(c.getSuperclass$());
    }
    visit(this);
    return out;
  },
});
const $widenTo = {
  byte: ["short", "int", "long", "float", "double"], short: ["int", "long", "float", "double"],
  char: ["int", "long", "float", "double"], int: ["long", "float", "double"],
  long: ["float", "double"], float: ["double"], double: [], boolean: [],
};
function $widen(value, from, to) {
  if (from === to) return value;
  if (!Object.hasOwn($widenTo, from) || !$widenTo[from].includes(to)) throw new java_lang_IllegalArgumentException();
  if (to === "long") return BigInt(value);
  return to === "float" ? Math.fround(Number(value)) : Number(value);
}
class java_lang_reflect_Field extends $Member {
  getGenericType$() { return this.m[3]; }
  getType$() { return $rawOf(this.m[3]); }
  setAccessible$boolean(flag) { this.accessible = flag; }
  trySetAccessible$() { this.accessible = true; return true; }
  isAccessible$() { return !!this.accessible; }
  canAccess$Object() { return this.accessible || !(this.m[2] & 2); }
  $target(o, write = false) {
    const mods = this.m[2];
    if (!this.canAccess$Object(o) || write && (mods & 16) && (!this.accessible || mods & 8 || this.c.isRecord$()))
      throw new java_lang_IllegalAccessException().$msg(this.m[0]);
    if (mods & 8) { this.c.c.$clinit?.(); return this.c.c; }
    if (!this.c.isInstance$Object($nn(o))) throw new java_lang_IllegalArgumentException();
    return o;
  }
  get$Object(o) { return $boxAs(this.getType$(), this.$target(o)[this.m[1]]); }
  set$Object$Object(o, v) {
    const target = this.$target(o, true), t = this.getType$();
    if (t.isPrimitive$()) {
      if (v == null) throw new java_lang_IllegalArgumentException();
      const from = typeof v === "number" ? "int" : typeof v === "bigint" ? "long" : typeof v === "boolean" ? "boolean"
        : v instanceof java_lang_Character ? "char" : v instanceof java_lang_Float ? "float" : v instanceof java_lang_Double ? "double" : null;
      v = $widen($unbox(v), from, t.n);
    } else if (v !== null && !$fits(t, v)) throw new java_lang_IllegalArgumentException().$msg("Invalid value for " + this.m[0]);
    target[this.m[1]] = v;
  }
}
$iface(java_lang_reflect_Field, "java.lang.reflect.Field", []);
for (const kind of Object.keys($widenTo)) {
  const name = kind[0].toUpperCase() + kind.slice(1);
  java_lang_reflect_Field.prototype["get" + name + "$Object"] = function (o) {
    return $widen(this.$target(o)[this.m[1]], this.getType$().n, kind);
  };
  java_lang_reflect_Field.prototype["set" + name + "$Object$" + kind] = function (o, value) {
    this.$target(o, true)[this.m[1]] = $widen(value, kind, this.getType$().n);
  };
}
class java_lang_reflect_Method extends $Member { getGenericReturnType$() { return this.m[3]; } getReturnType$() { return $rawOf(this.m[3]); } getParameterCount$() { return this.m[4].length; } getParameterTypes$() { return this.m[4].map($rawOf); } getGenericParameterTypes$() { return this.m[4]; }
  invoke$Object$Object_A(o, a) { const args = (a ?? []).map((x, i) => $rawOf(this.m[4][i]).isPrimitive$() ? $unbox($nn(x)) : x); const r = this.m[2] & 8 ? this.c.c[this.m[1]](...args) : $nn(o)[this.m[1]](...args); return r === undefined ? null : $boxAs(this.getReturnType$(), r); } }
const $fits = (t, v) => typeof t.c === "string" ? Array.isArray(v) || ArrayBuffer.isView(v) : t.c === java_lang_Object || v[t.c.$tag] === true;
class java_lang_reflect_Array { static getLength$Object(a) { return a.length; } static get$Object$int(a, i) { $ix(a, i); const n = $typedNames.get(a.constructor); return n ? $prims[n][1](a[i]) : a[i]; } static set$Object$int$Object(a, i, v) { $ix(a, i); a[i] = ArrayBuffer.isView(a) || typeof a[i] === "boolean" ? $unbox($nn(v)) : v; } static newInstance$Class$int(t, n) { const p = typeof t.c === "string" ? $prims[t.c] : null; return p ? p[0] ? new globalThis[p[0]]($len(n)) : new Array($len(n)).fill(false) : $newArr(n); } }
class java_lang_Byte extends java_lang_Number { static valueOf$byte(v) { return v; } } $iface(java_lang_Byte, "java.lang.Byte", [java_lang_Comparable]); class java_lang_Short extends java_lang_Number { static valueOf$short(v) { return v; } } $iface(java_lang_Short, "java.lang.Short", [java_lang_Comparable]);
for (const [C, n] of [[java_lang_Integer, "int"], [java_lang_Long, "long"], [java_lang_Boolean, "boolean"], [java_lang_Character, "char"], [java_lang_Float, "float"], [java_lang_Byte, "byte"], [java_lang_Short, "short"]]) C._TYPE = $classOf(n);

// ---- files: kept by the host ($N.files: a Map from the path to the bytes), otherwise in memory
const $files = () => $N.files ??= new Map(), $norm = p => { const out = []; for (const s of p.replaceAll("\\", "/").split("/")) if (s === "..") out.pop(); else if (s && s !== ".") out.push(s); return out.join("/"); }; /* programs run in the folder "/" */ 
const java_nio_file_FileSystemException = $ex("java.nio.file.FileSystemException", java_io_IOException), java_nio_file_NoSuchFileException = $ex("java.nio.file.NoSuchFileException", java_nio_file_FileSystemException), java_io_FileNotFoundException = $ex("java.io.FileNotFoundException", java_io_IOException), java_nio_file_FileAlreadyExistsException = $ex("java.nio.file.FileAlreadyExistsException", java_nio_file_FileSystemException);
const $utf8 = s => { const b = new TextEncoder().encode(s); return new Int8Array(b.buffer, b.byteOffset, b.byteLength); }, $dirs = new Set(), $hasDir = p => p === "" || p === "/" || $dirs.has(p) || [...$files().keys()].some(f => f.startsWith(p + "/")), $readFile = p => { const b = $files().get($norm(p)); if (!b) throw new java_nio_file_NoSuchFileException().$msg(p); return new Int8Array(b); }, $writeFile = (p, b) => { $files().set($norm(p), new Int8Array(b)); };
$def(java_nio_file_Path.prototype, { isAbsolute$() { return this.s.startsWith("/"); }, toAbsolutePath$() { return this.isAbsolute$() ? this : new java_nio_file_Path("/" + this.s); }, normalize$() { return new java_nio_file_Path($norm(this.s)); }, getFileName$() { return new java_nio_file_Path(this.s.slice(this.s.lastIndexOf("/") + 1)); }, toFile$() { return new java_io_File().$init$String$c$java_io_File(this.s); }, resolve$Path(o) { return o.isAbsolute$() ? o : $path(this.s, o.s); }, resolve$String(o) { return o.startsWith("/") ? new java_nio_file_Path(o) : $path(this.s, o); }, equals$Object(o) { return o instanceof java_nio_file_Path && o.s === this.s; }, hashCode$() { return $shash(this.s); } });
java_nio_file_Path.of$String$String_A = (a, b) => $path(a, ...b);
let $tmpNo = 0; Object.assign(java_nio_file_Files, {
  exists$Path$LinkOption_A: p => $files().has($norm(p.s)) || $hasDir($norm(p.s)), notExists$Path$LinkOption_A: p => !java_nio_file_Files.exists$Path$LinkOption_A(p), isRegularFile$Path$LinkOption_A: p => $files().has($norm(p.s)), isDirectory$Path$LinkOption_A: p => $hasDir($norm(p.s)), size$Path: p => BigInt($readFile(p.s).length),
  readAllBytes$Path: p => $readFile(p.s), readString$Path: p => new TextDecoder().decode($readFile(p.s)), readAllLines$Path: p => new java_util_ArrayList($lines(new TextDecoder().decode($readFile(p.s)))), lines$Path: p => new java_util_stream_Stream($lines(new TextDecoder().decode($readFile(p.s)))),
  write$Path$byte_A$OpenOption_A: (p, b, o) => ($put(p, b, o), p), writeString$Path$CharSequence$OpenOption_A: (p, s, o) => ($put(p, $utf8($str(s)), o), p), write$Path$Iterable$OpenOption_A: (p, l, o) => ($put(p, $utf8($all(l).map(x => $str(x) + "\n").join("")), o), p),
  createDirectories$Path$FileAttribute_A: p => { for (let q = $norm(p.s); q && q !== "/"; q = q.slice(0, Math.max(0, q.lastIndexOf("/")))) $dirs.add(q); return p; }, createDirectory$Path$FileAttribute_A: p => ($dirs.add($norm(p.s)), p), createFile$Path$FileAttribute_A: p => { if ($files().has($norm(p.s))) throw new java_nio_file_FileAlreadyExistsException().$msg(p.s); $writeFile(p.s, []); return p; },
  createTempFile$Path$String$String$FileAttribute_A: (d, a, b) => { const p = $path(d.s, (a ?? "") + Date.now() + "-" + $tmpNo++ + (b ?? ".tmp")); $writeFile(p.s, []); return p; }, createTempFile$String$String$FileAttribute_A: (a, b) => java_nio_file_Files.createTempFile$Path$String$String$FileAttribute_A(new java_nio_file_Path("/tmp"), a, b),
  move$Path$Path$CopyOption_A: (a, b) => { $writeFile(b.s, $readFile(a.s)); $files().delete($norm(a.s)); return b; }, copy$Path$Path$CopyOption_A: (a, b) => ($writeFile(b.s, $readFile(a.s)), b), copy$InputStream$Path$CopyOption_A: (i, p) => { const b = i.readAllBytes$(); $writeFile(p.s, b); return BigInt(b.length); }, deleteIfExists$Path: p => $files().delete($norm(p.s)), delete$Path: p => { if (!$files().delete($norm(p.s))) throw new java_nio_file_NoSuchFileException().$msg(p.s); } });
const $lines = s => { const a = s.split(/\r\n|\r|\n/); if (a.at(-1) === "") a.pop(); return a; }, $put = (p, b, o) => { const old = o?.some(x => x.$n === "APPEND") ? $files().get($norm(p.s)) : null; if (old) { const r = new Int8Array(old.length + b.length); r.set(old); r.set(b, old.length); b = r; } $writeFile(p.s, b); };
const java_nio_file_StandardCopyOption = $enumOf("java.nio.file.StandardCopyOption", ["REPLACE_EXISTING", "COPY_ATTRIBUTES", "ATOMIC_MOVE"]), java_nio_file_StandardOpenOption = $enumOf("java.nio.file.StandardOpenOption", ["READ", "WRITE", "APPEND", "TRUNCATE_EXISTING", "CREATE", "CREATE_NEW", "DELETE_ON_CLOSE", "SPARSE", "SYNC", "DSYNC"]);
class java_io_File extends java_lang_Object { $init$String$c$java_io_File(s) { this.s = s; return this; } $init$String$String$c$java_io_File(a, b) { this.s = a + "/" + b; return this; } $init$File$String$c$java_io_File(a, b) { this.s = a.s + "/" + b; return this; } $p() { return new java_nio_file_Path(this.s); }
  exists$() { return java_nio_file_Files.exists$Path$LinkOption_A(this.$p()); } isFile$() { return $files().has($norm(this.s)); } isDirectory$() { return $hasDir($norm(this.s)); } getPath$() { return this.s; } getAbsolutePath$() { return this.$p().toAbsolutePath$().s; } getName$() { return this.s.slice(this.s.lastIndexOf("/") + 1); } toString$() { return this.s; } toPath$() { return this.$p(); } length$() { return BigInt($files().get($norm(this.s))?.length ?? 0); }
  getParentFile$() { const p = this.$p().getParent$(); return p ? p.toFile$() : null; } getParent$() { return this.$p().getParent$()?.s ?? null; } mkdirs$() { java_nio_file_Files.createDirectories$Path$FileAttribute_A(this.$p()); return true; } mkdir$() { return this.mkdirs$(); } createNewFile$() { if (this.isFile$()) return false; $writeFile(this.s, []); return true; } delete$() { return $files().delete($norm(this.s)); } deleteOnExit$() {} } $iface(java_io_File, "java.io.File", [java_lang_Comparable]);
$def(String.prototype, { getBytes$() { return $utf8("" + this); }, getBytes$Charset() { return $utf8("" + this); } });

// ---- compressed data
/** Undoes "deflate" (RFC 1951) from position i. */
function $inflate(b, i) {
  const bad = () => { throw new java_io_IOException().$msg("damaged compressed data"); }, out = []; let hold = 0, n = 0;
  const bits = k => { while (n < k) { if (i >= b.length) bad(); hold |= (b[i++] & 255) << n; n += 8; } const v = hold & (1 << k) - 1; hold >>>= k; n -= k; return v; };
  const table = ls => { const count = new Uint16Array(16), at = new Uint16Array(16), sym = []; for (const l of ls) count[l]++; count[0] = 0; for (let k = 1; k < 16; k++) at[k] = at[k - 1] + count[k - 1]; ls.forEach((l, s) => { if (l) sym[at[l]++] = s; }); return { count, sym }; };
  const next = t => { let code = 0, first = 0, index = 0; for (let k = 1; k < 16; k++) { code |= bits(1); const c = t.count[k]; if (code - c < first) return t.sym[index + code - first]; index += c; first = first + c << 1; code <<= 1; } bad(); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  for (let last = 0; !last;) {
    last = bits(1); const type = bits(2); let lit, dist;
    if (type === 0) { hold = n = 0; const len = b[i] & 255 | (b[i + 1] & 255) << 8; i += 4; if (i + len > b.length) bad(); for (let k = 0; k < len; k++) out.push(b[i++]); continue; }
    if (type === 1) { lit = table(Array.from({ length: 288 }, (_, k) => k < 144 ? 8 : k < 256 ? 9 : k < 280 ? 7 : 8)); dist = table(Array(30).fill(5)); }
    else if (type === 2) { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = Array(19).fill(0); for (let k = 0; k < nc; k++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][k]] = bits(3); const ct = table(cl), ls = []; while (ls.length < nl + nd) { const s = next(ct); if (s < 16) ls.push(s); else { const v = s === 16 ? ls.at(-1) : 0; for (let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); r > 0; r--) ls.push(v); } } lit = table(ls.slice(0, nl)); dist = table(ls.slice(nl)); } else bad();
    for (;;) { const s = next(lit); if (s < 256) out.push(s); else if (s === 256) break; else { const len = LB[s - 257] + bits(LX[s - 257]), d = next(dist), back = DB[d] + bits(d < 4 ? 0 : (d >> 1) - 1); if (back > out.length) bad(); for (let k = 0; k < len; k++) out.push(out[out.length - back]); } }
  } return Int8Array.from(out);
}

class java_util_zip_InflaterInputStream extends java_io_InputStream { $init$InputStream$c$java_util_zip_InflaterInputStream(s) { this.b = $inflate(s.readAllBytes$(), 2); return this; } } $iface(java_util_zip_InflaterInputStream, "java.util.zip.InflaterInputStream", []);
class java_util_zip_GZIPInputStream extends java_util_zip_InflaterInputStream { $init$InputStream$c$java_util_zip_GZIPInputStream(s) { const b = s.readAllBytes$(), f = b[3]; let i = 10; if (f & 4) i += 2 + (b[i] & 255) + (b[i + 1] & 255) * 256; for (const bit of [8, 16]) if (f & bit) while (b[i++] !== 0); if (f & 2) i += 2; this.b = $inflate(b, i); return this; } } $iface(java_util_zip_GZIPInputStream, "java.util.zip.GZIPInputStream", []);
const java_nio_BufferUnderflowException = $ex("java.nio.BufferUnderflowException", java_lang_RuntimeException);
class java_nio_ByteBuffer extends java_lang_Object { static wrap$byte_A(b) { const r = new java_nio_ByteBuffer(); r.v = new DataView(b.buffer, b.byteOffset, b.byteLength); r.i = 0; r.le = false; return r; } order$ByteOrder(o) { this.le = o === java_nio_ByteOrder._LITTLE_ENDIAN; return this; } $t(n) { const i = this.i; if (i + n > this.v.byteLength) throw new java_nio_BufferUnderflowException(); this.i += n; return i; } getInt$() { return this.v.getInt32(this.$t(4), this.le); } getShort$() { return this.v.getInt16(this.$t(2), this.le); } get$() { return this.v.getInt8(this.$t(1)); } getLong$() { return this.v.getBigInt64(this.$t(8), this.le); } getFloat$() { return this.v.getFloat32(this.$t(4), this.le); } getDouble$() { return this.v.getFloat64(this.$t(8), this.le); }
  position$() { return this.i; } position$int(i) { if (i < 0 || i > this.v.byteLength) throw new java_lang_IllegalArgumentException(); this.i = i; return this; } limit$() { return this.v.byteLength; } remaining$() { return this.v.byteLength - this.i; } hasRemaining$() { return this.remaining$() > 0; } get$byte_A(b) { const i = this.$t(b.length); for (let k = 0; k < b.length; k++) b[k] = this.v.getInt8(i + k); return this; } }
class java_nio_ByteOrder { } java_nio_ByteOrder._LITTLE_ENDIAN = { toString$: () => "LITTLE_ENDIAN" }; java_nio_ByteOrder._BIG_ENDIAN = { toString$: () => "BIG_ENDIAN" };
Object.assign($N, { classOf: $classOf, str: $str, Double: java_lang_Double, names: $names });

// ---- Java object serialization: java.io.ObjectOutputStream / ObjectInputStream -------------------
// An API-compatible subset over a Jaja-native JSON format (not Java's wire protocol): default field
// serialization with identity handles, enums by name, records through their canonical constructor,
// lists, deques, maps and sets by content, Random and LocalDate by their state. Classes outside
// java.* must implement Serializable, as in Java; the input filter enforces its patterns and limits.

const java_io_NotSerializableException = $ex("java.io.NotSerializableException", java_io_IOException),
  java_io_InvalidClassException = $ex("java.io.InvalidClassException", java_io_IOException),
  java_io_EOFException = $ex("java.io.EOFException", java_io_IOException),
  java_io_StreamCorruptedException = $ex("java.io.StreamCorruptedException", java_io_IOException);

class java_io_OutputStream extends java_lang_Object {
  write$int(b) {} write$byte_A(b) {} write$byte_A$int$int(b, off, len) { this.write$byte_A(b.slice(off, off + len)); } flush$() {} close$() {}
}
$iface(java_io_OutputStream, "java.io.OutputStream", [java_io_Closeable]);

/** A file of the virtual file system, (re)written in full on every flush, so appends stay correct. */
class $FileOutputStream extends java_io_OutputStream {
  constructor(path) { super(); this.path = path; this.chunks = []; }
  write$int(b) { this.chunks.push(new Int8Array([b & 255])); }
  write$byte_A(b) { this.chunks.push(new Int8Array(b)); }
  flush$() { if (!this.chunks.length) return; const n = this.chunks.reduce((s, c) => s + c.length, 0), all = new Int8Array(n); let at = 0; for (const c of this.chunks) { all.set(c, at); at += c.length; } $writeFile(this.path, all); }
  close$() { this.flush$(); }
}

class java_io_ByteArrayInputStream extends java_io_InputStream {
  $init$byte_A$c$java_io_ByteArrayInputStream(b) { this.b = $nn(b); return this; }
}
$iface(java_io_ByteArrayInputStream, "java.io.ByteArrayInputStream", []);
class java_io_ByteArrayOutputStream extends java_io_OutputStream {
  $init$$c$java_io_ByteArrayOutputStream() { this.bytes = []; return this; }
  write$int(b) { this.bytes.push(b); }
  write$byte_A(b) { for (const x of b) this.bytes.push(x); }
  size$() { return this.bytes.length; }
  reset$() { this.bytes.length = 0; }
  toByteArray$() { return Int8Array.from(this.bytes); }
  toString$() { return this.toString$Charset(java_nio_charset_StandardCharsets._UTF_8); }
  toString$Charset(cs) { return $decode(this.toByteArray$(), cs); }
}
$iface(java_io_ByteArrayOutputStream, "java.io.ByteArrayOutputStream", []);
java_nio_file_Files.newOutputStream$Path$OpenOption_A = p => new $FileOutputStream($norm(p.s));
java_nio_file_Files.newInputStream$Path$OpenOption_A = p => new java_io_InputStream($readFile(p.s));

const $serTag = () => { const S = $names.get("java.io.Serializable"); return S ? S.$tag : "$t_java_io_Serializable"; };

// JSON numbers lose signed zero and non-finite values. Keep ordinary numbers numeric.
function $wireNumber(n) {
  return Object.is(n, -0) ? "-0" : Number.isFinite(n) ? n : String(n);
}
function $readNumber(n) {
  if (typeof n === "number") return n;
  if (n === "-0" || n === "NaN" || n === "Infinity" || n === "-Infinity") return Number(n);
  throw new java_io_InvalidClassException().$msg("bad number");
}
function $readLong(n) {
  if (typeof n !== "string" || !/^[+-]?\d+$/.test(n)) throw new java_io_InvalidClassException().$msg("bad long");
  return BigInt(n);
}

/** One value as JSON: ["z"] null, ["s"]/["n"]/["l"]/["b"] string/number/long/boolean, ["e"] enum,
 *  ["r"] reference, ["a"]/["t"] object/primitive array, ["y"]/["q"]/["m"] list/set/map,
 *  ["d"] date, ["o"] ordinary object with its fields. */
function $serWrite(o, ctx) {
  if (o === null || o === undefined) return ["z"];
  const t = typeof o;
  if (t === "string") return ["s", o];
  if (t === "number") return ["n", $wireNumber(o)];
  if (t === "bigint") return ["l", o.toString()];
  if (t === "boolean") return ["b", o];
  if (t === "function") throw new java_io_NotSerializableException().$msg("function");
  const id = ctx.seen.get(o);
  if (id !== undefined) return ["r", id];
  const C = o.constructor, name = C.$name ?? C.name, reg = () => { const i = ctx.nextId++; ctx.seen.set(o, i); return i; };
  if (o instanceof java_lang_Enum) return ["e", reg(), name, o.name$()];
  if (Array.isArray(o)) { const i = reg(); return ["a", i, o.map(x => $serWrite(x, ctx))]; }
  if (ArrayBuffer.isView(o)) {
    const encode = o instanceof BigInt64Array || o instanceof BigUint64Array ? String : $wireNumber;
    return ["t", reg(), o.constructor.name, Array.from(o, encode)];
  }
  if (o instanceof java_util_ArrayList) { const i = reg(); return ["y", i, name, o.a.map(x => $serWrite(x, ctx))]; }
  // EnumSet travels as its serialization proxy, like Java writes it, so class filters written for
  // real Java streams accept it
  if (o instanceof java_util_EnumSet) { const i = reg(); return ["q", i, "java.util.EnumSet$SerializationProxy", o.$list().map(x => $serWrite(x, ctx))]; }
  if (o instanceof java_util_HashSet) { const i = reg(); return ["q", i, name, o.$list().map(x => $serWrite(x, ctx))]; }
  if (o instanceof java_util_HashMap) { const i = reg(); return ["m", i, name, o.$es().map(e => [$serWrite(e.k, ctx), $serWrite(e.v, ctx)])]; }
  if (o instanceof $When) { const i = reg(); return ["d", i, name, +o.d]; }
  if (!C.$name) throw new java_io_NotSerializableException().$msg(C.name ?? "object");
  if (!name.startsWith("java.") && o[$serTag()] !== true) throw new java_io_NotSerializableException().$msg(name);
  const i = reg(), props = {};
  for (const k of Object.keys(o)) {
    if (k.startsWith("$") || (C.$transient && Object.hasOwn(C.$transient, k))) continue;
    const v = o[k];
    if (typeof v !== "function") props[k] = $serWrite(v, ctx);
  }
  return ["o", i, name, props];
}

const $typedArrays = { Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array };

/** Wire names that stand for another runtime class, as real Java streams name them. */
const $serNames = { "java.util.EnumSet$SerializationProxy": "java.util.EnumSet", "java.util.RegularEnumSet": "java.util.EnumSet" };

/** The wire tag a runtime class must travel with. The tag and the class kind must agree, so a
 *  stream cannot dress one kind of object up as another (a list tag on a RunSave, say). */
function $serKind(C) {
  if (C === java_lang_Enum || C.prototype instanceof java_lang_Enum) return "e";
  if (C === java_util_ArrayList || C.prototype instanceof java_util_ArrayList) return "y";
  if (C === java_util_HashSet || C.prototype instanceof java_util_HashSet) return "q";
  if (C === java_util_HashMap || C.prototype instanceof java_util_HashMap) return "m";
  if (C === $When || C.prototype instanceof $When) return "d";
  return "o";
}

function $serRead(v, ctx, depth, field = false) {
  // A node is an array whose first element is the tag; anything else is stream corruption.
  if (!Array.isArray(v) || typeof v[0] !== "string") throw new java_io_InvalidClassException().$msg("bad node");
  // Primitive fields are inline data, not another level of the object graph.
  const primitive = field && (v[0] === "n" || v[0] === "b" || v[0] === "l");
  if (!primitive && v[0] !== "z") {
    ctx.refs++;
    if (ctx.filter?.maxrefs !== undefined && ctx.refs > ctx.filter.maxrefs) throw new java_io_InvalidClassException().$msg("maxrefs");
    if (ctx.filter?.maxdepth !== undefined && depth > ctx.filter.maxdepth) throw new java_io_InvalidClassException().$msg("maxdepth");
  }
  switch (v[0]) {
    case "z": return null;
    case "s": if (typeof v[1] !== "string") throw new java_io_InvalidClassException().$msg("bad string"); return v[1];
    case "n": return $readNumber(v[1]);
    case "b": if (typeof v[1] !== "boolean") throw new java_io_InvalidClassException().$msg("bad boolean"); return v[1];
    case "l": return $readLong(v[1]);
    case "r": {
      const o = ctx.ids.get(v[1]);
      if (o === undefined) throw new java_io_InvalidClassException().$msg("bad reference " + v[1]);
      ctx.$check(null, -1, depth);
      return o;
    }
    case "e": { if (typeof v[3] !== "string") throw new java_io_InvalidClassException().$msg("bad enum"); const C = ctx.$class(v[2], depth, "e"), e = C.valueOf$String ? C.valueOf$String(v[3]) : java_lang_Enum.valueOf$Class$String($classOf(C), v[3]); return ctx.$reg(v[1], e); }
    case "a": {
      if (!Array.isArray(v[2])) throw new java_io_InvalidClassException().$msg("bad array");
      const type = v[2][0]?.[0] === "b" ? "boolean[]" : "java.lang.Object[]";
      ctx.$array($classOf(type), v[2].length, depth);
      const a = ctx.$reg(v[1], []);
      for (const x of v[2]) a.push($serRead(x, ctx, depth + 1));
      return a;
    }
    case "t": {
      if (!Array.isArray(v[3]) || typeof v[2] !== "string" || !Object.hasOwn($typedArrays, v[2]))
        throw new java_io_InvalidClassException().$msg("bad typed array");
      const T = $typedArrays[v[2]];
      ctx.$array($classOf(($typedNames.get(T) ?? "java.lang.Object") + "[]"), v[3].length, depth);
      const decode = T === BigInt64Array || T === BigUint64Array ? $readLong : $readNumber;
      return ctx.$reg(v[1], T.from(v[3], decode));
    }
    case "y": { if (!Array.isArray(v[3])) throw new java_io_InvalidClassException().$msg("bad list"); const C = ctx.$class(v[2], depth, "y"), l = Object.create(C.prototype); ctx.$reg(v[1], l); l.a = v[3].map(x => $serRead(x, ctx, depth + 1)); return l; }
    case "q": { if (!Array.isArray(v[3])) throw new java_io_InvalidClassException().$msg("bad set"); const C = ctx.$class(v[2], depth, "q"), s = Object.create(C.prototype); ctx.$reg(v[1], s); s.m = new java_util_HashMap(); for (const x of v[3]) s.m.put$Object$Object($serRead(x, ctx, depth + 1), true); return s; }
    case "m": { if (!Array.isArray(v[3])) throw new java_io_InvalidClassException().$msg("bad map"); const C = ctx.$class(v[2], depth, "m"), m = Object.create(C.prototype); ctx.$reg(v[1], m); m.m = new Map(); m.h = null; m.access = false; m.o = null; for (const e of v[3]) { if (!Array.isArray(e) || e.length !== 2) throw new java_io_InvalidClassException().$msg("bad map entry"); m.put$Object$Object($serRead(e[0], ctx, depth + 1), $serRead(e[1], ctx, depth + 1)); } if (m.$end) m.$end(); return m; }
    case "d": { if (typeof v[3] !== "number") throw new java_io_InvalidClassException().$msg("bad date"); const C = ctx.$class(v[2], depth, "d"), d = Object.create(C.prototype); ctx.$reg(v[1], d); d.d = new Date(v[3]); return d; }
    case "o": {
      if (v[3] === null || typeof v[3] !== "object" || Array.isArray(v[3])) throw new java_io_InvalidClassException().$msg("bad object");
      const C = ctx.$class(v[2], depth, "o");
      if (Object.getPrototypeOf(C) === java_lang_Record) {
        // records are rebuilt through their canonical constructor, like Java deserialization does
        const vals = Object.keys(v[3]).map(k => $serRead(v[3][k], ctx, depth + 1, true));
        const init = Object.getOwnPropertyNames(C.prototype).find(k => k.startsWith("$init$") && !k.endsWith("$$g"));
        if (!init) throw new java_io_InvalidClassException().$msg("no canonical constructor for " + v[2]);
        return ctx.$reg(v[1], new C()[init](...vals));
      }
      const o = Object.assign(Object.create(C.prototype), C.$transient);
      ctx.$reg(v[1], o);
      for (const k of Object.keys(v[3])) {
        if (k === "__proto__" || k === "constructor") continue; // a stream must not rewire the object
        // Old saves may contain transient values. Decode them to preserve shared handles.
        const value = $serRead(v[3][k], ctx, depth + 1, true);
        if (!C.$transient || !Object.hasOwn(C.$transient, k)) o[k] = value;
      }
      return o;
    }
    default: throw new java_io_InvalidClassException().$msg("bad tag " + v[0]);
  }
}

class java_io_ObjectOutputStream extends java_io_OutputStream {
  $init$OutputStream$c$java_io_ObjectOutputStream(out) { this.out = out; this.chunks = []; this.seen = new Map(); this.nextId = 1; return this; }
  $raw(b) { this.chunks.push(b); }
  write$int(b) { this.$raw(new Int8Array([b & 255])); }
  write$byte_A(b) { this.$raw(new Int8Array(b)); }
  writeInt$int(v) { const b = new Int8Array(4); new DataView(b.buffer).setInt32(0, v); this.$raw(b); }
  writeLong$long(v) { const b = new Int8Array(8); new DataView(b.buffer).setBigInt64(0, BigInt(v)); this.$raw(b); }
  writeBoolean$boolean(v) { this.$raw(new Int8Array([v ? 1 : 0])); }
  writeDouble$double(v) { const b = new Int8Array(8); new DataView(b.buffer).setFloat64(0, v); this.$raw(b); }
  writeObject$Object(o) { const bytes = $utf8(JSON.stringify($serWrite(o, this))), len = new Int8Array(4); new DataView(len.buffer).setInt32(0, bytes.length); this.$raw(len); this.$raw(bytes); }
  flush$() {
    if (this.chunks.length) {
      const all = new Int8Array(this.chunks.reduce((n, c) => n + c.length, 0));
      let at = 0;
      for (const c of this.chunks) { all.set(c, at); at += c.length; }
      this.out.write$byte_A(all);
      this.chunks = [];
    }
    this.out.flush$();
  }
  close$() { this.flush$(); this.out.close$(); }
}
$iface(java_io_ObjectOutputStream, "java.io.ObjectOutputStream", [java_io_Closeable]);

class java_io_ObjectInputStream extends java_io_InputStream {
  $init$InputStream$c$java_io_ObjectInputStream(input) { this.input = input; this.buf = null; this.pos = 0; this.filter = null; this.ids = new Map(); this.refs = 0; return this; }
  $bytes() { if (this.buf === null) this.buf = this.input.readAllBytes$(); return this.buf; }
  read$() { const b = this.$bytes(); return this.pos < b.length ? b[this.pos++] & 255 : -1; }
  read$byte_A(b) { const n = Math.min(b.length, this.$bytes().length - this.pos); if (n <= 0) return -1; b.set(this.$bytes().subarray(this.pos, this.pos + n)); this.pos += n; return n; }
  readInt$() { const b = this.$bytes(); if (this.pos + 4 > b.length) throw new java_io_EOFException(); const v = new DataView(b.buffer, b.byteOffset + this.pos, 4).getInt32(0); this.pos += 4; return v; }
  readLong$() { const b = this.$bytes(); if (this.pos + 8 > b.length) throw new java_io_EOFException(); const v = new DataView(b.buffer, b.byteOffset + this.pos, 8).getBigInt64(0); this.pos += 8; return v; }
  readBoolean$() { const r = this.read$(); if (r < 0) throw new java_io_EOFException(); return r !== 0; }
  readDouble$() { const b = this.$bytes(); if (this.pos + 8 > b.length) throw new java_io_EOFException(); const v = new DataView(b.buffer, b.byteOffset + this.pos, 8).getFloat64(0); this.pos += 8; return v; }
  readObject$() {
    const len = this.readInt$(), b = this.$bytes();
    if (len < 0 || this.pos + len > b.length) throw new java_io_EOFException();
    const start = this.pos;
    this.pos += len;
    if (this.filter?.maxbytes !== undefined && this.pos > this.filter.maxbytes) throw new java_io_InvalidClassException().$msg("maxbytes");
    try {
      const json = new TextDecoder().decode(b.subarray(start, this.pos));
      return $serRead(JSON.parse(json), this, 1);
    } catch (e) {
      if (e instanceof $Stop) throw e;
      if (e instanceof java_io_IOException || e instanceof java_lang_ClassNotFoundException) throw e;
      // Anything else — a raw JavaScript error or a RuntimeException from a constructor — means the
      // stream is corrupt. Real Java fails such streams with an IOException, which the game's
      // load() catches; without this conversion a corrupt save would crash the game on every boot.
      if ($D.frames.length) $D.fail(e);
      throw new java_io_StreamCorruptedException().$msg("corrupt object data: " + (e?.message ?? e));
    }
  }
  setObjectInputFilter$ObjectInputFilter(f) { this.filter = f; }
  close$() { this.input.close$(); }
  /** Registers a fresh object's identity handle; the reference count is taken at every node in $serRead. */
  $reg(id, o) { this.ids.set(id, o); return o; }
  $array(c, length, depth) {
    // Java checks the class descriptor once per stream, then each allocation.
    if (!this.filter) return;
    this.arrayClasses ??= new Set();
    if (!this.arrayClasses.has(c)) {
      this.$check(c, -1, depth);
      this.arrayClasses.add(c);
    }
    this.$check(c, length, depth);
  }
  $check(c, length, depth) {
    if (!this.filter) return;
    const info = new java_io_ObjectInputFilter$FilterInfo(c, length, this.refs, depth, this.pos);
    const status = this.filter.checkInput$FilterInfo(info);
    if (status == null || status === java_io_ObjectInputFilter$Status._REJECTED)
      throw new java_io_InvalidClassException().$msg(c?.getName$() ?? "reference");
  }
  $class(name, depth, kind) {
    const C = $names.get($serNames[name] ?? name);
    if (!C) throw new java_lang_ClassNotFoundException().$msg(name);
    if ($serKind(C) !== kind) throw new java_io_InvalidClassException().$msg("tag " + kind + " does not match class " + name);
    this.$check(C.$name === name ? $classOf(C) : new java_lang_Class(C, name), -1, depth);
    C.$clinit?.();
    return C;
  }
}
$iface(java_io_ObjectInputStream, "java.io.ObjectInputStream", [java_io_Closeable]);

const java_io_ObjectInputFilter$Status = $enumOf("java.io.ObjectInputFilter$Status", ["UNDECIDED", "ALLOWED", "REJECTED"]);
const java_io_ObjectInputFilter = $I("java.io.ObjectInputFilter", { checkInput$FilterInfo(info) { return java_io_ObjectInputFilter$Status._UNDECIDED; } });

class java_io_ObjectInputFilter$FilterInfo extends java_lang_Object {
  constructor(c, arr, refs, depth, bytes) { super(); this.c = c; this.arr = arr; this.refs = refs; this.depth = depth; this.bytes = bytes; }
  serialClass$() { return this.c; } arrayLength$() { return BigInt(this.arr); } references$() { return BigInt(this.refs); } depth$() { return BigInt(this.depth); } streamBytes$() { return BigInt(this.bytes); }
}
$iface(java_io_ObjectInputFilter$FilterInfo, "java.io.ObjectInputFilter$FilterInfo", []);

/** The pattern language of ObjectInputFilter.Config.createFilter: limits and class patterns,
 *  first match wins, "!" rejects, and unmatched classes remain undecided. */
function $patternFilter(pattern) {
  const limits = {}, patterns = [];
  for (const seg of pattern.split(";")) {
    if (!seg) continue;
    const m = /^(maxdepth|maxrefs|maxbytes|maxarray)=(\d+)$/.exec(seg);
    if (m) { limits[m[1]] = +m[2]; continue; }
    if (seg.includes("=") || seg === "!") throw new java_lang_IllegalArgumentException().$msg(seg);
    let reject = false, p = seg;
    if (p.startsWith("!")) { reject = true; p = p.slice(1); }
    patterns.push({ reject, p });
  }
  if (!patterns.length && !Object.keys(limits).length) return null;
  const f = Object.create(java_io_ObjectInputFilter.prototype);
  Object.assign(f, limits);
  f.checkInput$FilterInfo = info => {
    if (info.arrayLength$() > limits.maxarray || info.depth$() > limits.maxdepth ||
        info.references$() > limits.maxrefs || info.streamBytes$() > limits.maxbytes)
      return java_io_ObjectInputFilter$Status._REJECTED;
    let C = info.serialClass$();
    while (C?.isArray$()) C = C.getComponentType$();
    if (C?.isPrimitive$()) return java_io_ObjectInputFilter$Status._UNDECIDED;
    if (C == null) return java_io_ObjectInputFilter$Status._UNDECIDED;
    const n = C.getName$();
    for (const { reject, p } of patterns) {
      let match;
      if (p === "*") match = true;
      else if (p.endsWith("**")) match = n.startsWith(p.slice(0, -2)); // keeps the dot: "pkg.**" -> "pkg."
      else if (p.endsWith(".*")) { const b = p.slice(0, -1); match = n.startsWith(b) && !n.slice(b.length).includes("."); }
      else if (p.endsWith("*")) match = n.startsWith(p.slice(0, -1));
      else match = n === p;
      if (match) return reject ? java_io_ObjectInputFilter$Status._REJECTED : java_io_ObjectInputFilter$Status._ALLOWED;
    }
    return java_io_ObjectInputFilter$Status._UNDECIDED;
  };
  return f;
}

class java_io_ObjectInputFilter$Config {
  static createFilter$String(pattern) { return $patternFilter(pattern); }
}
$iface(java_io_ObjectInputFilter$Config, "java.io.ObjectInputFilter$Config", []);


// ------------------------------------------------------------------ generated from Java

// ---- System properties and random numbers
java_lang_System.setProperty$String$String = (k, v) => {
  if (!$nn(k)) throw new java_lang_IllegalArgumentException();
  return $props.setProperty$String$String(k, v);
};
java_lang_System.clearProperty$String = k => {
  if (!$nn(k)) throw new java_lang_IllegalArgumentException();
  return $props.remove$Object(k);
};
function $integerProperty(k, fallback = null) {
  const s = k && $props.getProperty$String(k);
  if (!s || !/^[+-]?(?:(?:0[xX]|#)[a-fA-F0-9]+|0[0-7]*|[1-9]\d*)$/.test(s)) return fallback;
  const digits = s.replace(/^[+-]/, "").replace(/^#/, "0x");
  const n = parseInt(digits, /^0\d/.test(digits) ? 8 : 0) * (s.startsWith("-") ? -1 : 1);
  return n === (n | 0) ? n | 0 : fallback;
}
Object.assign(java_lang_Integer, { getInteger$String: $integerProperty, getInteger$String$int: $integerProperty, getInteger$String$Integer: $integerProperty });

java_util_EnumSet.copyOf$Collection = c => {
  const a = $all($nn(c));
  if (!a.length && !(c instanceof java_util_EnumSet)) throw new java_lang_IllegalArgumentException().$msg("Collection is empty");
  for (const e of a) if ($nn(e).getDeclaringClass$() !== a[0].getDeclaringClass$()) throw new java_lang_ClassCastException();
  return $fill(new java_util_EnumSet(), a);
};
java_util_EnumSet.copyOf$EnumSet = java_util_EnumSet.copyOf$Collection;

class java_security_SecureRandom extends java_util_Random {
  $init$$c$java_security_SecureRandom() { this.g = null; return this; }
  $next(bits) {
    const word = globalThis.crypto.getRandomValues(new Int32Array(1))[0];
    return bits === 32 ? word : word >>> (32 - bits);
  }
  nextBytes$byte_A(bytes) {
    // Web Crypto limits each request to 65536 bytes.
    for (let i = 0; i < bytes.length; i += 65536) globalThis.crypto.getRandomValues(bytes.subarray(i, i + 65536));
  }
  generateSeed$int(n) { const bytes = new Int8Array($len(n)); this.nextBytes$byte_A(bytes); return bytes; }
}
$iface(java_security_SecureRandom, "java.security.SecureRandom", []);

// ---- Decimal formatting. Keep the unscaled integer exact through rounding.
const java_math_RoundingMode = $enumOf("java.math.RoundingMode", ["UP", "DOWN", "CEILING", "FLOOR", "HALF_UP", "HALF_DOWN", "HALF_EVEN", "UNNECESSARY"]);
class java_math_BigDecimal extends java_lang_Number {
  constructor(n, scale) { super(); this.n = n; this.scale = scale; }
  $init$double$c$java_math_BigDecimal(x) {
    // Java's BigDecimal(double) keeps the exact binary value, not the shortest decimal string:
    // the double is sign * m * 2^e, and m * 2^e = m * 5^-e / 10^-e when e < 0.
    if (!Number.isFinite(x)) throw new java_lang_NumberFormatException().$msg("Infinite or NaN");
    const view = new DataView(new ArrayBuffer(8));
    view.setFloat64(0, x);
    const bits = view.getBigUint64(0), biased = Number((bits >> 52n) & 0x7ffn);
    let m = bits & ((1n << 52n) - 1n);
    m = biased === 0 ? m << 1n : m | (1n << 52n); // subnormals have no hidden bit
    let e = biased - 1075;
    if (m === 0n) { this.n = 0n; this.scale = 0; return this; } // +0.0 and -0.0 are both zero
    while ((m & 1n) === 0n) { m >>= 1n; e++; } // trailing zero bits only shrink the scale
    if (e >= 0) { this.n = m << BigInt(e); this.scale = 0; }
    else { this.n = m * 5n ** BigInt(-e); this.scale = -e; }
    if (bits >> 63n) this.n = -this.n;
    return this;
  }
  static valueOf$long(n) { return new java_math_BigDecimal(n, 0); }
  static valueOf$long$int(n, scale) { return new java_math_BigDecimal(n, scale); }
  static valueOf$double(x) {
    if (!Number.isFinite(x)) throw new java_lang_NumberFormatException();
    // Java chooses at least two significant digits for tiny subnormal doubles.
    const decimal = x && Math.abs(x) < 1e-322 && !x.toExponential().includes(".") ? x.toExponential(1).replace("e", "E") : $dstr(x);
    const [mantissa, exponent = 0] = decimal.split("E");
    return new java_math_BigDecimal(BigInt(mantissa.replace(".", "")), mantissa.length - mantissa.indexOf(".") - 1 - Number(exponent));
  }
  scale$() { return this.scale; }
  setScale$int(scale) { return this.setScale$int$RoundingMode(scale, java_math_RoundingMode._UNNECESSARY); }
  setScale$int$int(scale, mode) { return this.setScale$int$RoundingMode(scale, java_math_RoundingMode.values$()[mode]); }
  setScale$int$RoundingMode(scale, mode) {
    const delta = scale - this.scale;
    if (!mode) throw new java_lang_IllegalArgumentException();
    if (!delta || !this.n) return new java_math_BigDecimal(this.n, scale);
    const factor = 10n ** BigInt(Math.abs(delta));
    if (delta > 0) return new java_math_BigDecimal(this.n * factor, scale);
    const q = this.n / factor, sign = this.n < 0n ? -1n : 1n, twice = 2n * sign * (this.n % factor);
    if (!twice) return new java_math_BigDecimal(q, scale);
    const R = java_math_RoundingMode;
    if (mode === R._UNNECESSARY) throw new java_lang_ArithmeticException().$msg("Rounding necessary");
    const up = mode === R._UP || mode === R._CEILING && sign > 0n || mode === R._FLOOR && sign < 0n ||
      mode === R._HALF_UP && twice >= factor || mode === R._HALF_DOWN && twice > factor ||
      mode === R._HALF_EVEN && (twice > factor || twice === factor && q % 2n !== 0n);
    return new java_math_BigDecimal(up ? q + sign : q, scale);
  }
  stripTrailingZeros$() {
    let n = this.n, scale = this.scale;
    while (n && n % 10n === 0n) { n /= 10n; scale--; }
    return new java_math_BigDecimal(n, n ? scale : 0);
  }
  toPlainString$() {
    if (this.scale <= 0) return this.n ? String(this.n) + "0".repeat(-this.scale) : "0";
    const digits = String(this.n < 0n ? -this.n : this.n).padStart(this.scale + 1, "0");
    return (this.n < 0n ? "-" : "") + digits.slice(0, -this.scale) + "." + digits.slice(-this.scale);
  }
  toString$() {
    const digits = String(this.n).replace("-", ""), e = digits.length - 1 - this.scale;
    if (this.scale >= 0 && e >= -6) return this.toPlainString$();
    return (this.n < 0n ? "-" : "") + digits[0] + (digits.length > 1 ? "." + digits.slice(1) : "") + "E" + (e >= 0 ? "+" : "") + e;
  }
}
$iface(java_math_BigDecimal, "java.math.BigDecimal", []);

// ---- Character files and properties
java_nio_charset_StandardCharsets._ISO_8859_1 = {};
const $latin1 = java_nio_charset_StandardCharsets._ISO_8859_1;
function $decode(bytes, charset) {
  if (charset !== $latin1) return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  // TextDecoder's "latin1" is Windows-1252.
  return Array.from(bytes, b => String.fromCharCode(b & 255)).join("");
}
function $encode(text, charset) {
  if (charset !== $latin1) return $utf8(text);
  return Int8Array.from(text, c => c.charCodeAt(0) <= 255 ? c.charCodeAt(0) : 63);
}
class java_io_Reader extends java_lang_Object {
  $start(text) { this.text = text; this.pos = 0; return this; }
  $check() { if (this.text === null) throw new java_io_IOException().$msg("Stream closed"); }
  read$() { this.$check(); return this.pos < this.text.length ? this.text.charCodeAt(this.pos++) : -1; }
  read$char_A(a) { return this.read$char_A$int$int(a, 0, a.length); }
  read$char_A$int$int(a, off, len) {
    this.$check();
    const n = Math.min(len, this.text.length - this.pos);
    for (let i = 0; i < n; i++) a[off + i] = this.read$();
    return n || (len ? -1 : 0);
  }
  $remaining() { this.$check(); const s = this.text.slice(this.pos); this.pos = this.text.length; return s; }
  close$() { this.text = null; }
}
$iface(java_io_Reader, "java.io.Reader", [java_io_Closeable]);
class java_io_StringReader extends java_io_Reader {
  $init$String$c$java_io_StringReader(s) { return this.$start($nn(s)); }
}
$iface(java_io_StringReader, "java.io.StringReader", []);
class java_io_InputStreamReader extends java_io_Reader {
  $init$InputStream$c$java_io_InputStreamReader(s) { return this.$init$InputStream$Charset$c$java_io_InputStreamReader(s); }
  $init$InputStream$Charset$c$java_io_InputStreamReader(s, cs) {
    this.stream = s;
    const bytes = s.readAllBytes$();
    return this.$start(cs === $latin1 ? $decode(bytes, cs) : new TextDecoder().decode(bytes));
  }
  close$() { super.close$(); this.stream.close$(); }
}
$iface(java_io_InputStreamReader, "java.io.InputStreamReader", []);
class java_io_BufferedReader extends java_io_Reader {
  $init$Reader$c$java_io_BufferedReader(r) { this.source = r; return this.$start(r.$remaining()); }
  readLine$() {
    this.$check();
    if (this.pos === this.text.length) return null;
    const start = this.pos;
    while (this.pos < this.text.length && !"\r\n".includes(this.text[this.pos])) this.pos++;
    const line = this.text.slice(start, this.pos);
    if (this.text[this.pos] === "\r") this.pos++;
    if (this.text[this.pos] === "\n") this.pos++;
    return line;
  }
  close$() { super.close$(); this.source?.close$(); }
}
$iface(java_io_BufferedReader, "java.io.BufferedReader", []);
class java_io_Writer extends java_lang_Object {
  text = "";
  write$String(s) { if (this.closed) throw new java_io_IOException().$msg("Stream closed"); this.text += $nn(s); }
  write$String$int$int(s, off, len) { this.write$String(s.slice(off, off + len)); }
  write$int(c) { this.write$String(String.fromCharCode(c)); }
  write$char_A(a) { this.write$char_A$int$int(a, 0, a.length); }
  write$char_A$int$int(a, off, len) { this.write$String(Array.from(a.slice(off, off + len), c => String.fromCharCode(c)).join("")); }
  flush$() {}
  close$() {}
}
$iface(java_io_Writer, "java.io.Writer", [java_io_Closeable]);
class java_io_StringWriter extends java_io_Writer {
  $init$$c$java_io_StringWriter() { return this; }
  toString$() { return this.text; }
}
$iface(java_io_StringWriter, "java.io.StringWriter", []);
class java_io_BufferedWriter extends java_io_Writer {
  $init$Writer$c$java_io_BufferedWriter(w) { this.sink = w; return this; }
  newLine$() { this.write$String("\n"); }
  flush$() {
    if (this.closed) throw new java_io_IOException().$msg("Stream closed");
    if (this.sink) { this.sink.write$String(this.text); this.sink.flush$(); }
    else {
      const bytes = $encode(this.text, this.cs), old = $files().get(this.path);
      const start = this.append ? old.length : this.pos;
      const out = new Int8Array(Math.max(start + bytes.length, old.length));
      out.set(old); out.set(bytes, start); this.pos = start + bytes.length;
      $writeFile(this.path, out);
    }
    this.text = "";
  }
  close$() { if (!this.closed) { this.flush$(); this.sink?.close$(); this.closed = true; } }
}
$iface(java_io_BufferedWriter, "java.io.BufferedWriter", []);
java_nio_file_Files.newBufferedReader$Path = p => java_nio_file_Files.newBufferedReader$Path$Charset(p, java_nio_charset_StandardCharsets._UTF_8);
java_nio_file_Files.newBufferedReader$Path$Charset = (p, cs) => {
  const bytes = $readFile(p.s);
  try { return new java_io_BufferedReader().$start($decode(bytes, cs)); }
  catch { throw new java_io_IOException().$msg("Invalid encoding"); }
};
java_nio_file_Files.newBufferedWriter$Path$OpenOption_A = (p, opts) => java_nio_file_Files.newBufferedWriter$Path$Charset$OpenOption_A(p, java_nio_charset_StandardCharsets._UTF_8, opts);
java_nio_file_Files.newBufferedWriter$Path$Charset$OpenOption_A = (p, cs, opts) => {
  const O = java_nio_file_StandardOpenOption, path = $norm(p.s), exists = $files().has(path);
  const append = opts.includes(O._APPEND), truncate = !opts.length || opts.includes(O._TRUNCATE_EXISTING);
  if (append && truncate || opts.includes(O._READ)) throw new java_lang_IllegalArgumentException();
  if (exists && opts.includes(O._CREATE_NEW)) throw new java_nio_file_FileAlreadyExistsException().$msg(p.s);
  if (!exists && opts.length && !opts.includes(O._CREATE) && !opts.includes(O._CREATE_NEW)) throw new java_nio_file_NoSuchFileException().$msg(p.s);
  if (!exists || truncate) $writeFile(path, new Int8Array());
  return Object.assign(new java_io_BufferedWriter(), { path, cs, append, pos: 0 });
};

function $unescapeProperty(s) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|.)/gs, (_, c) => {
    if (c === "u") throw new java_lang_IllegalArgumentException().$msg("Malformed \\uxxxx encoding.");
    if (c.length > 1) return String.fromCharCode(parseInt(c.slice(1), 16));
    return ({ t: "\t", r: "\r", n: "\n", f: "\f" })[c] ?? c;
  });
}
function $escapeProperty(s, key, ascii) {
  return s.replace(/[\s\S]/g, (c, i) => {
    if ("\\#!=:".includes(c) || c === " " && (key || !i)) return "\\" + c;
    if ("\t\r\n\f".includes(c)) return "\\" + "trnf"["\t\r\n\f".indexOf(c)];
    if (ascii && (c < " " || c > "~")) return "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase();
    return c;
  });
}
class java_util_Properties extends java_util_HashMap {
  $init$$c$java_util_Properties() { return this; }
  $init$int$c$java_util_Properties() { return this; }
  $init$Properties$c$java_util_Properties(defaults) { this.defaults = defaults; return this; }
  setProperty$String$String(k, v) { return this.put$Object$Object($nn(k), $nn(v)); }
  getProperty$String(k) { return this.getProperty$String$String(k, null); }
  getProperty$String$String(k, d) {
    const v = this.get$Object($nn(k));
    return typeof v === "string" ? v : this.defaults?.getProperty$String(k) ?? d;
  }
  stringPropertyNames$() {
    const keys = this.defaults?.stringPropertyNames$() ?? new java_util_HashSet();
    for (const [k, e] of this.m) if (typeof k === "string" && typeof e.v === "string") keys.add$Object(k);
    return keys;
  }
  load$Reader(r) { this.$load(r.$remaining()); }
  load$InputStream(s) { this.$load($decode(s.readAllBytes$(), $latin1)); }
  $load(text) {
    const lines = text.split(/\r\n?|\n/);
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].replace(/^[ \t\f]+/, "");
      if (!line || /^[#!]/.test(line)) continue;
      while (line.endsWith("\\")) {
        let j = line.length;
        while (line[j - 1] === "\\") j--;
        if ((line.length - j) % 2 === 0) break;
        line = line.slice(0, -1) + (lines[++i] ?? "").replace(/^[ \t\f]+/, "");
      }
      let k = 0;
      while (k < line.length && !" \t\f=:".includes(line[k])) k += line[k] === "\\" ? 2 : 1;
      const value = line.slice(k).replace(/^[ \t\f]*[=:]?[ \t\f]*/, "");
      this.setProperty$String$String($unescapeProperty(line.slice(0, k)), $unescapeProperty(value));
    }
  }
  $store(comment, ascii) {
    let s = comment == null ? "" : "#" + comment.replace(/\r\n?|\n/g, "\n#").replace(/[^\x00-\xff]/g, c => $escapeProperty(c, false, true)) + "\n";
    s += "#" + new Date().toString() + "\n";
    for (const k of [...this.m.keys()].sort()) {
      const v = this.get$Object(k);
      if (typeof k !== "string" || typeof v !== "string") throw new java_lang_ClassCastException();
      s += $escapeProperty(k, true, ascii) + "=" + $escapeProperty(v, false, ascii) + "\n";
    }
    return s;
  }
  store$Writer$String(w, comment) { w.write$String(this.$store(comment, false)); w.flush$(); }
  store$OutputStream$String(s, comment) { s.write$byte_A($encode(this.$store(comment, true), $latin1)); s.flush$(); }
}
$iface(java_util_Properties, "java.util.Properties", []);
let $props;
java_lang_System.getProperties$ = () => $props;
java_lang_System.setProperties$Properties = p => {
  $props = p ?? new java_util_Properties();
  if (!p) for (const [k, v] of Object.entries($initialProperties)) $props.setProperty$String$String(k, v);
};
java_lang_System.setProperties$Properties(null);

// ---- Property resource bundles
class java_util_Locale extends java_lang_Object {
  constructor(language = "", country = "", variant = "") { super(); this.$init$String$String$String$c$java_util_Locale(language, country, variant); }
  $init$String$c$java_util_Locale(l) { return this.$init$String$String$String$c$java_util_Locale(l, "", ""); }
  $init$String$String$c$java_util_Locale(l, c) { return this.$init$String$String$String$c$java_util_Locale(l, c, ""); }
  $init$String$String$String$c$java_util_Locale(l, c, v) { this.language = l.toLowerCase(); this.country = c.toUpperCase(); this.variant = v; return this; }
  static of$String(l) { return new java_util_Locale(l); }
  static of$String$String(l, c) { return new java_util_Locale(l, c); }
  static of$String$String$String(l, c, v) { return new java_util_Locale(l, c, v); }
  static forLanguageTag$String(s) { return new java_util_Locale(...s.split("-")); }
  static getDefault$() { return this.current ??= new java_util_Locale($props.getProperty$String("user.language") ?? "en", $props.getProperty$String("user.country") ?? ""); }
  static setDefault$Locale(l) { this.current = $nn(l); }
  getLanguage$() { return this.language; }
  getCountry$() { return this.country; }
  toString$() { return this.language + (this.country || this.variant ? "_" + this.country : "") + (this.variant ? "_" + this.variant : ""); }
  toLanguageTag$() { return this.toString$().replaceAll("_", "-") || "und"; }
  equals$Object(o) { return o instanceof java_util_Locale && this.toString$() === o.toString$(); }
  hashCode$() { return this.toString$().hashCode$(); }
}
$iface(java_util_Locale, "java.util.Locale", []);
for (const [k, tag] of Object.entries({ ROOT: "", ENGLISH: "en", GERMAN: "de", FRENCH: "fr", GERMANY: "de-DE", FRANCE: "fr-FR", US: "en-US", UK: "en-GB" }))
  java_util_Locale["_" + k] = java_util_Locale.forLanguageTag$String(tag);
const java_util_MissingResourceException = $ex("java.util.MissingResourceException", java_lang_RuntimeException);
class java_util_ResourceBundle extends java_lang_Object {
  static getBundle$String(name) { return this.getBundle$String$Locale(name, java_util_Locale.getDefault$()); }
  static getBundle$String$Locale(name, locale) { return this.getBundle$String$Locale$ClassLoader(name, locale, $loader); }
  static getBundle$String$Locale$ClassLoader(name, locale, loader) {
    const base = name.replaceAll(".", "/");
    function load(l, parent) {
      const suffix = l.toString$();
      const stream = loader.getResourceAsStream$String(base + (suffix ? "_" + suffix : "") + ".properties");
      if (!stream) return parent;
      const b = new java_util_PropertyResourceBundle().$init$InputStream$c$java_util_PropertyResourceBundle(stream);
      return Object.assign(b, { name, locale: l, parent });
    }
    const root = load(java_util_Locale._ROOT, null);
    for (const l of [locale, java_util_Locale.getDefault$()]) {
      if (!l.toString$() && root) return root;
      let b = root;
      if (l.language) b = load(new java_util_Locale(l.language), b);
      if (l.country) b = load(new java_util_Locale(l.language, l.country), b);
      if (l.variant) b = load(l, b);
      if (b !== root) return b;
    }
    if (root) return root;
    throw new java_util_MissingResourceException().$msg("Can't find bundle for base name " + name + ", locale " + locale.toString$());
  }
  getLocale$() { return this.locale ?? null; }
  getBaseBundleName$() { return this.name ?? null; }
  containsKey$String(k) { return this.props.containsKey$Object($nn(k)) || !!this.parent?.containsKey$String(k); }
  getObject$String(k) { return this.getString$String(k); }
  getString$String(k) {
    const v = this.props.getProperty$String(k) ?? this.parent?.getString$String(k);
    if (v == null) throw new java_util_MissingResourceException().$msg("Missing resource " + k);
    return v;
  }
  keySet$() { const keys = this.props.stringPropertyNames$(); if (this.parent) keys.addAll$Collection(this.parent.keySet$()); return keys; }
  getKeys$() {
    const it = this.keySet$().iterator$();
    return { hasMoreElements$: () => it.hasNext$(), nextElement$: () => it.next$() };
  }
}
$iface(java_util_ResourceBundle, "java.util.ResourceBundle", []);
class java_util_PropertyResourceBundle extends java_util_ResourceBundle {
  props = new java_util_Properties();
  $init$Reader$c$java_util_PropertyResourceBundle(r) { this.props.load$Reader(r); return this; }
  $init$InputStream$c$java_util_PropertyResourceBundle(stream) {
    const bytes = stream.readAllBytes$();
    let text;
    try { text = $decode(bytes); } catch { text = $decode(bytes, $latin1); }
    this.props.$load(text);
    return this;
  }
}
$iface(java_util_PropertyResourceBundle, "java.util.PropertyResourceBundle", []);

// ---- Text clipboard. The host can keep a synchronous snapshot from browser paste events.
const java_awt_datatransfer_Transferable = $I("java.awt.datatransfer.Transferable");
const java_awt_datatransfer_ClipboardOwner = $I("java.awt.datatransfer.ClipboardOwner");
const java_awt_datatransfer_UnsupportedFlavorException = $ex("java.awt.datatransfer.UnsupportedFlavorException", java_lang_Exception);
const java_awt_HeadlessException = $ex("java.awt.HeadlessException", java_lang_UnsupportedOperationException);
class java_awt_datatransfer_DataFlavor extends java_lang_Object {}
$iface(java_awt_datatransfer_DataFlavor, "java.awt.datatransfer.DataFlavor", []);
const $stringFlavor = java_awt_datatransfer_DataFlavor._stringFlavor = new java_awt_datatransfer_DataFlavor();
class java_awt_datatransfer_StringSelection extends java_lang_Object {
  $init$String$c$java_awt_datatransfer_StringSelection(s) { this.text = s; return this; }
  getTransferDataFlavors$() { return [$stringFlavor]; }
  isDataFlavorSupported$DataFlavor(f) { return f === $stringFlavor; }
  getTransferData$DataFlavor(f) { if (f !== $stringFlavor) throw new java_awt_datatransfer_UnsupportedFlavorException(); return this.text; }
  lostOwnership$Clipboard$Transferable() {}
}
$iface(java_awt_datatransfer_StringSelection, "java.awt.datatransfer.StringSelection", [java_awt_datatransfer_Transferable, java_awt_datatransfer_ClipboardOwner]);
class java_awt_datatransfer_Clipboard extends java_lang_Object {
  $init$String$c$java_awt_datatransfer_Clipboard(name) { this.name = name; return this; }
  getName$() { return this.name; }
  setContents$Transferable$ClipboardOwner(data, owner) {
    const old = this.data, previous = this.owner;
    this.data = data; this.owner = owner;
    if (previous && previous !== owner) previous.lostOwnership$Clipboard$Transferable(this, old);
    if (this === $systemClipboard && data?.isDataFlavorSupported$DataFlavor($stringFlavor)) {
      const text = data.getTransferData$DataFlavor($stringFlavor);
      if ($N.clipboard) $N.clipboard.write(text);
      else globalThis.navigator?.clipboard?.writeText?.(text).catch(() => {});
    }
  }
  getContents$Object() {
    const text = this === $systemClipboard ? $N.clipboard?.read() : undefined;
    return text == null ? this.data ?? null : new java_awt_datatransfer_StringSelection().$init$String$c$java_awt_datatransfer_StringSelection(text);
  }
  getData$DataFlavor(f) {
    const data = this.getContents$Object(null);
    if (!data) throw new java_awt_datatransfer_UnsupportedFlavorException();
    return data.getTransferData$DataFlavor(f);
  }
  isDataFlavorAvailable$DataFlavor(f) { return !!this.getContents$Object(null)?.isDataFlavorSupported$DataFlavor(f); }
  getAvailableDataFlavors$() { return this.getContents$Object(null)?.getTransferDataFlavors$() ?? []; }
}
$iface(java_awt_datatransfer_Clipboard, "java.awt.datatransfer.Clipboard", []);
class java_awt_Toolkit extends java_lang_Object {
  static getDefaultToolkit$() { return $toolkit; }
  getSystemClipboard$() { return $systemClipboard; }
}
$iface(java_awt_Toolkit, "java.awt.Toolkit", []);
const $toolkit = new java_awt_Toolkit(), $systemClipboard = new java_awt_datatransfer_Clipboard().$init$String$c$java_awt_datatransfer_Clipboard("System");
