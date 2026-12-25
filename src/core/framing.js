import { Matrix4, Vector4 } from 'three';

// How the picture of the world inside lies on the window.
//
// As a rule it covers just the window. But the glass is a lens, and shows what lies nearer to the middle of the ball than where one looks. With that
// middle outside the window, as when someone looks at the base from near by, it needs what lies outside, too: then the picture is framed around exactly
// what the glass will ask for (Lens.reach), in pixels of the same size.
const MARGIN = 0.03,
  FAR = 3; // room for the unevenness of the glass; and no further than so many windows away

export class Framing {
  constructor() {
    this.u = { value: new Vector4(0, 0, 1, 1) }; //       a place on the window (0..1) is found in the picture at (place - xy)*zw
    this.keep = { value: new Vector4(-9, -9, 9, 9) }; //  and the picture goes from xy to zw. Without a frame it goes on as its own reflection
    this.box = [0, 0, 1, 1];
    this.on = false;
    this.w = this.h = 1;
    this.crop = new Matrix4();
    this.lens = new Matrix4();
    this.back = new Matrix4();
  }
  /** box: [left, bottom, right, top] on the window, or null for just the window. W, H: the size of the window in pixels. */
  set(box, W, H) {
    const { value: u } = this.u,
      { value: k } = this.keep;
    if (!(this.on = !!box)) {
      u.set(0, 0, 1, 1);
      k.set(-9, -9, 9, 9);
      return false;
    }
    const x0 = Math.max(-FAR, box[0] - MARGIN),
      y0 = Math.max(-FAR, box[1] - MARGIN),
      wide = Math.min(1 + FAR, box[2] + MARGIN) - x0,
      high = Math.min(1 + FAR, box[3] + MARGIN) - y0;
    this.w = Math.max(2, Math.min(W, Math.ceil(wide * W)));
    this.h = Math.max(2, Math.min(H, Math.ceil(high * H)));
    u.set(x0, y0, this.w / W / wide, this.h / H / high);
    k.set(0.5 / W, 0.5 / H, (this.w - 0.5) / W, (this.h - 0.5) / H);
    this.crop.set(1 / wide, 0, 0, (1 - 2 * x0 - wide) / wide, 0, 1 / high, 0, (1 - 2 * y0 - high) / high, 0, 0, 1, 0, 0, 0, 0, 1);
    return true;
  }
  /** The camera sees the frame instead of the window, until it is given back. */
  lend(camera) {
    this.lens.copy(camera.projectionMatrix);
    this.back.copy(camera.projectionMatrixInverse);
    camera.projectionMatrix.premultiply(this.crop);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  giveBack(camera) {
    camera.projectionMatrix.copy(this.lens);
    camera.projectionMatrixInverse.copy(this.back);
  }
  /** Where in the picture a place on the window is found. */
  at(x, y) {
    const { value: u } = this.u;
    return [(x - u.x) * u.z, (y - u.y) * u.w];
  }
}
