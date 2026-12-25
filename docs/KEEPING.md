# For the keeper

You run the globe, look after its hat, and send somebody a snow globe in January. This page tells you how.

## Run it

Needs Node 22.12 or later. The server uses nothing but Node itself.

```sh
npm install
npm run build && npm start       # http://localhost:3000, the page and the API on one port
```

When it starts, the server says where it keeps the ballots, when the vote closes, and what the page `/draw` still has to be told. Read those lines once. Everything else it needs has a default.

With Docker:

```sh
docker build -t calgary-globe .
docker run -p 3000:3000 -v calgary-votes:/data calgary-globe
```

To open the files from outside the container, mount a folder instead: `-v "$PWD/data:/data"`. It has to belong to user 1000. The tools below run in the container as `docker exec <name> node server/tools/draw.js --look`.

Without a server the page still works. Put `dist/` on any static host, and each visitor has a globe in their own browser. Those ballots are not counted and nobody is drawn. The page says so.

### Behind a proxy

Browsers want HTTPS before they allow the share sheet, the clipboard and the tilt of a phone. Put any TLS proxy in front, let it pass `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host`, and set `TRUST_PROXY=1`. If two proxies stand in a row, it is `2`. If you forget, the server reminds you in its log: all visitors would then share one limit.

## Before you open the hat

- Say who holds the draw. Set `SPONSOR_NAME`, `SPONSOR_CONTACT` and `RULES_URL`. The page `/draw` shows them.
- Decide what the globe cannot decide for you: who may win, from what age and where, how far you will ship, and what the full rules say. `/draw` explains how the globe works. It is no legal advice and no set of rules. Somebody who knows prize draws in Canada should read yours.
- A winner has 30 days to answer. If you want another number, change `CLAIM_DAYS` in `shared/config.js` and build again, before anybody votes. The letter, the page `/draw` and the tools all follow it.
- See that the clock of the server is right. The vote closes by it, to the second.

## The files

`DATA_DIR` holds plain CSV files, in UTF-8 with commas. They are the source of truth. Edit one, and the globe follows at the next visit. A `README.txt` in the folder gives the same advice as this page.

| File | Columns |
|---|---|
| `ballots.csv` | `number, cast_at, changed_at, visitor_id, first_name, use, idea, why, status, flag` |
| `visitors.csv` | `id, created_at, first_name, tz, share_id, hat_check, letter_at` |
| `draws.csv` | `id, drawn_at, voters, visitor_id, first_name, status, shown` |
| `claims.csv` | `draw_id, sent_at, visitor_id, full_name, contact, inside, plaque, shown`: what the winner has sent. Personal |
| `protocol.csv` | `at, what, draw_id, number, id_hash, voters, closes_at, why`: what the globe has done. Please leave it as it is |
| `links.csv` | `visitor_id, friend_id, created_at` |
| `discoveries.csv` | `visitor_id, egg_id, found_at` |
| `sessions.csv` | `token_hash, visitor_id, created_at` |
| `erased.csv` | `id_hash, erased_at`: hashes of who has deleted everything, so that no old copy brings them back |
| `salt.txt` | the salt of the hashes. Without it nobody's hat check works any more |

- **The ballots can be read here before New Year.** The globe shows nobody how the vote stands, and the tools do not show you either. Whoever opens `ballots.csv` sees it all the same. `/draw` tells the voters so. If you would rather not know, leave the file closed.
- To take a ballot out of the count and out of the hat, write `void` in its `status`. Write `active` to put it back.
- `flag` is `care` when the words sound like somebody is in trouble, and `threat` when they would hurt somebody. The writer has already had a kind answer and the way to 9-8-8. A flag changes nothing: the ballot counts and can win. What to do about a threat is up to you.
- A cell that would start a formula (`=`, `+`, `-`, `@`) carries a leading `'`. So does what follows a comma, a semicolon or a line break inside a cell, for some spreadsheets begin a new cell there. It is taken off when the file is read.
- With a spreadsheet, import the file as UTF-8 with all columns set to "text", open it afresh each time, and save it as CSV. If an old copy is saved over newer rows, the globe brings the newer ones back, once. If you meant to delete them, do it a second time.
- A row that cannot be read costs its neighbours nothing. It is put aside as `<name>.unreadable-<time>.csv` for a week. If a whole file cannot be read when the server starts, the globe stays closed and the log says why. It opens by itself once the file is mended.

## How the vote is going

```sh
npm run tally
```

Until the vote has closed it says how many people have voted, and nothing about what for. Afterwards it lists every choice with its count. If ten or more ballots came within ten minutes, it says when: a school class does that, and so does a machine.

Nobody has to prove who they are, so somebody patient can vote more than once. One address may cast 64 first ballots at once and 12 an hour after that. If you find a stack of ballots with one handwriting, void all but one.

## The draw

**You do not have to do anything.** The server holds the draw by itself as soon as the vote has closed: every ballot that counts goes in once, and one comes out, picked with the random numbers that Node keeps for secret keys. The draw is written down before anybody hears of it. If the server is switched off at midnight, it draws when it is switched on again.

```sh
npm run draw -- --look                              # who was drawn, and has the winner answered?
npm run draw -- --redraw "did not answer in time"   # the prize goes back into the hat, and another name is drawn
```

1. **The winner is told in the globe**, by a letter. The globe has no address for anybody, so it cannot call. If weeks go by, a word in the place where you announced the vote helps: "Ballot number 57, please look into your globe."
2. **The winner answers there**: full name, a way to reach them, what should be inside the globe, a line for its plaque, and a short sum. It all goes into `claims.csv`, which only your account on this machine may read.
3. **You make the globe and send it.** The others see the winner's first name only if the winner has said yes to that.
4. **Then delete the row in `claims.csv`.** The draw stays as it is.

If nobody answers within 30 days, draw again. The reason goes into `protocol.csv`, so please name nobody in it. What the first winner may have sent is deleted, and whoever has been drawn once is not in the hat again. Before the 30 days are over, or after an answer, the tool asks you to add `--anyway`.

A draw cannot be changed by editing `draws.csv`. The globe puts the file right from `protocol.csv` and says so in the log. The same goes for the end of the vote: once the server has written it down, a `CHANGEOVER_AT` that lies in the past does not close the vote early, and after a draw nothing opens it again. To close earlier or later, set a time that is still to come and restart.

## Somebody wants to be forgotten

Everybody can delete themselves at the end of the globe's settings. If somebody has lost their hat check and asks you, look up the number of their ballot:

```sh
npm run erase -- 57          # whom would it be?
npm run erase -- 57 --yes    # deletes them from every file, for good
```

If it was the winner, the prize goes back into the hat and the globe draws another name.

## Backups

Copy the whole folder, with `salt.txt`. That is safe while the globe is open.

- Make one right after New Year, when the name has been drawn.
- If you ever go back to an older copy, stop the server first and **keep the newest `draws.csv`, `protocol.csv`, `claims.csv` and `erased.csv`**. The first two remember that the draw was held. If both are gone, the globe holds a new one. `erased.csv` keeps those out who have left.
- Old copies still hold people who have deleted themselves since, and perhaps a winner's address. Delete them when they have served their time.

## Rehearse New Year

Never in the real folder. Made-up voters live in a folder of their own:

```sh
DATA_DIR=./data/demo npm run seed:demo                          # 149 voters, and the hat checks of eight of them
DATA_DIR=./data/demo CHANGEOVER_AT=2026-01-01 npm start         # the vote is over, a name is drawn, the letters are out
```

Choose "I have a hat check" at the gate to come in as one of the eight. The globe remembers that this folder is a playground, and there the vote opens and closes as `CHANGEOVER_AT` says.

To see the letters in one browser, without touching any folder, add this to the address of the globe:

```
?store=local&guest=Riley&demo=won&time=2027-01-01T00:00:10        your ballot was drawn
?store=local&guest=Riley&demo=voted&time=2027-01-01T00:00:10      it was somebody else
?store=local&guest=Riley&demo=1                                   the days before, with a hat that is filling up
```

## Settings

Every setting is an environment variable with a default.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | |
| `HOST` | all addresses | |
| `DATA_DIR` | `./data` | where the files live |
| `CHANGEOVER_AT` | `2027-01-01T00:00:00-06:00` | when the vote closes and the name is drawn, one instant for everybody. Without a zone it is Calgary's time |
| `SPONSOR_NAME` | none | who holds the draw, for the page `/draw` |
| `SPONSOR_CONTACT` | none | how to reach them: an email address, a phone number, a link, or a postal address |
| `RULES_URL` | none | where the full rules are |
| `HELPLINE_URL` | `https://988.ca/` | the help that is offered to somebody whose words sound like a crisis, and always at the end of Settings |
| `TRUST_PROXY` | `0` | how many proxies stand in front of the server |
| `LIMIT_FIRST_BALLOTS` | `64, 12` | first ballots from one address: so many at once, then so many an hour. `off` takes the limit away |
| `LIMIT_SIGNUPS` | `80, 1200` | the same for new visitors |
| `LIMIT_CODES` | `64, 360` | the same for wrong hat checks |
| `RATE_LIMIT_SCALE` | `1` | multiplies every rate limit. `0` switches them off, for load tests |

**A crowd in one hall** shares one address on the wifi, and so do many phones of one carrier. For an evening with a few hundred people, start with `LIMIT_FIRST_BALLOTS="500, 300"`, and take it back afterwards.

## What is kept about a visitor

A first name, a time zone, a random id, the day they first came, the ballot, the secrets they found, whose globe they opened from a link, and hashes of a token and of the hat check. No email, no internet address, no analytics. The limits remember addresses only in memory, scrambled, until the server stops. Of the winner there is also what they have sent. When somebody deletes themselves, all of it goes from every file at once, and one salted hash stays in `erased.csv`.

## API

Same origin only, JSON, at most 16 KB a request. Visitor routes take `Authorization: Bearer <token>`.

```
POST   /api/visitors          {firstName, tz}         -> {visitorId, token, hatCheck, shareId}
POST   /api/sessions          {hatCheck}              -> {visitorId, token}
GET    /api/me                                        -> {visitor, ballot, outcome, discoveries}
DELETE /api/me                                        -> 204
PUT    /api/ballot            {use, idea?, why?}      -> {ballot}
POST   /api/letter            {}                      -> 204          the New Year letter was read
POST   /api/claim             {fullName, contact, inside, plaque, answer, shown}  -> {outcome}
POST   /api/discoveries       {eggId}                 -> 204
POST   /api/links             {shareId}               -> 204
GET    /api/globes/:shareId                           -> {firstName, since, brandCount, voted}
GET    /api/stats                                     -> {voterCount, visitorCount, closesAt, closed, results, winner}
GET    /api/health                                    -> {ok, version}
```

Errors are `{ "error": { "code", "message" } }`, and the messages can be shown as they are. Until the vote has closed, `results`, `winner` and `outcome` are `null`. No route tells anybody what somebody else has voted for, and none returns the winner's full name or address, to the winner either.
