// Which shader programs may be drawn with, and which are still with the compiler.
//
// A browser links programs beside the page. But the first question about one (three.js asks for its uniforms at the first draw)
// waits until that is done, and the page stands still with it, for seconds on a slow machine. So nobody asks too early:
//
//   programs.poll()          before each frame (engine.js): asks the compiler, without waiting, and returns how many programs it still has
//   programs.gate = true     while the frame is drawn: a mesh of the world or the room whose program was not ready by then is left out of it
//   await programs.settled() until there are none       await programs.drained()   until the graphics processor has done all we asked of it
//
// Scenes that others keep for themselves (the ink atlas, the falling snow, the frost on the pane) and stills for the postcard are never left
// out: many of them are drawn only once. There three.js waits, as always.
const LATER = { name: 'later' }; // thrown by a program that is not ready, caught by the mesh that wanted it
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
/** Has the graphics processor come as far as this mark? Waits for nothing. (A lost context answers yes as well.) */
const passed = (gl, mark) => gl.clientWaitSync(mark, gl.SYNC_FLUSH_COMMANDS_BIT, 0) !== gl.TIMEOUT_EXPIRED;

export class Programs {
  /** engaged(): true while questions would have to wait for a picture that is still being drawn. */
  constructor(renderer, scenes, engaged = () => false) {
    this.renderer = renderer;
    this.gl = renderer.getContext();
    this.engaged = engaged;
    this.gate = false;
    this.left = 0; // left: meshes left out since the last look
    this.scenes = new Set([...scenes, null]);
    this.ours = false; // null: three.js draws shadows without naming a scene
    this.waiting = new Set();
    this.log = []; // { p, link }: how long each was with the compiler, for tools/perf.mjs
    const draw = renderer.renderBufferDirect;
    renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      this.ours = this.scenes.has(scene);
      try {
        draw.call(renderer, camera, scene, geometry, material, object, group);
      } catch (e) {
        if (e !== LATER) throw e;
        this.left++;
      }
    };
    this.watch();
  }
  /** Hear of every program three.js makes. Call it again for a new context: three.js starts a new list then. */
  watch() {
    this.waiting.clear();
    this.beside = this.renderer.extensions.has('KHR_parallel_shader_compile'); // the compiler can be asked how far it is
    const x = this.renderer.extensions,
      { get } = x;
    // three.js asks for this one as well, and warns in the console where it is missing
    if (!x.quiet) {
      x.quiet = true;
      x.get = (name) => (x.has(name) ? get(name) : null);
    }
    // Two questions three.js would ask in the middle of the first draws, where the answer waits for every compiler. It remembers what it has heard.
    this.renderer.capabilities.getMaxAnisotropy();
    this.renderer.extensions.has('WEBGL_multi_draw');
    const { programs } = this.renderer.info,
      push = programs.push;
    programs.push = (p) => {
      this.#sent(p);
      return push.call(programs, p);
    };
  }
  #sent(p) {
    const { gl } = this,
      ask = p.getUniforms,
      job = { p, ask, at: performance.now(), fence: null };
    // a mark in the queue right behind the linking
    if (!this.beside) {
      job.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    p.getUniforms = () => {
      if (this.gate && this.ours && !job.done) throw LATER;
      if (job.fence && !job.done) gl.deleteSync(job.fence);
      job.done = true;
      p.getUniforms = ask;
      this.waiting.delete(job);
      return ask.call(p); // it writes down on itself what the compiler had to say
    };
    this.waiting.add(job);
  }
  #ready(job) {
    const { gl } = this;
    if (job.done || !job.p.program || gl.isContextLost()) return true;
    if (this.beside ? !job.p.isReady() : !passed(gl, job.fence)) return false;
    if (job.fence) gl.deleteSync(job.fence);
    job.done = true;
    job.p.getUniforms = job.ask;
    job.p.getUniforms();
    job.p.getAttributes(); // nothing left that a draw would have to wait for
    this.log.push({ p: job.p, link: performance.now() - job.at });
    return true;
  }
  poll() {
    if (this.waiting.size && !this.engaged()) for (const job of this.waiting) if (this.#ready(job)) this.waiting.delete(job);
    return this.waiting.size;
  }
  async settled(patience = 20000) {
    for (const t = performance.now(); this.poll() && performance.now() - t < patience;) await rest(6);
  }
  /** Unlike gl.finish() this holds up nobody. */
  async drained(patience = 20000) {
    const { gl } = this;
    if (gl.isContextLost()) return;
    const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0),
      t = performance.now();
    gl.flush();
    do await rest(4);
    while (!gl.isContextLost() && !passed(gl, mark) && performance.now() - t < patience);
    gl.deleteSync(mark);
  }
}
