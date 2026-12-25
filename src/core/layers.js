// three.js layers used across the app.
export const LAYER = {
  MAIN: 0, //    seen by the main camera (default)
  REFLECT: 1, // also drawn, cheaply, in the river's reflection
  SOLID: 2, //   drawn once from above: catches snow, casts contact occlusion, stops the camera
  SHADOW: 3, //  casts shadows. Only objects on this layer do (set castShadow too)
};
