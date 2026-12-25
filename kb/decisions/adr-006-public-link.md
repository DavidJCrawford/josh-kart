---
type: Decision
title: "ADR-006 Public link, few personal details"
description: "The owner chose to publish the game and its repository, so personal details are kept to a first name."
tags: [adr, privacy]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-25T00:00:00Z" }
---

* **Decision:** public repository, published on GitHub Pages. The owner chose this on 2026-12-25 over a separate repository for the build, or not publishing.
* **History:** the first version was private. GitHub Pages needs a public repository on the owner's plan.
* **Risk accepted:** anyone with the link can connect a first name to a street.
* **Limits:** no house number, surname, address or photos in the game or the repository. The share picture has no place names or link, and search engines are asked not to index the page.
* **To undo:** turn off Pages and make the repository private again.
