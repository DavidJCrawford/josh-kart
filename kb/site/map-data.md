---
type: Data Source
title: "Map data and imagery rules"
description: "OpenStreetMap is the only shipped source; Street View was looked at, never copied."
tags: [osm, licensing]
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-22T00:00:00Z" }
---

* Geometry comes from OpenStreetMap through the Overpass API, stored in `data/osm-flagstaff.json`. Licence: ODbL, attribution shown in the game.
* OpenStreetMap has building outlines, kerbs, car parks and the school's canopies here, but few heights, trees or house details.
* Street View and overhead imagery were viewed only to judge heights, colours and planting. No imagery is stored in the repository or the game.
* One-direction roads in the lap use nearly their full width, otherwise the empty half is coned off.
* Fences between back gardens are generated between neighbouring houses, not mapped.
* Coordinates: x = (lon - 175.2409) * 88055, z = -(lat + 37.72) * 111319.5, in metres.
