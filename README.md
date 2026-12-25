# Calgary Wishing Globe

A snow globe on a desk at night, with Calgary inside it. The Saddledome stands in the middle, the Rockies are behind it, and the last days of 2026 are going by. Give your first name, look around, and vote on what the Dome should be next.

![The globe on its desk](docs/shots/desk-1440x900.jpg)

The Dome is one of a kind, and there is room for a lot of life under that roof. Behind the twelve doors of the ballot are a home for music, a year-round sports house, a Stampede breakfast that never ends, and nine more. Open a door, and the Dome becomes it while you watch. Every ballot keeps one more lamp burning on the rim. When the year turns, the hat goes round, and one voter wins a snow globe made only for them.

| | |
|---|---|
| ![The Dome, with downtown and the Rockies behind it](docs/shots/dome-1440x900.jpg) | ![The Calgary Tower and downtown at dusk](docs/shots/downtown-1440x900.jpg) |
| ![The Flames and the Lightning on the ice, seen through the clear roof](docs/shots/game-1440x900.jpg) | ![The ballot with its twelve doors](docs/shots/ballot-1440x900.jpg) |
| ![A Stampede breakfast on the floor of the Dome](docs/shots/breakfast-1440x900.jpg) | ![The midway and the big wheel](docs/shots/midway-1440x900.jpg) |
| ![The rodeo, with a rider in the chute](docs/shots/rodeo-1440x900.jpg) | ![Olympic Plaza, as it was in 1988](docs/shots/plaza-1440x900.jpg) |

Everything you see and hear is made in code. There is no model, picture, sound file or video in the project. It is drawn live with [three.js](https://threejs.org).

- [`docs/KEEPING.md`](docs/KEEPING.md): for whoever runs it, with the ballots, the draw and the settings
- [`docs/SECRETS.md`](docs/SECRETS.md): all 42 secrets and how to find them. Spoilers live only there
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): how it is put together

## Run it

You need Node 22.12 or later.

```sh
npm install
npm run dev                      # to work on it: http://localhost:5173
npm run build && npm start       # the real thing: http://localhost:3000, page and votes on one port
npm test
```

There is a `Dockerfile` as well. `docs/KEEPING.md` has the two lines for it.

## Put it online

**For a real vote it needs a server.** Any host that runs Node or a container and has a disk that stays will do. The ballots are plain CSV files on that disk. The server closes the vote at midnight in Calgary on New Year's Eve and draws the name by itself.

On a static host such as Vercel or GitHub Pages the globe works too, but each visitor then has a hat of their own. Their vote stays in their browser, nobody counts it and nobody is drawn. The page says so.

Before you send the link around, set these three. The page `/draw`, which explains the draw to your voters, shows them:

```sh
SPONSOR_NAME="Who holds the draw"  SPONSOR_CONTACT="how to reach them"  RULES_URL="https://where.the/rules-are"  npm start
```

## What you can do in there

| | Mouse and keyboard | Finger |
|---|---|---|
| Turn the globe | drag, arrow keys | drag |
| Step inside, and out again | wheel, `+` and `-` | pinch |
| Touch a thing | click, or `Tab` and `Enter` | tap |
| Fly to a thing | double-click | tap twice |
| Shake | `Space`, a hard flick, the Shake button | a hard flick, the Shake button, or the phone itself once Tilt is on |
| Step back | `Escape`, and `Home` for the whole globe | the ticket at the top right |

**A walk** shows you around if you would rather lean back. It takes 2, 5 or 10 minutes, and you can take the reins at any moment.

**The Brand Book** has a page for each of the 42 secrets. Whoever finds one burns its brand into the leather. On the Stampede grounds, on the ice, up the Tower and in the winter of 1988, there is something to find.

**Come back tomorrow.** The announcer in the booth has one fortune card a day. A coyote brings postcards. The magpie sits somewhere else every morning, the weather is new, and whoever comes several days in a row finds a small gift now and then. On New Year's Eve it is worth being there at midnight.

No sound comes out of it until you ask for it. It has captions, a calm mode, a description of the scene in words, and it can be used with a keyboard alone.

## See a certain moment

Add these to the address. They can be combined.

| | |
|---|---|
| `?guest=Riley` | skips the door with a visitor who leaves nothing behind |
| `?time=2026-12-31T23:59:30` | the globe believes it is this moment, in Calgary's time |
| `?demo=1` | a hat that is filling up, without a server. `voted`: the hat has gone round and it was somebody else. `won`: it was you |
| `?egg=tower-flame` | brings one secret about. The names are in `docs/SECRETS.md` |
| `?walk=short`, `medium`, `full`, `new-year`, `off` | begins that walk, or does not offer one |
| `?tour=1` | a film of about a minute through the whole globe |
| `?days=7` | pretends you have come seven days in a row |
| `?quality=low`, `medium`, `high` | keeps the picture at that level |
| `?calm=1` | calm mode |
| `?seed=42` | fixes what changes from day to day |
| `?store=local` | keeps everything in this browser although there is a server |
| `?debug=1` | frame rate, draw calls and triangles |

A good one to start with: `/?guest=Riley&demo=1&time=2026-12-31T23:59:12`

## Change it

- **The choices on the ballot** are in `shared/uses.js`: names, one line each, and what is said when the Dome changes. Keep the ids once people have voted.
- **The secrets**, their riddles and their stories are in `src/eggs/catalog.js`.
- **Colours** are in `src/core/palette.js`, **places** in `src/core/layout.js`.
- **The end of the vote** is `CHANGEOVER_AT`, a setting of the server.

A picture of what you are working on: `node tools/shot.mjs --pieces tower --views "az=20 el=8 d=5 hour=18"`. A picture of the real page: `node tools/app.mjs --url "/?guest=Riley" --size 390x844,1440x900`. Both need Playwright and a running `npm run dev`.

## Before it goes further than friends and family

- **Names and marks.** The Flames, the Lightning, Hidy and Howdy, the Stampede and the buildings of downtown belong to somebody. This is a fan's globe, drawn from scratch and with love, and nobody named here had a part in it. For anything public or commercial, ask first.
- **The draw.** `/draw` tells people how the draw works. It is not a set of rules and no legal advice. Somebody who knows prize draws in Canada should read yours.
- **The prize.** The globe asks the winner what should be in it and what its plaque should say. Whether it becomes a globe to hold or one to open in a browser is up to you, and so is making it.
