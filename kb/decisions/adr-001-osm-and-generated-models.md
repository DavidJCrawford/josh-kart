---
type: Decision
title: "ADR-001 Build the world from OpenStreetMap with generated models"
description: "No imagery, no downloaded models."
tags: [adr]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-22T00:00:00Z" }
---

* **Decision:** generate everything in code from map data plus hand-written styles for landmark buildings.
* **Why:** accurate positions, a consistent cartoony look, small download, no licensing trouble.
* **Trade-off:** building heights and colours are judged by eye and can be wrong.
