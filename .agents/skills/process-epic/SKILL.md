---
name: process-epic
description: Deploys Agents and Sub Agents at a technical problem.
disable-model-invocation: true # only humans allowed to use
---

## 1 - New Branch cut from Main

Create a new branch, `agents/<epic name>` and do all work there. That is your staging branch for all changes
related to the epic.

## 2 - Critique The Plan

Look at the epic, its tickets. Does it have the requirements to be worked on? Are there any missing parts
that are needed before beginning? If so, stop and tell the user. Is there something obviously wrong with
the epic and its tickets? If so, stop and tell the user.

## 3 - Plan the Work

Look through the tickets and find which ones depend on which, which can be worked on in parallel. Build a DAG
and write down your plan in `.scratch/<epic nam>`. If there are any research items that can be done, ensure
you also plan those in parallel to any work.

### 4 - Orchestrate the Work

Given your plan, hand each unit of work off to a new sub agent, with only the context that is needed.

Ensure that you tell the Sub Agent to use the nuts-and-bolts, project-coding, and testing skills each time
and throughout their iterations to stay on track. Tell each sub agent that they will be graded by a senior
engineer.

### 5 - Validate the Work

For each sub agent that is done, you are to:

- Get another agent to review the code
- Process what review is required to be addressed
- Pass the fixes to a new Sub Agent with the limited context needed to apply the fixes
- Manually validate every claim you are making about the code, how it works, etc. Produce Verification
