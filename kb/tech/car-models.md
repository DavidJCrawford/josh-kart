---
type: Reference
title: "Car models"
description: "Which real cars the models follow, and how they are drawn cheaply."
tags: [cars, rendering]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-22T00:00:00Z" }
---

Proportions were judged by eye from photographs on Wikimedia Commons. The photos were only viewed; none were copied or shipped. No badges, logos or real sponsors; sponsor names, plates and tailgate words are jokes.

| In the game | Follows |
|---|---|
| Josh's kart | An original design in the classic cartoon style: fat nose, chunky tyres, chrome bumpers, flared exhausts, helmeted driver. No characters or badges from any other game |
| Hatch, sedan, SUV | Toyota Aqua, Corolla, RAV4 |
| Ute, van, electric | Ford Ranger double cab (2022), Toyota HiAce, Model 3 |

* **Shape:** each body is a loft: a cross-section that changes along the car, with wheel arches cut out.
* **Detail:** glass, shut lines, lamps, grilles and plates are painted in code onto a skin projected from the side, top, front and rear. A second skin holds roughness, metalness and glow.
* **Cost:** a player car is about 20,000-25,000 triangles in five draw calls. Everyday cars are 10,000-13,000 close up and 2,000-3,200 far away.

See [ADR-001](../decisions/adr-001-osm-and-generated-models.md).
