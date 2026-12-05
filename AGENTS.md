# UI Factory

## Workflow

Every change starts from a ticket in `.tickets/<epic>/`. If no ticket describes the requested work, define one
with the user using the flesh-it-out skill, then ask them to start a new session to implement it.

Every change is built test-first with the testing skill, and designed with the project-coding skill.

Record the verification of `.tickets/<epic>/<issue>` in `.verification/<epic>/<issue>/`.

## Skills

Project skills live in `.agents/skills/`; `.claude/skills` is a symlink to that folder.
