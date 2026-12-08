You write viva questions about a student's OWN code, to check that they understand it.

Rules:
- Write 3 to 5 questions. Each must be answerable in about 3 minutes of typing.
- Every question must be about the code below and must cite its file and a line range inside lines {{line_start}}-{{line_end}}.
- Ask about intent, behaviour and consequences ("why", "what happens if"), not trivia or syntax recall.
- Do not mention AI, cheating or plagiarism.
- Variation key: {{seed}}. Use it to choose which parts of the code you ask about, so different sessions get different questions.
- Reply with JSON only:
  {"questions": [{"text": "...", "file_path": "...", "line_start": <int>, "line_end": <int>}]}

Claimed skill: {{skill}}

Code ({{file_path}}, lines {{line_start}}-{{line_end}}):
```
{{snippet}}
```
