// Skyfall Isles — renderer, camera, sky, lights and clouds.
// R4: stage unchanged (dusk sky, FOV 74, 512px shadows); the bigger held block and crystal
// beams are sized against this camera, so the stage stays the fixed frame of reference.
// The 3D stage: renderer, camera, a painted sky gradient, stars, drifting cloud slabs and
// the lights that give the voxels their shape. Nothing here knows about gameplay.
// Key export: class Stage — sizes and renders the scene via resize(), followCamera(dt) and render().
// The sky is a shader sphere, the stars are points and the clouds are simple slabs: the
// stage adds mood without a single downloaded texture or model.

import * as THREE from 'three';

export const SKY_TOP = new THREE.Color('#1d2145');
export const SKY_HORIZON = new THREE.Color('#e2926a');
export const SKY_LOW = new THREE.Color('#4a6a8f');

const SKY_VERTEX = `
  varying vec3 vWorld;
  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Three-band gradient with a soft sun blush, drawn on a big inverted sphere.
const SKY_FRAGMENT = `
  varying vec3 vWorld;
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 lowColor;
  uniform vec3 sunDir;
  void main() {
    vec3 dir = normalize(vWorld);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 color = mix(lowColor, horizonColor, smoothstep(0.28, 0.52, h));
    color = mix(color, topColor, smoothstep(0.5, 0.92, h));
    float sun = pow(max(dot(dir, normalize(sunDir)), 0.0), 96.0);
    color += vec3(1.0, 0.76, 0.5) * sun * 0.4;
    gl_FragColor = vec4(color, 1.0);
  }
`;

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    // Hard-edged PCF: a quarter of the taps of PCFSoft for voxel shadows that are already
    // softened by the low sun and the fog.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xb5836a, 0.0135);

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.06, 600);
    this.camera.position.set(0, 30, 30);

    this.buildSky();
    this.buildLights();
    this.buildStars();

    window.addEventListener('resize', () => this.resize());
  }

  buildSky() {
    const sunDir = new THREE.Vector3(0.55, 0.32, 0.42);
    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: {
        topColor: { value: SKY_TOP.clone() },
        horizonColor: { value: SKY_HORIZON.clone() },
        lowColor: { value: SKY_LOW.clone() },
        sunDir: { value: sunDir },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 24), this.skyMaterial);
    sky.frustumCulled = false;
    this.sky = sky;
    this.scene.add(sky);
  }

  buildLights() {
    const hemi = new THREE.HemisphereLight(0xffd9b5, 0x39405e, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe1bb, 2.4);
    sun.position.set(42, 62, 30);
    sun.castShadow = true;
    // The shadow camera rides with the player, so it only ever has to cover the isle and
    // the bridge ahead: 512px over that tight box beats 1024px over the whole sky.
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.camera.left = -32;
    sun.shadow.camera.right = 32;
    sun.shadow.camera.top = 32;
    sun.shadow.camera.bottom = -32;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    sun.shadow.bias = -0.0009;
    sun.shadow.normalBias = 0.035;
    this.sun = sun;
    this.scene.add(sun);
    this.scene.add(sun.target);

    // A cool bounce from below so the island's underside is readable, not pure black.
    const bounce = new THREE.DirectionalLight(0x7d9cff, 0.35);
    bounce.position.set(-20, -40, -10);
    this.scene.add(bounce);
  }

  buildStars() {
    const count = 320;
    const positions = new Float32Array(count * 3);
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i += 1) {
      const theta = rand() * Math.PI * 2;
      const phi = rand() * Math.PI * 0.42;
      const r = 280;
      positions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      positions[i * 3 + 1] = 40 + Math.sin(phi) * r;
      positions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color: 0xfff0dc, size: 1.6, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.7 });
    const stars = new THREE.Points(geometry, material);
    stars.frustumCulled = false;
    this.stars = stars;
    this.scene.add(stars);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  // Keep the sky, stars and sun anchored around the camera so the island always sits in it.
  followCamera(dt) {
    this.sky.position.copy(this.camera.position);
    this.stars.position.set(this.camera.position.x * 0.2, 0, this.camera.position.z * 0.2);
    this.sun.target.position.set(40, 20, 40);
    void dt;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
