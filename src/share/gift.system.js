import { checkFirstName } from '../../shared/names.js';

// A gift arrives freshly shaken: the snow is thrown up while the frost still covers the glass, so that it falls thickly when the
// friend first sees in. (`how: 'egg'`: it was not the hand of whoever is looking now, and is not counted as theirs.)
export default {
  id: 'gift',
  order: 90,
  init(ctx) {
    let timer = 0;
    const off = ctx.bus.on('ready', () => {
      if (ctx.flags.gift && ctx.owner && !ctx.owner.mine && checkFirstName(ctx.flags.gift).ok)
        timer = setTimeout(() => ctx.shake(1, { how: 'egg' }), ctx.calm ? 60 : 900);
    });
    return {
      dispose() {
        off();
        clearTimeout(timer);
      },
    };
  },
};
