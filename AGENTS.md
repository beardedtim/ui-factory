# UI Factory

## Workflow

Every change starts from a ticket in `.tickets/<epic>/`. If no ticket describes the requested work, define one
with the user using the flesh-it-out skill, then ask them to start a new session to implement it.

Every change is built test-first with the testing skill, and designed with the project-coding skill.

Record the verification of `.tickets/<epic>/<issue>` in `.verification/<epic>/<issue>/`.

Done epics live in `.tickets/.archive/` and `.verification/.archive/`. They are history: never implement,
re-verify or edit them. A new epic numbers its tickets from `01` in its own folder.

## The live Together engine

`task dev:together` spends the developer's money. Never run it, or anything else that uses the Together key, without
the developer's go-ahead, and never read `.env.together`, which holds the key. Tests use a fake Together server.

## Docs

Name things with the terms in `.docs/GLOSSARY.md`. Record new terms there, and decisions as ADRs in `.docs/adr/`,
with the domain-modeling skill.

## Skills

Project skills live in `.agents/skills/`; `.claude/skills` is a symlink to that folder.
