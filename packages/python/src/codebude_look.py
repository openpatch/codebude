"""Looks at programs without running them: mistakes, classes, completion, descriptions."""
import ast
import builtins
import difflib
import importlib.util
import io
import json
import keyword
import os
import sys
import tokenize

ROOT = "/project"


def imports_of(tree):
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                yield a.name, node
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            yield node.module, node


def lines_of(code):
    lines = {n for _, _, n in code.co_lines() if n}
    for c in code.co_consts:
        if hasattr(c, "co_lines"):
            lines |= lines_of(c)
    return lines


def column(text, line, offset):
    """Python counts bytes, the editor characters."""
    lines = text.split("\n")
    return len(lines[line - 1].encode()[:offset].decode(errors="ignore")) + 1 if 0 < line <= len(lines) else 1


def check(request):
    """`files`: the Python files. `modules`: what can be imported besides the standard library."""
    data = json.loads(request)
    files, modules = data["files"], set(data["modules"])
    own = {p[:-3].split("/")[-1] for p in files} | {part for p in files for part in p.split("/")[:-1]}
    messages, classes, uses, lines, broken = [], [], set(), {}, False
    for path, text in files.items():
        try:
            tree = ast.parse(text, path)
            code = compile(tree, path, "exec", dont_inherit=True)
        except SyntaxError as e:
            broken = True
            line = e.lineno or 1
            messages.append({"kind": "syntax", "type": type(e).__name__, "file": path, "line": line, "column": max(1, e.offset or 1), "text": e.msg or "invalid syntax"})
            continue
        except (ValueError, RecursionError) as e:
            broken = True
            messages.append({"kind": "syntax", "type": "SyntaxError", "file": path, "line": 1, "column": 1, "text": str(e)})
            continue
        lines[path] = sorted(lines_of(code))
        for name, node in imports_of(tree):
            top = name.split(".")[0]
            uses.add(top)
            if top in own or top in modules or top in sys.stdlib_module_names and exists(top):
                continue
            close = difflib.get_close_matches(top, sorted(own | modules | set(sys.stdlib_module_names)), 1, 0.75)
            messages.append({"kind": "module", "file": path, "line": node.lineno, "column": column(text, node.lineno, node.col_offset), "text": f"No module named '{top}'", "name": top, "close": close[0] if close and exists_or(close[0], own, modules) else None})
        messages += names(path, text, tree)
        classes += classes_of(path, tree)
    link(classes)
    return json.dumps({"ok": not broken, "messages": messages, "classes": classes, "uses": sorted(uses), "lines": lines})


def exists(name):
    try:
        return importlib.util.find_spec(name) is not None
    except (ImportError, ValueError):
        return False


def exists_or(name, own, modules):
    return name in own or name in modules or exists(name)


def names(path, text, tree):
    """Names that nothing has, found by pyflakes."""
    try:
        from pyflakes import checker, messages
    except ImportError:
        return []
    found = []
    for m in checker.Checker(tree, path).messages:
        if not isinstance(m, (messages.UndefinedName, messages.UndefinedLocal)):
            continue
        name = m.message_args[0]
        known = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)} | {n.name for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.ClassDef))}
        known |= {a.arg for a in ast.walk(tree) if isinstance(a, ast.arg)} | {(a.asname or a.name).split(".")[0] for n in ast.walk(tree) if isinstance(n, (ast.Import, ast.ImportFrom)) for a in n.names}
        known |= {n for n in dir(builtins) if n[0].islower()}
        same = [n for n in known if n.lower() == name.lower() and n != name]
        close = same or difflib.get_close_matches(name, sorted(known - {name}), 1, 0.7)
        found.append({"kind": "local" if isinstance(m, messages.UndefinedLocal) else "name", "file": path, "line": m.lineno, "column": column(text, m.lineno, m.col), "text": str(m.message % m.message_args), "name": name,
                      "close": close[0] if close else None, "module": name if name in sys.stdlib_module_names and exists(name) else None})
    return found


# ---- classes for the diagram, as javac describes those of Java

def written(node):
    return ast.unparse(node) if node else ""


def guess(value, params):
    if isinstance(value, ast.Constant):
        return "" if value.value is None else type(value.value).__name__
    if isinstance(value, ast.JoinedStr):
        return "str"
    for kind, name in ((ast.List, "list"), (ast.ListComp, "list"), (ast.Dict, "dict"), (ast.DictComp, "dict"), (ast.Set, "set"), (ast.Tuple, "tuple"), (ast.Compare, "bool")):
        if isinstance(value, kind):
            return name
    if isinstance(value, ast.Name):
        return params.get(value.id, "")
    if isinstance(value, ast.Call):
        f = value.func
        name = f.id if isinstance(f, ast.Name) else f.attr if isinstance(f, ast.Attribute) else ""
        return name if name[:1].isupper() or name in ("int", "float", "str", "bool", "list", "dict", "set", "tuple") else ""
    return ""


def sight(name):
    return "-" if name.startswith("__") and not name.endswith("__") else "#" if name.startswith("_") and not name.endswith("__") else "+"


def classes_of(path, tree):
    found = []

    def visit(body, outer):
        for node in body:
            if not isinstance(node, ast.ClassDef):
                continue
            bases = [written(b).split("[")[0] for b in node.bases]
            short = [b.split(".")[-1] for b in bases]
            is_enum = any(b in ("Enum", "IntEnum", "StrEnum", "Flag", "IntFlag") for b in short)
            decorators = [written(d).split("(")[0].split(".")[-1] for d in node.decorator_list]
            attributes, methods, constants = {}, [], []

            def attribute(name, kind, static=False):
                old = attributes.get(name)
                if not old:
                    attributes[name] = {"visibility": sight(name), "name": name, "type": kind, "static": static}
                elif kind and not old["type"]:
                    old["type"] = kind

            for part in node.body:
                if isinstance(part, ast.AnnAssign) and isinstance(part.target, ast.Name):
                    kind = written(part.annotation)
                    attribute(part.target.id, kind.removeprefix("ClassVar[").removesuffix("]") if kind.startswith("ClassVar[") else kind, "dataclass" not in decorators or kind.startswith("ClassVar"))
                elif isinstance(part, ast.Assign):
                    for t in part.targets:
                        if isinstance(t, ast.Name):
                            constants.append(t.id) if is_enum else attribute(t.id, guess(part.value, {}), True)
                elif isinstance(part, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    marks = [written(d).split("(")[0].split(".")[-1] for d in part.decorator_list]
                    params = [*part.args.posonlyargs, *part.args.args]
                    me = None if "staticmethod" in marks or not params else params.pop(0).arg
                    params += part.args.kwonlyargs
                    types = {a.arg: written(a.annotation) for a in params}
                    if "property" in marks:
                        attribute(part.name, written(part.returns))
                    elif "setter" not in marks:
                        methods.append({"visibility": sight(part.name), "name": part.name, "parameters": [{"name": a.arg, "type": types[a.arg]} for a in params],
                                        "type": written(part.returns) if part.name != "__init__" else None, "static": "staticmethod" in marks or "classmethod" in marks, "abstract": "abstractmethod" in marks})
                    for n in ast.walk(part):
                        targets = n.targets if isinstance(n, ast.Assign) else [n.target] if isinstance(n, (ast.AnnAssign, ast.AugAssign)) else []
                        for t in targets:
                            for one in t.elts if isinstance(t, ast.Tuple) else [t]:
                                if me and isinstance(one, ast.Attribute) and isinstance(one.value, ast.Name) and one.value.id == me and "classmethod" not in marks:
                                    attribute(one.attr, written(n.annotation) if isinstance(n, ast.AnnAssign) else guess(n.value, types) if isinstance(n, ast.Assign) and one is t else "")
            name = outer + node.name
            found.append({"name": name, "simpleName": node.name, "kind": "enum" if is_enum else "interface" if "Protocol" in short else "class", "abstract": any(m["abstract"] for m in methods),
                          "superclass": next((s for s in short if s not in ("object", "ABC", "Protocol", "Generic")), None), "interfaces": [s for s in short if s not in ("object", "ABC", "Protocol", "Generic")][1:],
                          "constants": constants, "attributes": list(attributes.values()), "methods": methods, "file": path, "line": node.lineno})
            visit(node.body, name + ".")
    visit(tree.body, "")
    return found


def link(classes):
    """list[Dog] and list["Dog"] are several dogs."""
    own = {c["simpleName"] for c in classes}
    for c in classes:
        for a in c["attributes"]:
            try:
                tree = ast.parse(a["type"] or "None", mode="eval")
            except SyntaxError:
                continue
            inside = {n.id if isinstance(n, ast.Name) else n.value for n in ast.walk(tree) if isinstance(n, ast.Name) or isinstance(n, ast.Constant) and isinstance(n.value, str)}
            others = [n for n in inside if n in own]
            if others:
                a["target"], a["many"] = others[0], isinstance(tree.body, ast.Subscript) and written(tree.body.value) not in ("Optional", "typing.Optional")


# ---- with jedi

last = []


def script(file):
    import jedi
    jedi.settings.case_insensitive_completion = True
    path = os.path.join(ROOT, file)
    with open(path, encoding="utf-8") as f:
        text = f.read()
    folder = os.path.dirname(path)
    return jedi.Script(text, path=path, project=jedi.Project(ROOT, sys_path=[folder, ROOT, *[p for p in sys.path if p]])), text


def place(text, position):
    before = text[:position].split("\n")
    return len(before), len(before[-1])


def position_of(text, line, col):
    return sum(len(l) + 1 for l in text.split("\n")[:line - 1]) + col


def complete(file, position):
    global last
    s, text = script(file)
    line, col = place(text, position)
    here = text.split("\n")[line - 1][:col]
    start = len(here)
    while start and (here[start - 1].isalnum() or here[start - 1] == "_"):
        start -= 1
    if start == len(here) and not here.endswith("."):
        return "null"
    prefix, items = here[start:], []
    last = []
    for c in s.complete(line, col):
        if c.name.startswith("_") and not prefix.startswith("_") or not c.name.lower().startswith(prefix.lower()):
            continue
        last.append(c)
        detail = ""
        if c.type == "function" and len(items) < 60:
            try:
                signature = c.get_signatures()
                if signature:
                    detail = "(" + ", ".join(p.name + ("=" if "=" in p.description else "") for p in signature[0].params if p.name not in ("self", "/", "*")) + ")"
            except Exception:
                pass
        items.append({"label": c.name, "type": c.type, "detail": detail})
        if len(items) >= 200:
            break
    return json.dumps({"from": position - len(prefix), "items": items})


def info(index):
    try:
        return last[index].docstring()[:1500]
    except Exception:
        return ""


def describe(file, position):
    s, text = script(file)
    line, col = place(text, position)
    found = s.help(line, col)
    if not found:
        return "null"
    name = found[0]
    start, end = position, position
    while start and (text[start - 1].isalnum() or text[start - 1] == "_"):
        start -= 1
    while end < len(text) and (text[end].isalnum() or text[end] == "_"):
        end += 1
    if start == end:
        return "null"
    out = {"from": start, "name": text[start:end], "text": name.docstring()[:1200], "description": name.description if name.type != "module" else ""}
    for d in s.goto(line, col, follow_imports=True):
        path = str(d.module_path or "")
        if path.startswith(ROOT + "/") and d.line:
            out |= {"file": path[len(ROOT) + 1:], "line": d.line, "column": d.column + 1}
            break
    return json.dumps(out)


KINDS = {"class": "class", "function": "method", "param": "variable", "statement": "variable", "instance": "variable"}


def usages(files, file, position):
    s, text = script(file)
    line, col = place(text, position)
    files = json.loads(files)
    found = s.get_references(line, col, include_builtins=False)
    if not found:
        return "null"
    places = {}
    for d in found:
        path = str(d.module_path or "")
        path = path[len(ROOT) + 1:] if path.startswith(ROOT + "/") else ""
        if path not in files:
            return json.dumps({"problem": "library"})
        places.setdefault(path, set()).add(position_of(files[path], d.line, d.column))
    first = next((d for d in found if d.is_definition()), found[0])
    if first.type not in KINDS:
        return json.dumps({"problem": "library"})
    kind = "field" if first.type == "statement" and files[file][max(0, min(places.get(file, {0})) - 1):][:1] == "." else KINDS[first.type]
    order = [file, *[p for p in files if p != file]]
    return json.dumps({"name": found[0].name, "kind": kind, "places": {p: sorted(places[p]) for p in order if p in places}})


def is_name(text):
    return text.isidentifier() and not keyword.iskeyword(text)
