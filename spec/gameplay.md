# Gameplay

## Race
- Three karts, one lap, about 1.9 km. It starts and finishes under the same arch at the end of Maia Place. A good lap is about a minute. The player starts at the back of the grid.
- Three-lamp countdown, GO at 3.0 s. Throttle pressed in the last 0.25 s before GO gives a start boost.
- Four timing splits (School run, Hare Puke Dr, McCorquindale Dr, Home). With a ghost, each split shows the gap.
- After the finish the kart brakes itself to a stop in the turning circle, facing the house.
- Progress is followed along the route, so cutting across the grass does not count. After 5 s well off the route a hint suggests the reset key, which puts the kart back at its last progress.
- The standing (1st, 2nd, 3rd) shows during the race and on the results, with a trophy for a win.
- The best lap is saved as a ghost and replayed as a faint kart.

## The kart
One cartoon kart, no picker: the Race button goes straight to the grid. The garage offers six colours, a nickname (Josh by default), ghost and sound. The driver leans into corners.

## Rivals
Two computer-driven karts, blue and green (yellow steps in if the player picks one of those). They use the player's own physics: they slide, get bumped, hit traffic and collect boosts. They pick the clearest line past anything slower.

They keep the race close. A rival well ahead eases off (down to 62% of top speed, with gentler cornering) and one that has dropped behind pushes (up to 115%). They corner harder than most players. A quick, clean lap is a photo finish; an ordinary one usually loses by about a second; a slow one finishes within about three. After finishing they park in the turning circle. Tuning is in `RIVAL` in `game/rivals.ts`.

Karts bump each other apart. Only an energy ball spins one out.

## Boosts
| Boost | How | Effect |
|---|---|---|
| Boost pad | Drive over the orange arrows (13 round the lap) | 36% faster for 0.9 s |
| Slipstream | Stay close behind another kart for a second | 20% faster for 0.9 s |
| Mini-turbo | Hold drift, let go | 25% or 34% faster |
| Perfect start | Throttle just before GO | 30% faster for 0.9 s |

Pads also carry the kart over grass without slowing. A weaker boost never cancels a stronger one. Boosting karts shoot flames.

## Energy balls
Violet crystals float over the road at six spots round the lap, one at each, slowly turning above a pool of light. Each gives one energy ball, whatever place you are in, and a kart carries one at a time. Each kart can collect from the same crystal, which shows again after about a second. Fire with E, Enter, LB or the glowing button.

- A ball chases the nearest kart up to 95 m ahead, or up to 45 m behind if nobody is in front. It follows the road round bends.
- A hit bursts in a shock wave and spins the kart out for about a second. That kart is then safe for a while: 7 s for a rival, 11 s for the player.
- Traffic in a ball's way is thrown aside, and so are cars near a burst.
- The player's balls are blue. The rivals fire pink ones, mostly at the player and at each other only when close. They only fire forwards.
- When one is coming the game beeps and shows "Look out!". It flies straight for the last 20 m, so a late swerve dodges it.

Tuning is in `BLAST` in `game/blasts.ts`.

## Finding the way
- A glowing blue line with moving chevrons runs from just in front of the kart to about 150 m ahead. It stops at the finish.
- The minimap paints the next 420 m in the same blue.
- Orange cones close every road, car park and driveway that leaves the lap, except the turning circle at the end of Maia Place. They stand up again each race. Traffic and the secret award spots are not affected.
- Arrows are painted on the road before each turn.

## Camera
Locked third-person chase view, no toggle. About 7 m back and 3 m up, dropping back and widening with speed, leaning a little in corners. It never enters a building, and foliage near it dissolves.

## Handling
Quick and very grippy, to suit tight suburban corners. Top speeds: asphalt 41 m/s (148 km/h), footpath 36, gravel 26, grass 22. Boosts go past 200 km/h. Hold drift through a corner for a mini-turbo (0.7 s blue, 1.4 s orange).

## Traffic
Ten slow cars drive the lap keeping left. Instead of turning into Maia Place they carry on along Borman Road, so the finish is clear. They brake for the karts and each other. Hitting one earns a toot and shunts it (below).

### Shunting
Any other car, in traffic or parked, is shoved, spun, rocked and thrown aside when hit, harder the faster the impact. A nudge barely moves it; a 100 km/h hit from behind sends it 20 to 40 m, usually off the road. Nothing flips or gets damaged. Shunted cars knock into other cars and stop at walls, trees and fences. Traffic sits for about a second, then steers back to its lane. Parked cars stay where they end up until the next race. The player loses up to about two thirds of the closing speed. Traffic ignores touches under 2 m/s.

Everything runs in the fixed step, so races are repeatable.

## Secret awards
| Award | How |
|---|---|
| 🍦 Ice Cream! | Drive to the dairy at the Borman Road shops; an ice cream rides on the kart |
| 🏠 Home Before It Melts! | Finish the lap carrying it |
| 🎒 Drop-off Champion! | Stop properly in the school drop-off lane |
| 🛝 Playtime! | Drive to the playground south of the school |
| 😵 Dizzy! | Go twice round the roundabout in one go |

## Controls
Keyboard, gamepad and touch. Touch devices get a two-way pad and Gas, Brake and Drift buttons, an energy ball button when there is one to fire, and a prompt to turn a phone sideways.
