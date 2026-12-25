---
okf_version: "0.3"
title: Flagstaff Racers knowledge base
description: Facts and decisions behind Flagstaff Racers. Read it before changing the game or the specs.
license: MIT
---

# Site

* [Maia Place, Flagstaff, and Te Ao Mārama School](site/route-and-place.md) - The real place the lap is set in, and what the buildings look like.
* [Map data and imagery rules](site/map-data.md) - OpenStreetMap is the only shipped source; Street View was looked at, never copied.

# Tech

* [Ground from signed-distance masks](tech/ground-masks.md) - How one plane shows crisp roads at any distance and also drives the physics.
* [Trees, dappled light and view-blocking leaves](tech/foliage.md) - How trees are drawn cheaply and why leaves dissolve near the camera.
* [Kart physics](tech/kart-physics.md) - How the kart was tuned for tight suburban streets.
* [Car models](tech/car-models.md) - What the kart and the other cars follow, and how they are drawn cheaply.

# Platform

* [Target: M-series MacBook](platform/macbook-target.md) - What the main device allows, compared with School Kart's Chromebook.

# Decisions

* [ADR-001 Build the world from OpenStreetMap with generated models](decisions/adr-001-osm-and-generated-models.md) - No imagery, no downloaded models.
* [ADR-002 Locked third-person camera](decisions/adr-002-locked-chase-camera.md) - The view is always behind the car.
* [ADR-003 Joke business names](decisions/adr-003-joke-names.md) - Shop signs are made up, with no real names or logos.
* [ADR-005 Guide line ahead of the car, cones on side roads](decisions/adr-005-guide-line-and-cones.md) - How players find the lap on real roads with many turnings.
* [ADR-006 Public link, few personal details](decisions/adr-006-public-link.md) - Published by the owner's choice, with no surname, house number or photos.
