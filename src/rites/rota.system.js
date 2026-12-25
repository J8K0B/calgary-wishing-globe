import { extend } from '../core/services.js';
import { WHO, hint, nightOf, whose } from './rota/nights.js';

// Who is out tonight: the two bears on skates, the hound on his rounds, the roper under the lights, the train in its holiday lights, three coyotes on the hill or
// a balloon behind the Tower. One a night, by the date, the same for everybody (rota/nights.js). They are shown by whoever built them.
//
//   ctx.rota   is(id)        what a module asks when it decides whether to go out
//              tonight       'bears' 'hound' 'roper' 'train' 'coyotes' 'balloon'. Write to it to choose one yourself, null gives it back to the calendar
//              out           from dusk to dawn: the hours in which they show themselves without being asked
//              night         the number of the night. It begins at noon in Calgary
//              of(ms)        whose night that is
//              hint()        { who, text }: a few words about tonight, for the voice at the edge
//   events     'rota' { id, night } when another night begins      'rota:out' { id, out } at dusk and at dawn
//   ?rota=train              tonight it is the train
export default {
  id: 'rota',
  order: 41,
  init(ctx) {
    const { bus, clock } = ctx,
      asked = ctx.flags.params?.get('rota');
    let chosen = WHO.includes(asked) ? asked : null,
      night = 0,
      id = null,
      shown = null, // whoever has been told to go out
      wait = 0;
    const of = (ms) => (clock.seedOverride != null ? clock.daily('rota').pick(WHO) : whose(nightOf(ms)));
    const look = () => {
      const n = nightOf(clock.now());
      if (n === night && id) return;
      night = n;
      id = of(clock.now());
      bus.emit('rota', { id: chosen ?? id, night });
    };
    extend(ctx.rota, {
      of,
      get tonight() {
        return chosen ?? id;
      },
      set tonight(who) {
        chosen = who;
      },
      get out() {
        return (ctx.sky.sunAlt ?? 90) < -3 && !ctx.walk.busy; // the guided walk shows everybody in turn
      },
      get night() {
        return night;
      },
      hint: () => hint(chosen ?? id, night),
    });
    look();
    return {
      update(dt) {
        if ((wait -= dt) > 0) return;
        wait = 1;
        look();
        if (!ctx.entered) return;
        const who = ctx.rota.out ? ctx.rota.tonight : null;
        if (who === shown) return;
        const was = shown;
        shown = who;
        if (was) bus.emit('rota:out', { id: was, out: false });
        if (who) bus.emit('rota:out', { id: who, out: true });
      },
    };
  },
};
