"""Table-driven tests for every ClaimCheck analyzer (FR-CC-2, NFR-13).

Each case: a file, the (skill, rule, level) triples that must fire, and ones that must not.
"""

import textwrap

import pytest

from app.analyzers.base import EvidenceType, SourceFile
from app.analyzers.documents import find_mention
from app.analyzers.registry import analyze_file, analyze_repo, iter_source_files


def fired(path: str, code: str) -> set[tuple[str, str, int]]:
    return {(m.skill, m.rule_id, m.level) for m in analyze_file(SourceFile(path, textwrap.dedent(code)))}


CASES = [
    # ---------------- Java and Spring Boot ----------------
    ("plain java class", "src/Main.java", """
        public class Main { public static void main(String[] a) { System.out.println(1); } }
     """, {("java", "JAVA-CLASS", 2)}, {("java", "JAVA-LAMBDA", 3), ("oop", "OOP-INHERITANCE", 2)}),
    ("java generics, lambdas, inheritance", "src/Repo.java", """
        public abstract class Repo<T> extends Base implements Store {
            java.util.List<T> all() { return items.stream().filter(x -> x != null).toList(); }
        }
     """, {("java", "JAVA-GENERICS", 3), ("java", "JAVA-LAMBDA", 3), ("oop", "OOP-INHERITANCE", 2),
           ("oop", "OOP-ABSTRACT-CLASS", 3)}, set()),
    ("java interface", "src/Shape.java", "interface Shape { double area(); }",
     {("oop", "OOP-INTERFACE", 3)}, set()),
    ("spring controller with validation", "src/OrderController.java", """
        @RestController
        @RequestMapping("/orders")
        class OrderController {
            @PostMapping
            Order create(@Valid @RequestBody OrderRequest r) { return service.create(r); }
        }
     """, {("spring-boot", "SPRING-CONTROLLER", 2), ("rest-api", "REST-ENDPOINT", 2),
           ("rest-api", "REST-VALIDATED-INPUT", 3)}, set()),
    ("valid outside a controller does not count", "src/Form.java", """
        class Form { void check(@Valid Thing t) {} }
     """, set(), {("rest-api", "REST-VALIDATED-INPUT", 3)}),
    ("spring service with transactions", "src/OrderService.java", """
        @Service
        class OrderService {
            @Transactional
            public void place(Order o) { repo.save(o); }
        }
     """, {("spring-boot", "SPRING-BEAN", 2), ("spring-boot", "SPRING-TRANSACTIONAL", 3),
           ("transactions", "TX-ANNOTATION", 3)}, set()),
    ("spring error handling", "src/Errors.java", """
        @RestControllerAdvice
        class Errors { @ExceptionHandler(Exception.class) Object handle(Exception e) { return null; } }
     """, {("spring-boot", "SPRING-ERROR-HANDLING", 3)}, set()),
    ("jpa entity and relationship", "src/Order.java", """
        @Entity
        class Order { @ManyToOne Customer customer; }
     """, {("jpa-hibernate", "JPA-ENTITY", 2), ("jpa-hibernate", "JPA-RELATIONSHIP", 3)}, set()),
    ("jpa custom query", "src/OrderRepository.java", """
        interface OrderRepository { @Query("select o from Order o") java.util.List<Order> all(); }
     """, {("jpa-hibernate", "JPA-CUSTOM-QUERY", 3)}, set()),
    ("spring security", "src/SecurityConfig.java", """
        @EnableWebSecurity
        class SecurityConfig {
            @Bean SecurityFilterChain chain(HttpSecurity http) throws Exception { return http.build(); }
            @PreAuthorize("hasRole('ADMIN')") void admin() {}
        }
     """, {("spring-security", "SECURITY-CONFIG", 2), ("spring-security", "SECURITY-FILTER-CHAIN", 3),
           ("spring-security", "SECURITY-METHOD-RULE", 3)}, set()),
    ("junit tests", "src/test/CalcTest.java", """
        class CalcTest {
            @Test void adds() {}
            @ParameterizedTest @CsvSource({"1,2"}) void table(int a, int b) {}
        }
     """, {("junit", "JUNIT-TEST", 2), ("unit-testing", "UNIT-TEST", 2), ("junit", "JUNIT-PARAMETERIZED", 3),
           ("unit-testing", "UNIT-TEST-TABLE", 3)}, set()),
    ("java recursion", "src/Fact.java", """
        class Fact { int f(int n) { return n <= 1 ? 1 : n * f(n - 1); } }
     """, {("recursion", "RECURSIVE-METHOD", 2)}, set()),
    ("calling another object's method of the same name is not recursion", "src/Wrap.java", """
        class Wrap { int size() { return list.size(); } }
     """, set(), {("recursion", "RECURSIVE-METHOD", 2)}),
    ("java concurrency", "src/Jobs.java", """
        import java.util.concurrent.ExecutorService;
        class Jobs { void go() { synchronized (this) { new Thread(() -> {}).start(); } } }
     """, {("concurrency", "JAVA-CONCURRENT-API", 3), ("concurrency", "JAVA-SYNCHRONIZED", 2),
           ("concurrency", "JAVA-THREAD", 2)}, set()),
    # ---------------- Python ----------------
    ("python function", "app/util.py", "def add(a, b):\n    return a + b\n",
     {("python", "PY-FUNCTION", 2)}, {("python", "PY-GENERATOR", 3)}),
    ("python generator, comprehension, inheritance", "app/data.py", """
        class Square(Shape):
            def evens(self, xs):
                yield from [x for x in xs if x % 2 == 0]
     """, {("python", "PY-GENERATOR", 3), ("python", "PY-COMPREHENSION", 3), ("oop", "OOP-CLASS", 2),
           ("oop", "OOP-INHERITANCE", 3)}, set()),
    ("class without a base is not inheritance", "app/box.py", "class Box:\n    pass\n",
     {("oop", "OOP-CLASS", 2)}, {("oop", "OOP-INHERITANCE", 3)}),
    ("python recursion", "app/fib.py", "def fib(n):\n    return n if n < 2 else fib(n - 1) + fib(n - 2)\n",
     {("recursion", "RECURSIVE-FUNCTION", 2)}, set()),
    ("pytest", "tests/test_calc.py", """
        import pytest

        @pytest.mark.parametrize("a,b", [(1, 2)])
        def test_add(a, b):
            assert a + 1 == b
     """, {("pytest", "PYTEST-TEST", 2), ("unit-testing", "UNIT-TEST", 2),
           ("pytest", "PYTEST-FIXTURE-OR-PARAM", 3), ("unit-testing", "UNIT-TEST-TABLE", 3)}, set()),
    ("test_ function outside a test file is not a test", "app/checks.py", "def test_mode():\n    pass\n",
     set(), {("pytest", "PYTEST-TEST", 2)}),
    ("fastapi", "app/main.py", """
        from fastapi import FastAPI, Depends
        from pydantic import BaseModel
        app = FastAPI()
        class Item(BaseModel):
            name: str
        @app.get("/items")
        def items(db=Depends(get_db)):
            return []
     """, {("fastapi", "FASTAPI-ROUTE", 2), ("rest-api", "REST-ENDPOINT", 2), ("fastapi", "FASTAPI-DEPENDENCY", 3),
           ("rest-api", "REST-VALIDATED-INPUT", 3)}, {("flask", "FLASK-ROUTE", 2)}),
    ("flask", "app/web.py", """
        from flask import Flask, Blueprint
        bp = Blueprint("api", __name__)
        @bp.route("/x")
        def x():
            return "ok"
     """, {("flask", "FLASK-ROUTE", 2), ("flask", "FLASK-BLUEPRINT", 3)}, set()),
    ("django", "shop/models.py", """
        from django.db import models
        class Order(models.Model):
            total = models.IntegerField()
        def big():
            return Order.objects.filter(total__gt=10)
     """, {("django", "DJANGO-MODEL", 2), ("django", "DJANGO-ORM-QUERY", 3)}, set()),
    ("pandas and numpy", "analysis/run.py", """
        import pandas as pd
        import numpy as np
        df = pd.read_csv("x.csv")
        out = df.groupby("a").sum()
        m = np.array([[1]]).dot(np.zeros((1, 1)))
     """, {("pandas", "PANDAS-LOAD", 2), ("pandas", "PANDAS-TRANSFORM", 3), ("numpy", "NUMPY-ARRAY", 2),
           ("numpy", "NUMPY-LINEAR-ALGEBRA", 3)}, set()),
    ("library rules need the import", "analysis/fake.py", "df = read_csv('x')\nout = df.groupby('a')\n",
     set(), {("pandas", "PANDAS-LOAD", 2), ("pandas", "PANDAS-TRANSFORM", 3)}),
    ("scikit-learn", "ml/train.py", """
        from sklearn.pipeline import Pipeline
        from sklearn.model_selection import GridSearchCV
        pipe = Pipeline([])
        GridSearchCV(pipe, {}).fit(X, y)
     """, {("scikit-learn", "SKLEARN-FIT", 2), ("machine-learning", "ML-TRAIN-MODEL", 2),
           ("scikit-learn", "SKLEARN-PIPELINE", 3), ("machine-learning", "ML-EVALUATION", 3)}, set()),
    ("python concurrency", "app/jobs.py", """
        import asyncio
        async def main():
            await asyncio.gather(a(), b())
     """, {("concurrency", "PY-CONCURRENCY-IMPORT", 2), ("concurrency", "PY-CONCURRENT-TASKS", 3)}, set()),
    # ---------------- JavaScript, TypeScript, React ----------------
    ("plain javascript", "src/util.js", "function add(a, b) { return a + b; }\n",
     {("javascript", "JS-FUNCTION", 2)}, {("react", "REACT-COMPONENT", 2)}),
    ("async javascript", "src/api.js", "export const load = async () => { const r = await fetch('/x'); };\n",
     {("javascript", "JS-ASYNC-AWAIT", 3)}, set()),
    ("react component with hooks", "src/App.jsx", """
        import { useState } from "react";
        export default function App() {
          const [n, setN] = useState(0);
          return <button onClick={() => setN(n + 1)}>{n}</button>;
        }
     """, {("react", "REACT-COMPONENT", 2), ("react-hooks", "REACT-HOOK-USE", 2)},
     {("react-hooks", "REACT-CUSTOM-HOOK", 3)}),
    ("react custom hook in typescript", "src/useOrders.ts", """
        import { useEffect, useState } from "react";
        export function useOrders<T>(userId: string) {
          const [orders, setOrders] = useState<T[]>([]);
          useEffect(() => { load(userId).then(setOrders); }, [userId]);
          return orders;
        }
     """, {("react-hooks", "REACT-CUSTOM-HOOK", 3), ("react", "REACT-CUSTOM-HOOK", 3),
           ("typescript", "TS-FUNCTION", 2), ("typescript", "TS-GENERICS", 3)}, set()),
    ("a function named use... without hooks is not a custom hook", "src/useless.js",
     "export const useless = () => 1;\nexport function useThing() { return 2; }\n",
     set(), {("react-hooks", "REACT-CUSTOM-HOOK", 3)}),
    ("typescript types in tsx", "src/Card.tsx", """
        interface Props { title: string }
        export const Card = ({ title }: Props) => <h2>{title}</h2>;
     """, {("typescript", "TS-TYPE-DECLARATION", 2), ("react", "REACT-COMPONENT", 2)}, set()),
    ("redux toolkit", "src/store.js", """
        import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
        const s = createSlice({ name: "a", initialState: 0, reducers: {} });
        export const load = createAsyncThunk("a/load", async () => 1);
     """, {("redux", "REDUX-SLICE", 2), ("redux", "REDUX-ASYNC-OR-SELECTOR", 3)}, set()),
    ("express server", "server/index.js", """
        const express = require("express");
        const fs = require("fs");
        const app = express();
        app.use((req, res, next) => { next(); });
        app.get("/health", (req, res) => res.send("ok"));
     """, {("express", "EXPRESS-APP", 2), ("nodejs", "NODE-SERVER", 2), ("express", "EXPRESS-ROUTE", 2),
           ("rest-api", "REST-ENDPOINT", 2), ("express", "EXPRESS-MIDDLEWARE", 3),
           ("nodejs", "NODE-BUILT-IN-MODULE", 2)}, set()),
    ("node streams via import", "server/pipe.mjs", "import { pipeline } from 'node:stream';\n",
     {("nodejs", "NODE-STREAMS-OR-EVENTS", 3)}, set()),
    ("jest tests", "src/sum.test.js", """
        jest.mock("./db");
        describe("sum", () => { it("adds", () => { expect(1 + 1).toBe(2); }); });
     """, {("jest", "JEST-TEST", 2), ("unit-testing", "UNIT-TEST", 2), ("jest", "JEST-MOCKS", 3),
           ("unit-testing", "UNIT-TEST-MOCKS", 3)}, set()),
    ("vitest counts as unit testing, not jest", "src/sum.test.ts", """
        import { describe, it, vi } from "vitest";
        describe("sum", () => { it("adds", () => { vi.fn(); }); });
     """, {("unit-testing", "UNIT-TEST", 2), ("unit-testing", "UNIT-TEST-MOCKS", 3)},
     {("jest", "JEST-TEST", 2)}),
    ("describe outside a test file is not a test", "src/describe.js", "describe('x', () => {});\n",
     set(), {("unit-testing", "UNIT-TEST", 2)}),
    ("javascript recursion", "src/walk.js", "function walk(n) { return n ? walk(n.next) : null; }\n",
     {("recursion", "RECURSIVE-FUNCTION", 2)}, set()),
    # ---------------- SQL ----------------
    ("sql schema with keys and index", "db/schema.sql", """
        CREATE TABLE orders (
          id INT AUTO_INCREMENT PRIMARY KEY,
          customer_id INT,
          FOREIGN KEY (customer_id) REFERENCES customers(id)
        ) ENGINE=InnoDB;
        CREATE INDEX ix_orders_customer ON orders (customer_id);
     """, {("sql", "SQL-CREATE-TABLE", 2), ("db-design", "DB-SCHEMA", 2), ("db-design", "DB-FOREIGN-KEY", 3),
           ("db-design", "DB-INDEX", 3), ("mysql", "MYSQL-DIALECT", 2)}, {("sql", "SQL-JOIN", 3)}),
    ("sql joins, window functions and transactions", "db/report.sql", """
        START TRANSACTION;
        SELECT c.name, SUM(o.total) OVER (PARTITION BY c.id)
        FROM customers c JOIN orders o ON o.customer_id = c.id
        GROUP BY c.name HAVING COUNT(*) > 1;
        COMMIT;
     """, {("sql", "SQL-SELECT", 2), ("sql", "SQL-JOIN", 3), ("sql", "SQL-WINDOW-FUNCTION", 3),
           ("sql", "SQL-GROUP-HAVING", 3), ("transactions", "SQL-TRANSACTION-BLOCK", 3)}, set()),
    ("commented-out sql does not count", "db/old.sql", "-- SELECT * FROM a JOIN b\n/* CREATE TABLE x (id int) */\n",
     set(), {("sql", "SQL-JOIN", 3), ("sql", "SQL-CREATE-TABLE", 2)}),
    ("postgres dialect", "db/pg.sql", "CREATE TABLE t (id BIGSERIAL PRIMARY KEY, data JSONB);\n",
     {("postgresql", "POSTGRES-DIALECT", 2)}, {("mysql", "MYSQL-DIALECT", 2)}),
    # ---------------- Manifests (level 1) ----------------
    ("maven pom", "pom.xml", """
        <project><dependencies>
          <dependency><artifactId>spring-boot-starter-web</artifactId></dependency>
          <dependency><artifactId>spring-boot-starter-security</artifactId></dependency>
          <dependency><artifactId>spring-boot-starter-data-jpa</artifactId></dependency>
          <dependency><groupId>com.mysql</groupId></dependency>
          <dependency><groupId>org.junit.jupiter</groupId><artifactId>junit-jupiter</artifactId></dependency>
        </dependencies></project>
     """, {("java", "MANIFEST-JVM-BUILD", 1), ("spring-boot", "MANIFEST-SPRING-BOOT", 1),
           ("spring-security", "MANIFEST-SPRING-SECURITY", 1), ("jpa-hibernate", "MANIFEST-JPA", 1),
           ("mysql", "MANIFEST-MYSQL-DRIVER", 1), ("junit", "MANIFEST-JUNIT", 1)}, set()),
    ("package.json", "web/package.json", """
        {"name": "web", "dependencies": {"react": "^19", "@reduxjs/toolkit": "^2", "express": "^5"},
         "devDependencies": {"typescript": "^5", "jest": "^30", "tailwindcss": "^4"}}
     """, {("javascript", "MANIFEST-PACKAGE-JSON", 1), ("react", "MANIFEST-REACT", 1), ("redux", "MANIFEST-REDUX", 1),
           ("express", "MANIFEST-EXPRESS", 1), ("nodejs", "MANIFEST-NODE-SERVER", 1),
           ("typescript", "MANIFEST-TYPESCRIPT", 1), ("jest", "MANIFEST-JEST", 1),
           ("tailwind", "MANIFEST-TAILWIND", 1)}, set()),
    ("broken package.json still counts as javascript", "package.json", "{ not json",
     {("javascript", "MANIFEST-PACKAGE-JSON", 1)}, {("react", "MANIFEST-REACT", 1)}),
    ("requirements.txt", "requirements.txt", "Django>=5  # web\npandas==2.2\nscikit-learn\n# flask\npsycopg[binary]\n",
     {("python", "MANIFEST-PYTHON-PROJECT", 1), ("django", "MANIFEST-DJANGO", 1), ("pandas", "MANIFEST-PANDAS", 1),
      ("scikit-learn", "MANIFEST-SCIKIT-LEARN", 1), ("machine-learning", "MANIFEST-ML-LIBRARY", 1),
      ("postgresql", "MANIFEST-POSTGRES-DRIVER", 1)}, {("flask", "MANIFEST-FLASK", 1)}),
    ("pyproject.toml", "pyproject.toml", '[project]\ndependencies = [\n  "fastapi>=0.115",\n  "pytest",\n]\n',
     {("fastapi", "MANIFEST-FASTAPI", 1), ("pytest", "MANIFEST-PYTEST", 1)}, set()),
    # ---------------- Docker, CI, shell, other languages ----------------
    ("multi-stage dockerfile", "Dockerfile", "FROM maven AS build\nRUN mvn package\nFROM eclipse-temurin\n",
     {("docker", "DOCKERFILE", 2), ("docker", "DOCKER-MULTI-STAGE", 3)}, set()),
    ("single-stage dockerfile", "api/Dockerfile", "FROM python:3.11\nCMD python app.py\n",
     {("docker", "DOCKERFILE", 2)}, {("docker", "DOCKER-MULTI-STAGE", 3)}),
    ("compose with healthcheck", "docker-compose.yml", "services:\n  db:\n    healthcheck:\n      test: x\n",
     {("docker", "DOCKER-COMPOSE", 2), ("docker", "DOCKER-COMPOSE-HEALTH-OR-NETWORKS", 3)}, set()),
    ("github actions with job dependencies", ".github/workflows/ci.yml",
     "jobs:\n  test:\n    runs-on: ubuntu-latest\n  deploy:\n    needs: test\n",
     {("ci-cd", "CI-PIPELINE", 2), ("ci-cd", "CI-MULTI-JOB", 3)}, set()),
    ("shell script", "scripts/run.sh", "#!/bin/bash\nset -euo pipefail\necho hi\n",
     {("linux-shell", "SHELL-SCRIPT", 2), ("linux-shell", "SHELL-FUNCTIONS-OR-STRICT", 3)}, set()),
    ("css layout", "web/site.css", ".grid { display: grid; }\n@media (max-width: 600px) {}\n",
     {("html-css", "CSS-STYLES", 2), ("html-css", "CSS-RESPONSIVE-LAYOUT", 3)}, set()),
    ("c, c++, go and kotlin files", "src/main.c", "int main(void) { return 0; }\n", {("c", "C-SOURCE", 2)}, set()),
    ("go file", "cmd/main.go", "package main\n", {("go", "GO-SOURCE", 2)}, set()),
    ("unknown file types give nothing", "notes.txt", "Java Python React SQL", set(),
     {("java", "JAVA-CLASS", 2), ("python", "PY-FUNCTION", 2)}),
]


@pytest.mark.parametrize("description,path,code,must,must_not", CASES, ids=[c[0] for c in CASES])
def test_analyzer_rules(description, path, code, must, must_not):
    result = fired(path, code)

    assert must <= result, f"missing {must - result}; got {sorted(result)}"
    assert not (must_not & result), f"unexpected {must_not & result}"


def test_matches_point_at_the_right_lines():
    code = "class A {\n  @Transactional\n  void f() {}\n}\n"
    matches = {m.rule_id: m for m in analyze_file(SourceFile("A.java", code))}

    assert (matches["TX-ANNOTATION"].line_start, matches["TX-ANNOTATION"].line_end) == (2, 2)
    assert (matches["JAVA-CLASS"].line_start, matches["JAVA-CLASS"].line_end) == (1, 4)


def test_each_rule_fires_once_per_file():
    code = "@Entity class A {}\n@Entity class B {}\n"
    entity_matches = [m for m in analyze_file(SourceFile("Two.java", code)) if m.rule_id == "JPA-ENTITY"]

    assert len(entity_matches) == 1
    assert entity_matches[0].line_start == 1


def test_manifest_matches_are_manifest_type_and_level_one():
    matches = analyze_file(SourceFile("package.json", '{"dependencies": {"react": "1"}}'))

    assert matches
    assert all(m.type is EvidenceType.MANIFEST and m.level == 1 for m in matches)


def test_a_file_that_breaks_an_analyzer_gives_no_matches(monkeypatch):
    from app.analyzers import java

    def explode(source):
        raise RuntimeError("bad file")

    monkeypatch.setattr(java, "analyze", explode)

    assert analyze_file(SourceFile("A.java", "class A {}")) == []


def test_repo_walk_skips_vendored_and_binary_files(tmp_path):
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "App.java").write_text("class App {}", encoding="utf-8")
    (tmp_path / "node_modules" / "react").mkdir(parents=True)
    (tmp_path / "node_modules" / "react" / "index.js").write_text("function x() {}", encoding="utf-8")
    (tmp_path / "logo.png").write_bytes(b"\x89PNG\r\n\x1a\n\xff\xfe")
    (tmp_path / "app.min.js").write_text("function y() {}", encoding="utf-8")

    paths = [f.path for f in iter_source_files(tmp_path)]

    assert paths == ["src/App.java"]
    assert [m.rule_id for m in analyze_repo(tmp_path, "java")] == ["JAVA-CLASS"]


@pytest.mark.parametrize("kind,text,names,expected_line", [
    (EvidenceType.CERTIFICATE, "Certificate of completion\nJava Programming\n", ["Java"], 2),
    (EvidenceType.REPORT, "We built it with Spring Boot and MySQL.", ["Spring Boot", "springboot"], 1),
    (EvidenceType.CERTIFICATE, "Course: C++ fundamentals", ["C++", "cpp"], 1),
    (EvidenceType.CERTIFICATE, "JavaScript basics", ["Java"], None),  # whole words only
    (EvidenceType.REPORT, "Nothing relevant here", ["Python"], None),
    (EvidenceType.REPORT, "Python", [], None),
])
def test_document_mentions(kind, text, names, expected_line):
    match = find_mention(kind, "file.pdf", text, "skill", names)

    if expected_line is None:
        assert match is None
    else:
        assert match.line_start == expected_line
        assert match.level == 1 and match.type is kind
