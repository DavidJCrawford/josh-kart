---
type: Technical Note
title: "Kart physics"
description: "How the kart was tuned for tight suburban streets."
tags: [physics, tuning]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-25T00:00:00Z" }
---

* Same arcade model as Innovation Kart at 120 Hz: grip, drift and mini-turbo, circle-versus-shape collisions.
* Top speed on asphalt is 32 m/s, down from 39, with more grip and faster steering, because the lap is short and has many right-angle corners. The tightest bend on the route is about 8 m radius.
* Autopilot lap: 1:16.45, including shunting slow traffic out of the way.
* **Shunting other cars** is a small rigid-body step on the flat: impulse with 30% bounce, tyre drag of 7 m/s², spin from where the hit lands. Car against car uses three circles along each car.
* A square hit from behind also throws the car sideways (42% of the shove), so it does not end up in the way again.
