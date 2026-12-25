import { Mesh, SphereGeometry, ShaderMaterial, BackSide } from 'three';
import { FROST_HALF, GROWN } from './frost.js';
import { CRACK_HALF, CRACK_WIDE } from './cracks.js';

// The inner face of the glass, for whoever stands inside. It exists only while there is something on the glass to see from there:
// frost creeping over it in the snow woman's breath, or the day's seams of gold, dark against the sky.
const RAD = 9.62;
export class Skin {
  constructor(ctx, glass) {
    const { u } = ctx;
    this.mat = new ShaderMaterial({
      name: 'glass-inside',
      side: BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        tFrost: glass.tFrost,
        uFrostFrame: glass.uFrostFrame,
        uCreep: glass.uCreep,
        uIce: { value: 0 },
        tCrack: glass.tCrack,
        uCrackFrame: glass.uCrackFrame,
        uCrack: glass.uCrack,
        uSkyColor: u.uSkyColor,
        uSunColor: u.uSunColor,
        uSunDir: u.uSunDir,
        uTime: u.uTime,
      },
      vertexShader: 'varying vec3 P; void main(){ P = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
varying vec3 P; uniform sampler2D tFrost, tCrack; uniform mat3 uFrostFrame, uCrackFrame; uniform vec4 uCreep, uCrack; uniform float uIce, uTime; uniform vec3 uSkyColor, uSunColor, uSunDir;
float sq(float x){ return x*x; }
vec2 onMap(vec3 L, float h){ return L.xy/sqrt(1.+abs(L.z))*(.5/h) + .5; }
float iceAt(vec4 f, float grown){ return f.r*smoothstep(0., .045, grown - (1.-f.g)*${GROWN.toFixed(2)}); }
void main(){
  vec3 N = normalize(P), rd = normalize(P - cameraPosition); float near = distance(P, cameraPosition), show = smoothstep(.4, 2., near), a = 0.; vec3 c = vec3(0.);
  float through = pow(max(dot(rd, uSunDir), 0.), 6.); vec3 day = uSkyColor*.95 + uSunColor*(.05 + .22*through); // the light comes from behind the ice
  if (uIce > .5) {
    float grown = ${GROWN.toFixed(2)}*clamp(uCreep.w*2.9 - 1.2*length(N - uCreep.xyz) - .1, 0., 1.);
    if (grown > 0.) { vec2 uv = onMap(uFrostFrame*N, ${FROST_HALF}); float e = clamp(fwidth(uv.x)*.8, 1./2048., .004); vec4 f = texture2D(tFrost, uv); float h = iceAt(f, grown), k = iceAt(texture2D(tFrost, uv + e*.7), grown) - h;
      a = 1. - exp(-h*3.8); c = mix(day*vec3(.62,.80,1.05), day*1.25 + .05, smoothstep(.1,.7,h))*(1. + clamp(k*3., -.35, .6)); float an = f.b*6.2831; c += (uSunColor*.10 + .10)*pow(max(sin(an + dot(rd, vec3(21.,17.,19.))), 0.), 24.)*smoothstep(.25,.6,h); }
  }
  if (uCrack.y > 0.) { vec3 C = uCrackFrame*N; vec2 at = onMap(C, ${CRACK_HALF}); if (C.z > .3 && max(abs(at.x-.5), abs(at.y-.5)) < .498) {
    vec4 k = texture2D(tCrack, at); float d = k.r*${(CRACK_WIDE * 10).toFixed(2)}, pw = max(fwidth(d), 1e-4), w = .010 + .024*sq(1.-k.g), g = clamp((w - d)/pw + .5, 0., 1.)*smoothstep(uCrack.y, uCrack.y-.03, k.g)*uCrack.z;
    float tw = pow(.5 + .5*sin(k.g*21. + dot(rd, vec3(13.,11.,12.))), 4.); c = mix(c, vec3(1.,.60,.20)*(uSkyColor*(.26 + .30*tw) + uSunColor*(.03 + .14*tw) + .012), g); a = max(a, g*.95); } }
  if (a < .004) discard; gl_FragColor = vec4(c, a*show);
}`,
    });
    this.mesh = new Mesh(new SphereGeometry(RAD, 64, 40), this.mat);
    this.mesh.name = 'glass-inside';
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    ctx.scene.add(this.mesh);
    this.ctx = ctx;
  }
  update(creeping) {
    const m = this.mesh;
    this.mat.uniforms.uIce.value = creeping ? 1 : 0;
    m.visible = this.ctx.view.inside && (creeping || this.mat.uniforms.uCrack.value.y > 0);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
