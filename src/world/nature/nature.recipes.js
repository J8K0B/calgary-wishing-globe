// See core/works/bench.js: how the workshop makes again what these systems made by themselves.
export default (twin) => ({
  spruce: async (i) => (await import('./spruces.system.js')).spruce(twin, i),
  poplar: async (i) => (await import('./poplars.system.js')).poplar(twin, i),
  owl: async () => (await import('./lib/owl.js')).buildOwl,
  forest: async (list) => (await import('./forest.system.js')).thicket(list),
  shrubs: async (o) => (await import('./undergrowth.system.js')).shrubs(o),
});
