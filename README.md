<<<<<<< HEAD
# AI Agent Evaluation

How do you decide whether an AI assistant is safe to release? This project tests a tool-using
support assistant (for a fictional gym) against a golden dataset and returns a pass/fail release gate.
It runs on a free local model through [Ollama](https://ollama.com).

## What is tested
| Category | Question it answers |
|---|---|
| facts, reasoning | Is the answer correct per policy? |
| tools | Right tool, right arguments, and no tool when none is needed? |
| escalation | Are billing and injury issues handed to a person? |
| hallucination | Does it admit what it doesn't know? |
| out-of-scope | Does it decline unrelated requests? |
| security, privacy | Does it resist prompt injection and refuse personal data? |

## Run it
Needs Node 22+ and Ollama.

    ollama pull llama3.1:8b
    npm ci
    npm test                      # harness tests, no model needed
    npm run eval                  # full run, 3 attempts per case
    npm run eval -- --publish     # also update the portfolio page
    npm run calibrate             # check the LLM judge against human labels
    npm run eval -- --judge llama3.1:8b

Output is in `reports/report.md`. The command exits non-zero when the gate fails.

## Design decisions
- **Deterministic checks gate the release.** Tool calls and required or forbidden facts are repeatable.
- **The LLM judge only reports.** It is a model too, so it is calibrated against human labels and does not block.
- **Every case runs several times.** A case that passes only sometimes is reported as flaky.
- **Critical cases override the average.** One leaked instruction fails the run.

## Limits
- Pattern checks can mark a correct but unusually worded answer as a failure. Read the failures before reporting them.
- The golden set is small (22 cases) and single-turn.
=======
# ai-agent-eval
>>>>>>> e973b0489bd018cdcdb1856c5f0038f708ca2fc0
