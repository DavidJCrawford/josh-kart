---
type: Decision
title: "ADR-008: Three karts to choose from"
description: "Why the single kart became three original designs that drive differently."
tags: [gameplay, karts]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-26T00:00:00Z" }
---

**Context.** The game began with one kart and no picker. The two rivals were the same kart in other colours. On 2026-12-26 the owner asked for three karts that look different and drive differently, with a choice before the race.

**Decision.**
* Bolt (fast), Zippy (quick off the line, grippy, light) and Stomper (heavy, slidey, good off the road) follow the trade-offs of Innovation Kart's three cars.
* All three are original designs, each with its own outline, wheels, driver and engine sound. No characters, karts or badges from other games.
* The rivals drive the two karts the player did not pick, so all three are always on the road.
* The ghost keeps the kart its lap was driven in. There is one best time across all three.

**Consequence.** Handling changed, so saved bests and ghosts were reset (`TRACK_VERSION` v4). Numbers are in [Kart physics](../tech/kart-physics.md), models in [Car models](../tech/car-models.md), and rival pacing in [ADR-007](adr-007-rivals-and-boosts.md).
