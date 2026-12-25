---
type: Technical Note
title: "Kart physics"
description: "How the kart was tuned for tight suburban streets."
tags: [physics, tuning]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-25T00:00:00Z" }
---

* Same arcade model as Innovation Kart at 120 Hz: grip, drift and mini-turbo, circle-versus-shape collisions.
* Top speed on asphalt is 41 m/s. The first version used 32 m/s (115 km/h) and was too easy. Acceleration, brakes, grip and steering went up with it, because the lap has many right-angle corners. The tightest bend on the route is about 8 m radius.
* Autopilot laps: 60 to 67 s depending on how hard it corners and how often it is hit (1:16 in the first version). It does not steer round traffic. Raising the speed reset saved best times and ghosts (`TRACK_VERSION`).
* **Shunting other cars** is a small rigid-body step on the flat: impulse with 30% bounce, tyre drag of 7 m/s², spin from where the hit lands. Car against car uses three circles along each car.
* **Rival pacing**, measured with autopilots that never dodge a ball or steer round traffic: quick ones (60 s) lose by under 0.1 s, decent ones (62 s) by 0.2 to 0.9 s, and one limited to 80% speed (75 s) by about 3 s. With one ball per crystal the rivals are hit less, so they ease off more when far ahead than before.
* **Dodging**: homing at the player at 3 m/s across the road and stopping 20 m out makes a late swerve work on a straight; at 4.5 m/s with no cut-off every ball hit.
* A square hit from behind also throws the car sideways (42% of the shove), so it does not end up in the way again.
