# Sim Remote

Control Microsoft Flight Simulator 2024 or 2020 from a web page on your PC, phone or tablet.

## Get it

1. [Download SimRemote.exe](https://github.com/abelbigelow11-boop/sim-remote/releases/latest/download/SimRemote.exe).
2. Run it. Windows may say it doesn't recognize the app, because it isn't code-signed: choose **More info**, then **Run anyway**.
3. If Windows Firewall asks, allow **private networks**. Phones and tablets need this.
4. Start Flight Simulator and load into a flight. The page connects by itself.

To use a phone or tablet, open the **Phone & settings** tab on the PC and scan the code.

Nothing needs installing in the simulator. Keep the Sim Remote window open while you fly.

## The web site

The controls are also at <https://abelbigelow11-boop.github.io/sim-remote/>. Running Sim Remote opens the site and connects it, so the PC, the example and phones all show the same page and the same landings. Without internet it opens its own copy instead (`-local` always does). If the browser asks to reach your local network, choose **Allow**. On a phone, the site sends you to the PC's own address, because browsers don't let a secure site talk directly to a PC on your Wi-Fi.

GitHub Pages must publish from **main** and **/ (root)**. If you fork this, change `siteOrigin` in `main.go` to your own site.

## What it controls

| Tab | Controls |
| --- | --- |
| Fly | Stick, rudder, throttle, brakes, gear, flaps, trim |
| This plane | Extras that suit the aircraft you're flying |
| Landings | A score for every touchdown, with the reasons, and your past landings |
| Map | Jump to any point, onto a runway, or lined up on approach |
| Friends | Add pilots, see each other live on the map, teleport next to them and send quick messages |
| Challenges | A new landing challenge every week, plus ones pilots make from the Map tab, with engine failures, stuck ailerons or flaps, and wind |
| Leaderboard | Everyone's best landings: all airplanes, by plane and by challenge |
| Account | Username and password only. Sign in on the PC and the phone, and the phone finds the PC |
| Autopilot | Modes, heading, altitude, climb rate, speed |
| Gear & flaps | Gear, flaps, spoilers, parking brake, trim |
| Engines & power | Throttle per engine, propeller, mixture, start, electrics, ice protection |
| Lights, Radios | Every light; COM, NAV, squawk, altimeter |
| Sim & ground | Pause, time speed, camera, pushback, jetway, fuel |
| Cockpit | The aircraft's own switches, read from the simulator |
| All commands | Any simulator command by name, saved as buttons |

## Aircraft profiles

The aircraft is recognized automatically. `web/profiles.js` has one line per aircraft; anything
without a line gets the Basic profile, which adapts to what the aircraft reports about itself.
If an aircraft is recognized wrongly, pick its profile at the bottom of **This plane**.

## Good to know

- A real joystick or throttle fights the on-screen one. Leave it centred, or unplug it.
- Some add-on aircraft use their own systems and ignore standard commands. Try the **Cockpit** tab.
- If a phone loses its connection, the stick, rudder and brakes are released.
- Devices other than the PC need the six-digit PIN. Traffic stays on your own network, unencrypted; don't forward the port to the internet.
- Flight Simulator has no supported way for other apps to set the weather. Challenges with wind tell you what to set, and check it when you land.
- Challenge failures end when you land, jump somewhere else or choose **End failures**. A failed engine still has to be restarted.
- Flight Simulator on Xbox is not supported.

## Accounts and scores

The website keeps accounts, scores and challenges in a Firebase project (`web/online.js`). The key in that file only names the project; `firebase/database.rules.json` decides who can do what, and has to be pasted into **Realtime Database, Rules** in the Firebase console whenever it changes. Scores come from each pilot's own PC, so the rules block impossible ones but can't prove a landing happened. To remove one, delete it under `boards` in the console's **Data** tab.

## Data

Airports and runways come from the public-domain [OurAirports](https://ourairports.com/data/) data (`tools/airports.py` rebuilds the list). The map uses [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright), and needs internet access. Ground heights come from [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) on AWS, so that jumps start above the mountains.

## Build it yourself

With [Go](https://go.dev) installed, run `./build.sh`. It also makes `SimRemote.zip`, with the app, a shortcut to the website and instructions, ready for mod sites. To publish a version, create a release on GitHub with a new tag such as `v1.0.1`; the app is built and attached a few minutes later.
`tools/mocksim` is a stand-in simulator for testing: `go run ./tools/mocksim`, then `go run . -sim 127.0.0.1:5111`.

Open-source parts and their licenses are listed in `web/licenses.txt`.

Not affiliated with or endorsed by Microsoft or Asobo Studio.
