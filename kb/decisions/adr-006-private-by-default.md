---
type: Decision
title: "ADR-006 Private by default"
description: "The game shows a child's name and home, so nothing is published without the owner's say-so."
tags: [adr, privacy]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-25T00:00:00Z" }
---

* **Decision:** private repository, no GitHub Pages, no deploy workflow, and search engines told not to index any build.
* **Why:** the game ties a child's first name to a recognisable house on a named street. A GitHub Pages site is public even when its repository is private.
* **Also:** no house number, surname or address in the game, and the share picture has no place names or link.
* **If it is ever published:** rename the game, drop "Josh's Pit Lane", and consider starting the lap from the corner.
