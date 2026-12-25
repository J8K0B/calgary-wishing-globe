// When to keep quiet. The post, the gifts, the voices and whoever is out tonight all ask here before they begin, so that nobody talks into a ceremony,
// a walk, a photograph, or the last minutes of the year.
//
//   const may = manners(ctx);      may.free()    nothing is going on that belongs to somebody else
//                                  may.quiet()   and nobody is reading, writing or flying about either
//                                  may.midnight()  the turn of the year is near, or being made up for
//   inView(ctx, at, near)      whether something is near enough and well inside the picture: then the camera can stay where it is
const EVE = 4 * 60e3; // ms before midnight on New Year's Eve

export function inView(ctx, at, near) {
  if (!ctx.view.inside || ctx.rig.distanceTo(at) > near) return false;
  const p = ctx.rig.project(at);
  return p.visible && p.x > innerWidth * 0.18 && p.x < innerWidth * 0.82 && p.y > innerHeight * 0.14 && p.y < innerHeight * 0.76;
}

export function manners(ctx) {
  let photo = false;
  const dispose = ctx.bus.on('photo', ({ on } = {}) => {
    photo = !!on;
  });
  const midnight = () => {
    const c = ctx.systems.changeover,
      left = ctx.clock.msToChangeover();
    return !!(c?.due || c?.on) || (left > 0 && left < EVE);
  };
  const typing = () => !!document.activeElement?.matches?.('input:not([type=radio]):not([type=checkbox]):not([type=range]),textarea');
  const free = () => ctx.entered && !document.hidden && !photo && !ctx.ceremony.busy && !ctx.walk.busy && !midnight();
  return {
    midnight,
    free,
    quiet: () => free() && !ctx.ui.panel && !ctx.rig.busy && !typing(),
    dispose,
  };
}
