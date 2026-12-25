// A dog who has found the warmest place in the room. In a frame of the street (spot).
/** Curled up, nose under the tail. */
export function dog(k, { color = 'leather', dark = 'leatherDark' } = {}) {
  const fur = { kind: 'fur', color, snow: 0 },
    white = { ...fur, color: 'canvas' };
  k.ball(0.05, { at: [0, 0.03, 0], scale: [1.18, 0.66, 0.92], sub: 3, ...fur });
  k.ball(0.036, { at: [0.034, 0.034, 0.012], scale: [1, 0.85, 1], sub: 3, ...fur });
  k.ball(0.021, { at: [0.012, 0.024, 0.05], scale: [1.1, 0.85, 0.95], sub: 3, ...fur });
  k.ball(0.0115, { at: [-0.011, 0.018, 0.056], scale: [1.35, 0.8, 0.9], sub: 2, ...white });
  if (!k.d) return;
  k.ball(0.0036, { at: [-0.0255, 0.0195, 0.0565], sub: 1, kind: 'leather', color: 'ink', rough: 0.3, snow: 0 });
  for (const [x, z, q] of [[0.024, 0.043, 0.5], [0.011, 0.064, -0.5]]) k.ball(0.0115, { at: [x, 0.032, z], rot: [q, 0, 0.9], scale: [1.2, 0.34, 0.75], sub: 2, ...fur, color: dark }); // prettier-ignore
  k.tube([[-0.052, 0.024, -0.02], [-0.062, 0.018, 0.012], [-0.046, 0.014, 0.043], [-0.02, 0.011, 0.066]], (t) => 0.0115 * (1 - 0.55 * t), { steps: 10, seg: 8, ...fur }); // prettier-ignore
  k.ball(0.0075, { at: [-0.018, 0.011, 0.068], sub: 1, ...white });
}
