// How the workshop makes what stands on the floor of the Dome (core/works/bench.js, uses/lib/forge.js).
const SETS = import.meta.glob('./uses/*.js');

export default () => ({ use: async (id) => (await SETS[`./uses/${id}.js`]()).default });
