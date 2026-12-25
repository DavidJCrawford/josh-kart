---
type: Decision
title: "ADR-007: Rivals that keep the race close, and home-made boosts"
description: "Why the two rivals ease off or push, and why the pick-ups are presents and energy balls."
tags: [gameplay, difficulty, naming]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-25T00:00:00Z" }
---

**Context.** The first version was too easy: one kart against the clock. The owner asked for a faster kart, two computer-driven karts and Mario Kart style boosts.

**Decision.**
* Rivals share the player's physics and adjust their pace to the gap, so beginners stay in the race and quick drivers still have to earn a win.
* Boosts borrow the genre's ideas (pads, pick-ups, slipstreams) with original designs: orange arrows, wrapped presents and energy balls. No names, characters or items from other games, in line with [ADR-003](adr-003-joke-names.md).
* **Revised the same day:** presents first held chillies that only gave speed. The owner asked for something to shoot instead, so they now hold energy balls. Rivals shoot back, because a one-sided weapon would make winning too easy. The player gets a warning, can dodge, and is safe for a while after a hit.

**Consequence.** Lap times are partly down to boosts, so bests from the first version were reset. Numbers are in [Kart physics](../tech/kart-physics.md).
