import { useById } from '../../../shared/uses.js';
import { atHat, atLamp, intoDome, overHat } from './views.js';

// What happens to a ballot once it is cast. The camera shows it for as long as the visitor lets it. When they have wandered off, everything happens in the
// same order without it, and when they have seen enough (skip), it happens at once.
//
// stage: { ctx, beat, stopped(), name, stub: the piece of paper in the air or null, step(name) }
const DUSK = 17.2; // the hour at which a lamp looks its best
const byDay = (ctx) => ctx.sky.night < 0.4;

/** The Dome becomes what was voted for. `begins` resolves when it starts to change: that is the moment for the words about it. `stands` when it is done. */
function reveal({ ctx, stopped }, use, ballot, seconds) {
  if (stopped()) return { begins: null, stands: null };
  let off = null;
  const turns = new Promise((r) => {
      off = ctx.bus.on('dome:use', ({ use: id, by }) => by === 'vote' && id === use.id && r());
    }),
    stands = Promise.resolve(ctx.dome.show(use.id, { by: 'vote', idea: ballot.idea, seconds })).finally(() => off?.());
  return { begins: Promise.race([turns, stands]), stands };
}

/** The first ballot of a visitor: into the hat, the Dome becomes it, and their lamp comes on. */
export async function firstVote(stage, ballot) {
  const { ctx, beat, stopped, stub, step } = stage,
    { rig, dome } = ctx,
    use = useById[ballot.use],
    eye = beat.guide(stopped, true);

  // the stub crosses the picture while the camera is still on its way, and is there when it arrives
  step('hat');
  dome.rest(); // the roof frosts over: what they have chosen is to be seen as if for the first time
  const over = overHat(ctx),
    there = eye.to(() => rig.focusOn(atHat(ctx), { seconds: 2.2 }));
  await beat.wait(0.35);
  await beat.within(3, Promise.all([there, stub?.fly(over, 2.3)]));
  const from = stub?.land(over) ? over : null;
  await beat.between(1.3, 4, ctx.hat.drop({ from, use: use.id, name: stage.name }));
  step('dropped');
  if (!stopped()) ctx.marquee.say(['THANK YOU', stage.name.toUpperCase()], 24);
  await beat.wait(0.7);

  // the roof clears once more, and this time it is for good
  step('dome');
  const into = eye.to(() => rig.focusOn(intoDome(ctx, use.id, { more: -0.12 }), { seconds: 2.6 }));
  await beat.wait(0.5);
  const { begins, stands } = reveal(stage, use, ballot, 75);
  await beat.within(4.5, Promise.all([into, begins]));
  if (!stopped()) ctx.say(use.becomes, { fresh: 4 });
  await beat.within(2.5, stands);
  if (!stopped()) {
    dome.crowd.cheer(0.8);
    if (!ctx.calm) eye.to(() => rig.focusOn(intoDome(ctx, use.id, { more: 0.26, dist: 5.6 }), { seconds: 7 })); // all around it, slowly
  }
  await beat.wait(6.6);

  // the lamp, which wants some darkness
  step('lamp');
  const dusk = !stopped() && byDay(ctx);
  if (dusk) ctx.sky.shift(DUSK, 4);
  await beat.within(
    4.2,
    eye.to(() => rig.focusOn(atLamp(ctx, ballot.number), { seconds: 3.4 })),
  );
  await beat.wait(0.5);
  const burns = dome.light({ number: ballot.number, name: stage.name });
  ctx.systems.vote.lamps(); // it is theirs from the first flicker on, and in the last hour of the year the others stay as they are
  await beat.between(0.9, 3, burns);
  dome.setHome(use.id, { idea: ballot.idea });
  step('burns');
  if (!stopped()) ctx.say(`Lamp ${ballot.number} is yours.`, { seconds: 4.2, fresh: 3 });
  await beat.wait(4.4);

  // from here on the visitor is on their own again, and the globe takes its time to go back to how it was
  if (!stopped()) {
    ctx.say(ctx.clock.turned ? 'Thank you for that.' : 'It stays on. The hat goes round at midnight on New Year’s Eve, Calgary time.', {
      fresh: 6,
    });
    if (eye.led) rig.homeIf(rig.taken);
  }
  eye.free();
  if (dusk) later(ctx, 16);
}

/** A change of mind. The number stays, and so does the lamp. */
export async function changedVote(stage, ballot) {
  const { ctx, beat, stopped, stub, step } = stage,
    { rig, dome } = ctx,
    use = useById[ballot.use],
    eye = beat.guide(stopped, true);
  step('hat');
  const into = eye.to(() => rig.focusOn(intoDome(ctx, use.id, { more: -0.1 }), { seconds: 1.6 }));
  await beat.within(1.6, stub?.fly(overHat(ctx), 1.1));
  stub?.land(null);
  const fell = ctx.hat.drop({ from: null, use: use.id, name: stage.name });
  step('dome');
  const { begins, stands } = reveal(stage, use, ballot, 60);
  await beat.between(0.6, 3, Promise.all([into, begins]));
  if (!stopped()) ctx.say(use.becomes, { fresh: 4 });
  await beat.within(2, Promise.all([stands, fell]));
  step('dropped');
  dome.setHome(use.id, { idea: ballot.idea });
  if (!stopped()) {
    dome.crowd.cheer(0.6);
    if (!ctx.calm) eye.to(() => rig.focusOn(intoDome(ctx, use.id, { more: 0.2, dist: 5.8 }), { seconds: 5.5 }));
  }
  await beat.wait(5.4);
  step('burns');
  if (!stopped()) {
    ctx.say(`Changed. Lamp ${ballot.number} is still yours.`, { fresh: 6 });
    await beat.wait(1.6);
    if (eye.led) rig.homeIf(rig.taken);
  }
  eye.free();
}

/** The hour comes back by itself, unless another show wants the dusk as well. */
async function later(ctx, seconds) {
  await new Promise((r) => setTimeout(r, seconds * 1000));
  if (ctx.sky.shifted && !ctx.ceremony.busy && !ctx.walk.playing) ctx.sky.shift(null, 9);
}
