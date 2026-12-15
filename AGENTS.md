# Working on experiments

- Use the top-level Git repository. Create new drafts with `make new NAME=slug`. Keep changes local to individual projects unless they belong in shared tooling.
- Preserve existing URLs and standalone editions. The public path is `/<slug>/`, and a hosted build must also load from the slashless URL. Keep portable output under root `exports/`.
- Start with focused validation, then the relevant suite and build, then browser acceptance. Use the Makefiles. Keep work serial, including across agents. Run resource-intensive jobs through `python3 ../../tools/guard.py focused command ...` from a project, or use `build` for longer build jobs.
- The shared guard checks for existing workers, monitors the full process tree with a 4 GiB RSS ceiling, detects rapid growth and stops focused work after 15 seconds without progress. Keep each session ID, poll to actual exit and verify all workers exited. For broad runs consider CPU, RSS and last progress together.
- After failures, preserve command, group, memory and progress evidence. Inspect the cause before retrying. Validate bounded fixes from one test to its file to the broader workflow. Stop and report to AJ on abnormal memory, surviving workers, unknown causes or a repeated focused anomaly.
- Keep private inputs, hosting configuration, reference media, build outputs and browser captures out of commits. Review media credits and redistribution terms before adding assets. Draft status gives no privacy on GitHub.
- Prepare changes on a branch with a pull request and wait for a passing review gate on the current head. AJ decides merges and releases. Do not merge, queue, enable auto-merge or deploy without specific instructions from AJ.
