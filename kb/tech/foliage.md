---
type: Technical Note
title: "Trees, dappled light and view-blocking leaves"
description: "How trees are drawn cheaply and why leaves dissolve near the camera."
tags: [rendering, trees]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-22T00:00:00Z" }
---

* Canopies are leaf cards with normals pointing out of the canopy, which gives soft rounded shading.
* Leaf shadows punch holes using noise measured along the sunbeam, so gaps line up through every layer and light reaches the road.
* **One canopy per tree.** The first version swapped to a different, lighter set of leaves beyond 52 m, and players saw trees change shape. Now the same leaves are drawn at every distance.
* **Hidden leaves only.** Between 75 and 130 m the 30% of leaf clumps with the most foliage around them, measured from 16 sides, shrink away one by one. Dropping half of them left see-through holes; enlarging the survivors changed the outline.
* **Steady thickness.** Each smaller copy of the leaf picture is rescaled to keep the same share of leaf after the alpha cut.
* **Steady shading.** Leaf shadows blend to an even shade before the edge of the shadow map reaches a tree.
* Trees are drawn nearest first, after the ground and buildings. This saved about a quarter of the frame on Innovation Kart's avenue. Shadows come from a separate light set of leaves.
* Only leaves directly between the camera and the car dissolve. Without this, low branches beside the road hide the kart.
