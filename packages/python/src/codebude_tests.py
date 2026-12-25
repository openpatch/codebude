"""Runs tests: functions test_…() and unittest.TestCase classes, one after the other."""
import ast
import importlib.util
import inspect
import json
import os
import sys
import unittest

import _codebude
import codebude_run

SIGNS = {ast.Eq: "==", ast.NotEq: "!=", ast.Lt: "<", ast.LtE: "<=", ast.Gt: ">", ast.GtE: ">=", ast.In: "in", ast.NotIn: "not in", ast.Is: "is", ast.IsNot: "is not"}
is_german = False


def say(source, sign, left, right):
    """What `assert a == b` says when it fails."""
    a, b = codebude_run.look(left), codebude_run.look(right)
    if sign in ("==", "is"):
        return f"{source} ergibt {a}, erwartet ist {b}" if is_german else f"{source} gives {a}, expected {b}"
    return f"{source} ergibt {a}, das ist nicht {sign} {b}" if is_german else f"{source} gives {a}, which is not {sign} {b}"


class Asserts(ast.NodeTransformer):
    def visit_Assert(self, node):
        t = node.test
        if node.msg or not isinstance(t, ast.Compare) or len(t.ops) != 1:
            return node
        left = ast.NamedExpr(ast.Name("_codebude_a", ast.Store()), t.left)
        right = ast.NamedExpr(ast.Name("_codebude_b", ast.Store()), t.comparators[0])
        new = ast.Assert(ast.Compare(left, t.ops, [right]), ast.Call(ast.Name("_codebude_say", ast.Load()), [
            ast.Constant(ast.unparse(t.left)), ast.Constant(SIGNS[type(t.ops[0])]), ast.Name("_codebude_a", ast.Load()), ast.Name("_codebude_b", ast.Load())], []))
        return ast.fix_missing_locations(ast.copy_location(new, node))


def load(path):
    full = codebude_run.HERE + path
    folder, name = os.path.split(full)
    if folder not in sys.path:
        sys.path.insert(0, folder)
    name = name[:-3]
    module = importlib.util.module_from_spec(importlib.util.spec_from_file_location(name, full))
    module.__dict__["_codebude_say"] = say
    sys.modules[name] = module
    with open(full, encoding="utf-8") as f:
        tree = Asserts().visit(ast.parse(f.read(), full))
    exec(compile(tree, full, "exec", dont_inherit=True), module.__dict__)
    return module


def tell(suite, test, error):
    found = codebude_run.describe(error) if error else None
    if found and isinstance(error, AssertionError):
        found["message"], found["isAssertion"] = str(error) or ("Die Bedingung stimmt nicht." if is_german else "The condition is not true."), True
    _codebude.tested(json.dumps({"suite": suite, "test": test, "ok": not error, "error": found}))


def run(suites, german):
    global is_german
    is_german = german
    loaded, broken = {}, {}
    for suite in suites:
        path = suite["file"]
        if path not in loaded and path not in broken:
            try:
                loaded[path] = load(path)
            except BaseException as e:
                broken[path] = e
        for test in suite["tests"]:
            error = broken.get(path)
            if not error:
                try:
                    one(loaded[path], suite, test)
                except BaseException as e:
                    error = e
            tell(suite["name"], test, error)


def one(module, suite, test):
    if not suite["class"]:
        f = getattr(module, test)
        if inspect.signature(f).parameters:
            raise TypeError(f"{test}() needs arguments")
        return f()
    kind = getattr(module, suite["class"])
    if not issubclass(kind, unittest.TestCase):
        o = kind()
        getattr(o, "setup_method", lambda: None)()
        return getattr(o, test)()
    case, result = kind(test), unittest.TestResult()
    errors = []
    result.addError = result.addFailure = lambda t, info: errors.append(info[1])
    result.addSubTest = lambda t, s, info: info and errors.append(info[1])
    case.run(result)
    if errors:
        raise errors[0]
