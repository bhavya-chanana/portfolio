import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const NIGHT_VERT = /* glsl */`
varying vec3 vDir;
void main(){ vDir = normalize((modelMatrix * vec4(position,1.0)).xyz - cameraPosition);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`;
const NIGHT_FRAG = /* glsl */`
varying vec3 vDir;
uniform vec3 uMoon; uniform float uTime; uniform float uMoonR;
float h(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d = normalize(vDir);
  float up = clamp(d.y, -0.2, 1.0);
  vec3 zen = vec3(0.004, 0.008, 0.026);
  vec3 hor = vec3(0.040, 0.060, 0.120);
  vec3 col = mix(hor, zen, pow(clamp(up*1.6,0.0,1.0), 0.55));
  // a band of faint glow over the horizon toward the moon
  float m = max(dot(d, uMoon), 0.0);
  col += vec3(0.10,0.12,0.18) * pow(m, 6.0) * 0.6 + vec3(0.25,0.27,0.32) * pow(m, 180.0);
  float disc = smoothstep(cos(uMoonR * 1.1), cos(uMoonR * 0.9), m);
  float shade = 0.86 + 0.14 * smoothstep(-1.0, 1.0, dot(normalize(d - uMoon * m), vec3(-0.6, 0.5, 0.0)));
  col = mix(col, vec3(1.05,1.02,0.94) * shade, disc);
  // stars
  vec3 g = floor(d * 380.0);
  float s = h(g);
  float star = step(0.992, s) * smoothstep(0.0, 0.25, up) * (0.5 + 0.5*h(g+3.1));
  vec3 f = fract(d*380.0) - 0.5;
  star *= smoothstep(0.5, 0.0, length(f));
  col += vec3(0.9,0.92,1.0) * star * 1.6;
  if (d.y < 0.0) col = mix(col, hor*0.7, clamp(-d.y*6.0,0.0,1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function buildEnv(renderer, scene, { phone = false } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sky = new Sky(); sky.scale.setScalar(20000);
  const su = sky.material.uniforms;
  su.turbidity.value = 3.2; su.rayleigh.value = 1.1; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.86;
  const sunDir = new THREE.Vector3();
  const setSun = (el, az) => { sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(az)); su.sunPosition.value.copy(sunDir); };
  setSun(9, -48);

  const nightMat = new THREE.ShaderMaterial({
    vertexShader: NIGHT_VERT, fragmentShader: NIGHT_FRAG, side: THREE.BackSide, depthWrite: false,
    uniforms: { uMoon: { value: new THREE.Vector3(0.45, 0.42, -0.79).normalize() }, uTime: { value: 0 }, uMoonR: { value: 0.0265 } },
  });
  const nightSky = new THREE.Mesh(new THREE.SphereGeometry(18000, 32, 16), nightMat);
  nightSky.frustumCulled = false;

  scene.add(sky, nightSky);

  const sun = new THREE.DirectionalLight(0xffeedd, 3.2);
  sun.castShadow = true;
  const sm = +(new URLSearchParams(location.search).get("sm") || (phone ? 2048 : 4096));
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera; sc.left = -190; sc.right = 190; sc.top = 190; sc.bottom = -190; sc.near = 10; sc.far = 1600; sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xc6d8ff, 0x8a7350, 0.9);
  scene.add(hemi);
  scene.fog = new THREE.Fog(0xd8d4cb, 500, 5200);

  // envs
  const skyScene = new THREE.Scene();
  const skyCopy = new Sky(); skyCopy.scale.setScalar(1000); skyCopy.material = sky.material; skyScene.add(skyCopy);
  const nScene = new THREE.Scene();
  const nCopy = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), nightMat); nScene.add(nCopy);
  // a few warm lamps in the night env so metal catches something
  const lampBall = new THREE.Mesh(new THREE.SphereGeometry(6, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) }));
  lampBall.position.set(-40, -5, 60); nScene.add(lampBall);
  const l2 = lampBall.clone(); l2.position.set(50, -8, 40); nScene.add(l2);
  let dayEnv = null, nightEnv = null;

  const state = { theme: 'day', sunDir, sun, hemi, sky, nightSky, nightMat, moonHome: nightMat.uniforms.uMoon.value.clone() };

  function apply(theme) {
    state.theme = theme;
    const day = theme === 'day';
    sky.visible = day; nightSky.visible = !day;
    if (day) {
      if (!dayEnv) dayEnv = pmrem.fromScene(skyScene, 0, 1, 2000).texture;
      scene.environment = dayEnv;
      scene.environmentIntensity = 0.3;
      sun.color.set(0xffd2a0); sun.intensity = 5.6;
      sun.position.copy(sunDir).multiplyScalar(700);
      hemi.color.set(0xb4c8f0); hemi.groundColor.set(0x8a7048); hemi.intensity = 0.55;
      scene.fog.color.set(0xe4d9c4); scene.fog.near = 400; scene.fog.far = 9000;
      renderer.toneMappingExposure = 0.5;
    } else {
      if (!nightEnv) nightEnv = pmrem.fromScene(nScene, 0, 1, 2000).texture;
      scene.environment = nightEnv;
      scene.environmentIntensity = 1.0;
      const md = state.moonHome;
      sun.color.set(0x8fa8ff); sun.intensity = 0.55;
      sun.position.copy(md).multiplyScalar(700);
      hemi.color.set(0x32457a); hemi.groundColor.set(0x0d0b0a); hemi.intensity = 0.42;
      scene.fog.color.set(0x0a1224); scene.fog.near = 500; scene.fog.far = 9000;
      renderer.toneMappingExposure = 0.9;
    }
  }
  let hour = 0, envHour = 0;
  function setDayHour(h) {
    if (Math.abs(h - hour) < 0.002) return;
    hour = h;
    const el = 9 + h * 53, az = -48 + h * 10;
    setSun(el, az);
    sun.position.copy(sunDir).multiplyScalar(700);
    sun.color.setRGB(1, 0.82 + 0.12 * h, 0.63 + 0.25 * h);
    renderer.toneMappingExposure = 0.5 - 0.1 * h;
    if (Math.abs(h - envHour) > 0.25 || (h === 1 && envHour !== 1) || (h === 0 && envHour !== 0)) {
      envHour = h;
      if (dayEnv) dayEnv.dispose();
      dayEnv = pmrem.fromScene(skyScene, 0, 1, 2000).texture;
      if (state.theme === 'day') scene.environment = dayEnv;
    }
  }
  return { state, apply, setSun, setDayHour };
}
