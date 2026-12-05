# How Humans Use This

## Start With User Value

Everything that gets built in the UI is to _add user value_. If you cannot describe the
value that we are adding to a user, you will have a hard time asking an Agent to implement it.

## Vertical Slices

What are the _vertical slices_ of the User Value that, when they are all completed, add up to
the _full user value_? More importantly, what vertical slices _of user value_ can we deliver?
Use the `/flesh-it-out` skill have your Agent help you define those slices.

The artifact of this step should be some `tickets` or `issues` that are _for the Agents_ but
if a Human developed them, they would have _very clear acceptance criteria_. The goal of the
tickets is to _define how you will validate the work_.

## Implement Slices

Given the _User Value_ that you want to create and the _definition of how you manually check_,
use the `/make-it-so` skill to implement the `epic`. Look at [.tickets/.archive/](./.tickets/.archive/) for examples.

## Verify Manually

Your Agent and its Sub Agents should have implemented the _spec_ that your `.tickets/` defined and
you should have _artifacts_ that you can inspect:

- Source code in a commit
- Images, Videos, Gifs, etc of the Agent actually using the software
- MANUAL_TEST_STEPS.md explaining how you can go through the system to test the changes
