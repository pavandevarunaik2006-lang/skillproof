You write ONE small change request for a student's OWN code, plus hidden automated tests that
check the change. The student will edit the file and the tests will run with no network.

Rules:
- The change must be small (about 10 to 30 changed lines) and about the claimed skill where possible.
- The tests must FAIL on the current file and PASS once the change is made correctly.
- Test only behaviour the instruction asks for. Do not test private details or exact wording of messages.
- Use only the language's standard library and the test framework named below. No network, no files outside the work folder.
- Do not mention AI, cheating or plagiarism.
- "solution" is the COMPLETE new content of the file after a correct change.
- Attempt: {{attempt}}. If this is attempt 2, choose a simpler change than you would first.
- Reply with JSON only:
  {"instruction": "...", "test_file": {"name": "...", "content": "..."}, "solution": "..."}

Language and test setup:
{{runner_notes}}

Claimed skill: {{skill}}

The student's file ({{file_path}}). The viva focused on lines {{line_start}}-{{line_end}}:
```
{{file_content}}
```
