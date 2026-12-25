---
type: Technical Note
title: "Ground from signed-distance masks"
description: "How one plane shows crisp roads at any distance and also drives the physics."
tags: [rendering, physics]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-22T00:00:00Z" }
---

* Each pixel stores distance to the nearest asphalt, path or building edge, so the shader can draw a sharp edge at any zoom from a 24 cm grid.
* The same bytes answer "what surface is the car on", so what you see is what you drive on.
* Images are decoded through 512 px canvas tiles because some phones silently paint nothing on very large canvases (learned on School Kart).
