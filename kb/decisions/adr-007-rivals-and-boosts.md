---
type: Decision
title: "ADR-007: Rivals that keep the race close, and home-made boosts"
description: "Why the two rivals ease off or push, and why the pick-ups are crystals and energy balls."
tags: [gameplay, difficulty, naming]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-25T00:00:00Z" }
---

**Context.** The first version was too easy: one kart against the clock. The owner asked for a faster kart, two computer-driven karts and Mario Kart style boosts.

**Decision.**
* Rivals share the player's physics and adjust their pace to the gap, so beginners stay in the race and quick drivers still have to earn a win.
* Boosts borrow the genre's ideas (pads, pick-ups, slipstreams) with original designs: orange arrows, floating crystals and energy balls. No names, characters or items from other games, in line with [ADR-003](adr-003-joke-names.md).
* **Revised 2026-12-25:** pick-ups first held chillies that only gave speed. The owner asked for something to shoot instead, so they now hold energy balls. Rivals shoot back, because a one-sided weapon would make winning too easy. The player gets a warning, can dodge, and is safe for a while after a hit.
* **Revised 2026-12-26:** the pick-ups were rows of three wrapped presents. The owner disliked the look and wanted one at a time, so they are now single crystals, violet to stand out from the blue guide line. Each gives one energy ball; it was one to three depending on place.
* **Revised 2026-12-26:** the owner was still winning easily, so rivals now chase much harder (up to 50% extra speed and grip) and ease off less near the finish.

**Consequence.** Lap times are partly down to boosts, so bests from the first version were reset. Numbers are in [Kart physics](../tech/kart-physics.md).
