"""Deterministic practice challenges for the fake LLM client (TaskBridge, FR-TB-2, D50).

Each entry has a starter file whose hidden tests FAIL and a reference solution whose tests
PASS, so the same sandbox check that guards real LLM output accepts them. The skill code and
seed pick the entry, so different skills and retries get different challenges.
"""

import hashlib

NL = "\n"


def _lines(*rows: str) -> str:
    return NL.join(rows) + NL


PYTHON = [
    {
        "title": "Count words",
        "statement": "Write word_count(text) that returns a dict mapping each lower-cased word to how many times it "
                     "appears. Words are separated by whitespace; ignore the punctuation characters .,!? at word ends.",
        "file_name": "words.py",
        "starter": _lines("def word_count(text):", "    return {}"),
        "test_file": {"name": "test_words.py", "content": _lines(
            "from words import word_count", "", "",
            "def test_counts_words_case_insensitively():",
            "    assert word_count('The cat saw the dog.') == {'the': 2, 'cat': 1, 'saw': 1, 'dog': 1}", "", "",
            "def test_empty_text():", "    assert word_count('   ') == {}")},
        "solution": _lines(
            "def word_count(text):", "    counts = {}", "    for raw in text.split():",
            "        word = raw.strip('.,!?').lower()", "        if word:",
            "            counts[word] = counts.get(word, 0) + 1", "    return counts"),
    },
    {
        "title": "Top customers with SQL",
        "statement": "Write top_customers(conn, n) that takes an open sqlite3 connection with a table "
                     "orders(customer TEXT, amount REAL) and returns the n customers with the highest total amount "
                     "as a list of (customer, total) tuples, highest first. Use one SQL query.",
        "file_name": "reports.py",
        "starter": _lines("def top_customers(conn, n):", "    return []"),
        "test_file": {"name": "test_reports.py", "content": _lines(
            "import sqlite3", "", "from reports import top_customers", "", "",
            "def make_db():", "    conn = sqlite3.connect(':memory:')",
            "    conn.execute('CREATE TABLE orders (customer TEXT, amount REAL)')",
            "    conn.executemany('INSERT INTO orders VALUES (?, ?)',",
            "                     [('asha', 10), ('ravi', 5), ('asha', 7), ('meera', 30), ('ravi', 1)])",
            "    return conn", "", "",
            "def test_highest_totals_first():",
            "    assert top_customers(make_db(), 2) == [('meera', 30.0), ('asha', 17.0)]", "", "",
            "def test_n_larger_than_customers():",
            "    assert len(top_customers(make_db(), 10)) == 3")},
        "solution": _lines(
            "def top_customers(conn, n):", "    rows = conn.execute(",
            "        'SELECT customer, SUM(amount) AS total FROM orders '",
            "        'GROUP BY customer ORDER BY total DESC LIMIT ?', (n,))",
            "    return [(customer, float(total)) for customer, total in rows]"),
    },
    {
        "title": "Binary search",
        "statement": "Write binary_search(items, target) for a sorted list. Return the index of target, or -1 if "
                     "it is not there. It must take O(log n) steps.",
        "file_name": "search.py",
        "starter": _lines("def binary_search(items, target):", "    return -2"),
        "test_file": {"name": "test_search.py", "content": _lines(
            "from search import binary_search", "", "",
            "def test_finds_each_item():", "    items = [1, 3, 5, 7, 9, 11]",
            "    for index, value in enumerate(items):", "        assert binary_search(items, value) == index", "", "",
            "def test_missing_and_empty():", "    assert binary_search([1, 3, 5], 4) == -1",
            "    assert binary_search([], 1) == -1")},
        "solution": _lines(
            "def binary_search(items, target):", "    low, high = 0, len(items) - 1", "    while low <= high:",
            "        mid = (low + high) // 2", "        if items[mid] == target:", "            return mid",
            "        if items[mid] < target:", "            low = mid + 1", "        else:", "            high = mid - 1",
            "    return -1"),
    },
    {
        "title": "Balanced brackets",
        "statement": "Write is_balanced(text) that returns True when every (, [ and { in text is closed by the "
                     "matching bracket in the right order. Other characters are ignored. Use a stack.",
        "file_name": "brackets.py",
        "starter": _lines("def is_balanced(text):", "    return None"),
        "test_file": {"name": "test_brackets.py", "content": _lines(
            "from brackets import is_balanced", "", "",
            "def test_balanced():", "    assert is_balanced('a(b[c]{d})') is True", "    assert is_balanced('') is True",
            "", "",
            "def test_unbalanced():", "    assert is_balanced('(]') is False", "    assert is_balanced('((') is False",
            "    assert is_balanced(')(') is False")},
        "solution": _lines(
            "PAIRS = {')': '(', ']': '[', '}': '{'}", "", "",
            "def is_balanced(text):", "    stack = []", "    for ch in text:", "        if ch in '([{':",
            "            stack.append(ch)", "        elif ch in PAIRS:",
            "            if not stack or stack.pop() != PAIRS[ch]:", "                return False",
            "    return not stack"),
    },
]

NODE = [
    {
        "title": "Group items by a key",
        "statement": "Export groupBy(items, key) from group.mjs. It returns an object whose keys are the values of "
                     "item[key] and whose values are arrays of the items with that value, in their original order.",
        "file_name": "group.mjs",
        "starter": _lines("export function groupBy(items, key) {", "  return {};", "}"),
        "test_file": {"name": "group.test.mjs", "content": _lines(
            "import test from 'node:test';", "import assert from 'node:assert/strict';",
            "import { groupBy } from '../src/group.mjs';", "",
            "test('groups in order', () => {",
            "  const rows = [{ t: 'a', n: 1 }, { t: 'b', n: 2 }, { t: 'a', n: 3 }];",
            "  assert.deepEqual(groupBy(rows, 't'), { a: [rows[0], rows[2]], b: [rows[1]] });", "});", "",
            "test('empty input', () => {", "  assert.deepEqual(groupBy([], 't'), {});", "});")},
        "solution": _lines(
            "export function groupBy(items, key) {", "  const groups = {};", "  for (const item of items) {",
            "    const value = item[key];", "    (groups[value] ??= []).push(item);", "  }", "  return groups;", "}"),
    },
    {
        "title": "Split an array into chunks",
        "statement": "Export chunk(items, size) from chunk.mjs. It returns a new array of arrays of at most size "
                     "items each, keeping the order. Throw a RangeError when size is less than 1.",
        "file_name": "chunk.mjs",
        "starter": _lines("export function chunk(items, size) {", "  return [items];", "}"),
        "test_file": {"name": "chunk.test.mjs", "content": _lines(
            "import test from 'node:test';", "import assert from 'node:assert/strict';",
            "import { chunk } from '../src/chunk.mjs';", "",
            "test('splits with a shorter last chunk', () => {",
            "  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);", "});", "",
            "test('rejects a size below one', () => {",
            "  assert.throws(() => chunk([1], 0), RangeError);", "});")},
        "solution": _lines(
            "export function chunk(items, size) {", "  if (size < 1) {",
            "    throw new RangeError('size must be at least 1');", "  }", "  const out = [];",
            "  for (let i = 0; i < items.length; i += size) {", "    out.push(items.slice(i, i + size));", "  }",
            "  return out;", "}"),
    },
    {
        "title": "Balanced brackets",
        "statement": "Export isBalanced(text) from brackets.mjs. It returns true when every (, [ and { is closed "
                     "by the matching bracket in the right order. Other characters are ignored. Use a stack.",
        "file_name": "brackets.mjs",
        "starter": _lines("export function isBalanced(text) {", "  return undefined;", "}"),
        "test_file": {"name": "brackets.test.mjs", "content": _lines(
            "import test from 'node:test';", "import assert from 'node:assert/strict';",
            "import { isBalanced } from '../src/brackets.mjs';", "",
            "test('balanced', () => {", "  assert.equal(isBalanced('a(b[c]{d})'), true);",
            "  assert.equal(isBalanced(''), true);", "});", "",
            "test('unbalanced', () => {", "  assert.equal(isBalanced('(]'), false);",
            "  assert.equal(isBalanced('(('), false);", "  assert.equal(isBalanced(')('), false);", "});")},
        "solution": _lines(
            "const PAIRS = { ')': '(', ']': '[', '}': '{' };", "",
            "export function isBalanced(text) {", "  const stack = [];", "  for (const ch of text) {",
            "    if ('([{'.includes(ch)) {", "      stack.push(ch);", "    } else if (ch in PAIRS) {",
            "      if (stack.pop() !== PAIRS[ch]) {", "        return false;", "      }", "    }", "  }",
            "  return stack.length === 0;", "}"),
    },
    {
        "title": "Parse a query string",
        "statement": "Export parseQuery(query) from query.mjs. Given a string like '?a=1&b=two&a=3' it returns "
                     "{ a: ['1', '3'], b: ['two'] }, decoding %XX escapes and treating + as a space.",
        "file_name": "query.mjs",
        "starter": _lines("export function parseQuery(query) {", "  return null;", "}"),
        "test_file": {"name": "query.test.mjs", "content": _lines(
            "import test from 'node:test';", "import assert from 'node:assert/strict';",
            "import { parseQuery } from '../src/query.mjs';", "",
            "test('repeated keys and decoding', () => {",
            "  assert.deepEqual(parseQuery('?a=1&b=two+words&a=%2F'), { a: ['1', '/'], b: ['two words'] });",
            "});", "",
            "test('empty query', () => {", "  assert.deepEqual(parseQuery(''), {});", "});")},
        "solution": _lines(
            "export function parseQuery(query) {", "  const out = {};",
            "  for (const part of query.replace(/^\\?/, '').split('&')) {", "    if (!part) continue;",
            "    const [rawKey, rawValue = ''] = part.split('=');",
            "    const decode = (s) => decodeURIComponent(s.replace(/\\+/g, ' '));",
            "    (out[decode(rawKey)] ??= []).push(decode(rawValue));", "  }", "  return out;", "}"),
    },
]

JAVA = [
    {
        "title": "Balanced brackets",
        "statement": "In Brackets.java write public static boolean isBalanced(String text) that returns true when "
                     "every (, [ and { is closed by the matching bracket in the right order. Use a Deque as a stack.",
        "file_name": "Brackets.java",
        "starter": _lines("public class Brackets {", "    public static boolean isBalanced(String text) {",
                          "        throw new UnsupportedOperationException(\"todo\");", "    }", "}"),
        "test_file": {"name": "BracketsTest.java", "content": _lines(
            "import static org.junit.jupiter.api.Assertions.assertFalse;",
            "import static org.junit.jupiter.api.Assertions.assertTrue;", "",
            "import org.junit.jupiter.api.Test;", "",
            "class BracketsTest {", "    @Test", "    void balanced() {",
            "        assertTrue(Brackets.isBalanced(\"a(b[c]{d})\"));", "        assertTrue(Brackets.isBalanced(\"\"));",
            "    }", "", "    @Test", "    void unbalanced() {", "        assertFalse(Brackets.isBalanced(\"(]\"));",
            "        assertFalse(Brackets.isBalanced(\"((\"));", "        assertFalse(Brackets.isBalanced(\")(\"));",
            "    }", "}")},
        "solution": _lines(
            "import java.util.ArrayDeque;", "import java.util.Deque;", "",
            "public class Brackets {", "    public static boolean isBalanced(String text) {",
            "        Deque<Character> stack = new ArrayDeque<>();", "        for (char ch : text.toCharArray()) {",
            "            if (ch == '(' || ch == '[' || ch == '{') {", "                stack.push(ch);",
            "            } else if (ch == ')' || ch == ']' || ch == '}') {",
            "                char open = ch == ')' ? '(' : ch == ']' ? '[' : '{';",
            "                if (stack.isEmpty() || stack.pop() != open) {", "                    return false;",
            "                }", "            }", "        }", "        return stack.isEmpty();", "    }", "}"),
    },
    {
        "title": "Bank account rules",
        "statement": "In Account.java complete the class: deposit(long paise) and withdraw(long paise) change the "
                     "balance; both reject amounts of zero or less with IllegalArgumentException, and withdraw "
                     "rejects an amount above the balance with IllegalStateException. balance() returns the balance.",
        "file_name": "Account.java",
        "starter": _lines("public class Account {", "    private long balance;", "",
                          "    public void deposit(long paise) {", "    }", "",
                          "    public void withdraw(long paise) {", "    }", "",
                          "    public long balance() {", "        return balance;", "    }", "}"),
        "test_file": {"name": "AccountTest.java", "content": _lines(
            "import static org.junit.jupiter.api.Assertions.assertEquals;",
            "import static org.junit.jupiter.api.Assertions.assertThrows;", "",
            "import org.junit.jupiter.api.Test;", "",
            "class AccountTest {", "    @Test", "    void depositAndWithdraw() {",
            "        Account account = new Account();", "        account.deposit(500);", "        account.withdraw(200);",
            "        assertEquals(300, account.balance());", "    }", "", "    @Test", "    void rejectsBadAmounts() {",
            "        Account account = new Account();",
            "        assertThrows(IllegalArgumentException.class, () -> account.deposit(0));",
            "        assertThrows(IllegalStateException.class, () -> account.withdraw(1));", "    }", "}")},
        "solution": _lines(
            "public class Account {", "    private long balance;", "",
            "    public void deposit(long paise) {", "        requirePositive(paise);", "        balance += paise;", "    }",
            "", "    public void withdraw(long paise) {", "        requirePositive(paise);",
            "        if (paise > balance) {",
            "            throw new IllegalStateException(\"insufficient balance\");", "        }",
            "        balance -= paise;", "    }", "",
            "    public long balance() {", "        return balance;", "    }", "",
            "    private static void requirePositive(long paise) {", "        if (paise <= 0) {",
            "            throw new IllegalArgumentException(\"amount must be positive\");", "        }", "    }", "}"),
    },
    {
        "title": "Binary search",
        "statement": "In Search.java write public static int binarySearch(int[] sorted, int target) that returns "
                     "the index of target or -1 if it is absent, in O(log n) steps. Do not use Arrays.binarySearch.",
        "file_name": "Search.java",
        "starter": _lines("public class Search {", "    public static int binarySearch(int[] sorted, int target) {",
                          "        return -2;", "    }", "}"),
        "test_file": {"name": "SearchTest.java", "content": _lines(
            "import static org.junit.jupiter.api.Assertions.assertEquals;", "",
            "import org.junit.jupiter.api.Test;", "",
            "class SearchTest {", "    @Test", "    void findsEveryItem() {",
            "        int[] items = {1, 3, 5, 7, 9, 11};", "        for (int i = 0; i < items.length; i++) {",
            "            assertEquals(i, Search.binarySearch(items, items[i]));", "        }", "    }", "",
            "    @Test", "    void missingAndEmpty() {", "        assertEquals(-1, Search.binarySearch(new int[] {1, 3, 5}, 4));",
            "        assertEquals(-1, Search.binarySearch(new int[0], 1));", "    }", "}")},
        "solution": _lines(
            "public class Search {", "    public static int binarySearch(int[] sorted, int target) {",
            "        int low = 0;", "        int high = sorted.length - 1;", "        while (low <= high) {",
            "            int mid = (low + high) >>> 1;", "            if (sorted[mid] == target) {",
            "                return mid;", "            }", "            if (sorted[mid] < target) {",
            "                low = mid + 1;", "            } else {", "                high = mid - 1;", "            }",
            "        }", "        return -1;", "    }", "}"),
    },
    {
        "title": "Reverse the words",
        "statement": "In Words.java write public static String reverseWords(String text) that returns the words of "
                     "text in reverse order, separated by single spaces, ignoring extra whitespace.",
        "file_name": "Words.java",
        "starter": _lines("public class Words {", "    public static String reverseWords(String text) {",
                          "        return text;", "    }", "}"),
        "test_file": {"name": "WordsTest.java", "content": _lines(
            "import static org.junit.jupiter.api.Assertions.assertEquals;", "",
            "import org.junit.jupiter.api.Test;", "",
            "class WordsTest {", "    @Test", "    void reversesAndTidiesSpaces() {",
            "        assertEquals(\"world hello\", Words.reverseWords(\"  hello   world \"));", "    }", "",
            "    @Test", "    void blankText() {", "        assertEquals(\"\", Words.reverseWords(\"   \"));", "    }", "}")},
        "solution": _lines(
            "import java.util.ArrayList;", "import java.util.Collections;", "import java.util.List;", "",
            "public class Words {", "    public static String reverseWords(String text) {",
            "        List<String> words = new ArrayList<>();", "        for (String word : text.trim().split(\"\\\\s+\")) {",
            "            if (!word.isEmpty()) {", "                words.add(word);", "            }", "        }",
            "        Collections.reverse(words);", "        return String.join(\" \", words);", "    }", "}"),
    },
]

BANKS = {"python": PYTHON, "node": NODE, "java": JAVA}


def fake_challenge(language: str, skill_code: str, seed: str) -> dict:
    bank = BANKS[language]
    index = int(hashlib.sha256(f"{skill_code}:{seed}".encode("utf-8")).hexdigest(), 16) % len(bank)
    return dict(bank[index])
