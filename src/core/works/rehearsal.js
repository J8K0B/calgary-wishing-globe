// Nothing goes on stage unprepared: every mesh is drawn once, unseen, into a stamp of 8 x 8 pixels before the visitor can come across it.
// That compiles its program and uploads its buffers, a few things at a time, so no move of the camera ever waits for either.
//
//   await rehearsal.run(scene, { hidden: false })     what can be seen now; hidden: true (default) everything that hangs in the scene
//
// Run it again whenever something has been added: what is known already costs nothing.
const WINGS = 31; // a layer of its own for these draws
const nextFrame = () => new Promise((r) => (document.hidden ? setTimeout(r, 16) : requestAnimationFrame(() => r())));
const drawable = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && o.geometry?.attributes?.position;
/** What decides, apart from the material, which program three.js picks. */
const kind = (o, m) =>
  `${m.uuid}|${m.version}|${+!!o.isInstancedMesh}${+!!o.isBatchedMesh}${+!!o.isSkinnedMesh}${+!!o.instanceColor}${o.castShadow ? (o.customDepthMaterial?.uuid ?? 1) : 0}|${Object.keys(o.geometry.attributes).length}`;

export class Rehearsal {
  // times: [materials, ms until linked, ms of the first draw], for tools/perf.mjs
  constructor(engine) {
    this.engine = engine;
    this.stamp = null;
    this.turn = Promise.resolve();
    this.times = [];
    this.forget();
  }
  /** After a lost context: programs and buffers are gone. */
  forget() {
    this.known = new Set();
    this.sent = new WeakSet();
  }

  /** One at a time. Resolves with the number of meshes drawn. */
  run(scene, o) {
    return (this.turn = this.turn
      .then(() => this.#run(scene, o))
      .catch((e) => {
        console.error('[rehearsal]', e);
        return 0;
      }));
  }

  async #run(scene, { hidden = true, slice = 8, patience = 20000, pause = null } = {}) {
    const { engine } = this,
      { programs, software } = engine,
      list = [];
    const take = (o) => {
      if (!drawable(o)) return;
      const kinds = [o.material]
        .flat()
        .map((m) => kind(o, m))
        .filter((k) => !this.known.has(k));
      if (!kinds.length && this.sent.has(o.geometry)) return;
      for (const k of kinds) this.known.add(k);
      list.push({ o, kinds, fresh: kinds.length, size: o.geometry.attributes.position.count });
      this.sent.add(o.geometry);
    };
    if (hidden) scene.traverse(take);
    else scene.traverseVisible(take);
    if (!list.length || engine.lost) return 0;
    if (software) {
      // here a program is only finished at its first draw, and that takes up to seconds: a few at a time, in turn with the pictures; all at once while there is no picture yet, one by one when someone is watching
      const fresh = list.filter((it) => it.fresh),
        n = pause ? 1 : engine.curtain ? 99 : 6;
      let t = performance.now(),
        next = fresh.slice(0, n),
        asked = false;
      for (let i = n; next.length; i += n) {
        const batch = next;
        next = fresh.slice(i, i + n);
        while (pause?.() && !engine.curtain) await new Promise((r) => setTimeout(r, 500)); // behind the curtain nobody is watching, and it only goes up when this is through
        if (!asked) await engine.alone(() => this.#draw(scene, batch));
        await programs.settled(patience);
        if (engine.lost) return 0;
        while (engine.busy) await engine.busy;
        const u = performance.now();
        // the linker has threads of its own: it can go ahead with the next ones meanwhile
        await engine.alone(() => {
          this.#draw(scene, batch);
          asked = !pause && next.length > 0;
          if (asked) this.#draw(scene, next);
        });
        this.times.push([batch.map((it) => it.o.material.name || it.o.name).join(' '), u - t, performance.now() - u]);
        // a picture between two of them, or the globe would stand still until all are done
        if (pause && !engine.curtain) await engine.shown();
        t = performance.now();
      }
      return list.length;
    }
    let t = performance.now();
    const breathe = async () => {
      if (performance.now() - t > slice) {
        await nextFrame();
        t = performance.now();
      }
    };
    // asks for the programs: the gate keeps the mesh itself out
    for (const it of list)
      if (it.fresh) {
        this.#draw(scene, [it]);
        await breathe();
      }
    await programs.settled(patience);
    t = performance.now();
    for (let i = 0; i < list.length;) {
      // now they are drawn, and with that uploaded
      const batch = [];
      let load = 0;
      do {
        batch.push(list[i]);
        load += list[i++].size;
      } while (i < list.length && load + list[i].size < 60000);
      if (engine.lost) return 0;
      this.#draw(scene, batch);
      await breathe();
    }
    return list.length;
  }

  /** Send a new mesh to the graphics card before it can be seen. Its program is known, so three of its corners are enough. */
  upload(o) {
    if (this.engine.software || !drawable(o) || this.engine.lost || this.sent.has(o.geometry)) return; // a processor that draws by itself has nowhere to send it
    const { drawRange: d } = o.geometry,
      { start, count } = d;
    this.sent.add(o.geometry);
    d.start = 0;
    d.count = 3;
    this.#draw(this.engine.scene, [{ o, fresh: 0 }]);
    d.start = start;
    d.count = count;
  }

  #draw(scene, batch) {
    const { engine } = this,
      { renderer, camera } = engine,
      sun = engine.sun.shadow.camera,
      inside = scene === engine.scene,
      saved = [];
    const stamp = (this.stamp ??= engine.target(8, 8, engine.samples)); // of the same make as the real picture, or another program would be compiled
    // the same lights too
    scene.traverse((o) => {
      if (o.isLight) o.layers.enable(WINGS);
    });
    for (const { o } of batch)
      for (let q = o; q && q !== scene; q = q.parent) {
        saved.push(q, q.visible, q.layers.mask, q.frustumCulled);
        q.visible = true;
        if (q === o) {
          q.layers.enable(WINGS);
          q.frustumCulled = false;
        }
      }
    const { mask } = camera.layers,
      wings = sun.layers.mask,
      bg = scene.background,
      target = renderer.getRenderTarget(),
      gate = engine.programs.gate;
    camera.layers.set(WINGS);
    sun.layers.set(WINGS);
    scene.background = null;
    engine.programs.gate = true;
    const shade = inside && batch.some((it) => it.fresh && it.o.castShadow),
      due = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = shade;
    renderer.setRenderTarget(stamp);
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(target);
      renderer.shadowMap.needsUpdate = due;
      camera.layers.mask = mask;
      sun.layers.mask = wings;
      scene.background = bg;
      engine.programs.gate = gate;
      if (shade) engine.shadowDirty = true;
      for (let i = saved.length - 4; i >= 0; i -= 4) {
        const q = saved[i];
        q.visible = saved[i + 1];
        q.layers.mask = saved[i + 2];
        q.frustumCulled = saved[i + 3];
      }
    }
  }
}
