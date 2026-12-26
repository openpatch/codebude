// A model to look at from all sides. Bundled with three.js by scripts/build.mjs.
import { AmbientLight, Box3, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, GridHelper, Group, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, OrthographicCamera, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const YELLOW = [0.976, 0.843, 0.173, 1];
/** Where the eye is, seen from the middle of the model. */
export const SIDES = { all: [1, -1.4, 0.9], front: [0, -1, 0], right: [1, 0, 0], top: [0, -0.0001, 1] };

function modelOf(parts) {
  const model = new Group();
  for (const { color, corners } of parts) {
    const shape = new BufferGeometry(), [r, g, b, a] = color ?? YELLOW;
    shape.setAttribute("position", new BufferAttribute(corners, 3));
    shape.computeVertexNormals(); // the corners belong to one triangle each, so that edges stay sharp
    model.add(new Mesh(shape, new MeshStandardMaterial({ color: new Color().setRGB(r, g, b, "srgb"), transparent: a < 1, opacity: a, roughness: 0.65, metalness: 0.05, side: DoubleSide })));
  }
  return model;
}
const lights = () => {
  const group = new Group(), place = (light, ...at) => {
    light.position.set(...at);
    group.add(light);
  };
  group.add(new AmbientLight(0xffffff, 1.1));
  place(new DirectionalLight(0xffffff, 2), 2, -3, 5);
  place(new DirectionalLight(0xffffff, 0.7), -3, 2, 1);
  return group;
};
function free(model) {
  model?.traverse(part => {
    part.geometry?.dispose();
    part.material?.dispose();
  });
}
/** The box around a model: { middle, size }. */
const boxOf = model => {
  const box = new Box3().setFromObject(model), middle = box.getCenter(new Vector3());
  return { middle, size: Math.max(box.getSize(new Vector3()).length(), 0.001) };
};

export class View {
  canvas = document.createElement("canvas"); #renderer; #scene = new Scene(); #camera = new PerspectiveCamera(35, 1, 0.1, 10000); #controls; #model = null; #ground = new Group(); #observer; #due = 0; #isMoved = false; #box = null;

  constructor() {
    this.#renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.#camera.up.set(0, 0, 1);
    this.#scene.add(lights(), this.#ground);
    this.#controls = new OrbitControls(this.#camera, this.canvas);
    this.#controls.addEventListener("change", () => this.#draw());
    this.#controls.addEventListener("start", () => { this.#isMoved = true; });
    this.#observer = new ResizeObserver(() => this.#fit());
    this.canvas.tabIndex = 0;
    this.canvas.addEventListener("keydown", e => {
      const turn = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.15], ArrowDown: [0, -0.15] }[e.key], zoom = { "+": 0.85, "-": 1.18 }[e.key];
      if (!turn && !zoom) return;
      e.preventDefault();
      this.#isMoved = true;
      const from = this.#camera.position.clone().sub(this.#controls.target);
      if (zoom) from.multiplyScalar(zoom);
      else {
        const far = from.length(), around = Math.atan2(from.y, from.x) + turn[0], up = Math.min(1.57, Math.max(-1.57, Math.asin(from.z / far) + turn[1]));
        from.set(Math.cos(around) * Math.cos(up) * far, Math.sin(around) * Math.cos(up) * far, Math.sin(up) * far);
      }
      this.#camera.position.copy(this.#controls.target).add(from);
      this.#controls.update();
      this.#draw();
    });
  }
  /** To be called when the canvas has its place. */
  follow(element) { this.#observer.observe(element); }
  #fit() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement ?? {};
    if (!w || !h) return;
    this.#renderer.setSize(w, h, false);
    this.#camera.aspect = w / h;
    this.#camera.updateProjectionMatrix();
    if (this.#box && !this.#isMoved) this.look("all");
    this.#draw();
  }
  #draw() { this.#due ||= requestAnimationFrame(() => this.#paint()); }
  #paint() {
    this.#due = 0;
    this.#renderer.render(this.#scene, this.#camera);
  }
  /** The model takes the place of the one before; the eye stays where the user has put it. */
  show(parts) {
    const old = this.#model;
    if (old) this.#scene.remove(old);
    free(old);
    this.#model = modelOf(parts);
    this.#scene.add(this.#model);
    this.#box = parts.length ? boxOf(this.#model) : null;
    this.#drawGround();
    if (this.#box && !this.#isMoved) this.look("all");
    this.#draw();
  }
  /** Squares of 10 mm (or 1, or 100, as it fits) and the three axes. */
  #drawGround() {
    free(this.#ground);
    this.#ground.clear();
    const size = this.#box ? this.#box.size + this.#box.middle.length() : 50, step = 10 ** Math.max(-1, Math.round(Math.log10(size / 6))), n = Math.min(60, Math.ceil(size / step) + 1), grid = new GridHelper(2 * n * step, 2 * n, 0x8a9a96, 0x8a9a96);
    grid.rotateX(Math.PI / 2);
    Object.assign(grid.material, { transparent: true, opacity: 0.28 });
    const axes = new BufferGeometry(), far = n * step;
    axes.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, 0, far, 0, 0, 0, 0, 0, 0, far, 0, 0, 0, 0, 0, 0, far]), 3));
    axes.setAttribute("color", new BufferAttribute(new Float32Array([0.85, 0.2, 0.15, 0.85, 0.2, 0.15, 0.15, 0.6, 0.2, 0.15, 0.6, 0.2, 0.2, 0.4, 0.9, 0.2, 0.4, 0.9]), 3));
    this.#ground.add(grid, new LineSegments(axes, new LineBasicMaterial({ vertexColors: true })));
    this.step = step;
  }
  /** Looks at the whole model from a side of `SIDES`. */
  look(side) {
    const { middle, size } = this.#box ?? { middle: new Vector3(), size: 50 }, far = size / 2 / Math.sin(this.#camera.fov / 360 * Math.PI) / Math.min(1, this.#camera.aspect) * 1.08;
    this.#camera.position.copy(new Vector3(...SIDES[side]).normalize().multiplyScalar(far)).add(middle);
    Object.assign(this.#camera, { near: far / 200, far: far * 20 });
    this.#camera.updateProjectionMatrix();
    this.#controls.target.copy(middle);
    this.#controls.update();
    this.#isMoved = side !== "all";
    this.#draw();
  }
  /** What is to be seen now, in this width. */
  picture(width) {
    this.#paint();
    const c = document.createElement("canvas"), g = c.getContext("2d"), { width: w, height: h } = this.canvas;
    if (!w || !h) return null;
    Object.assign(c, { width, height: Math.round(width * h / w) });
    g.fillStyle = "#e9eeec";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(this.canvas, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  }
  dispose() {
    cancelAnimationFrame(this.#due);
    this.#observer.disconnect();
    this.#controls.dispose();
    free(this.#model);
    free(this.#ground);
    this.#renderer.dispose();
    this.#renderer.forceContextLoss(); // browsers have only a few
  }
}

/** Two pictures of a model side by side, from the front above and from behind below, to compare it with another one: { canvas, box }. `box` is the place of the other one. */
export function twoSides(parts, size, box = null) {
  const canvas = document.createElement("canvas"), renderer = new WebGLRenderer({ canvas: Object.assign(document.createElement("canvas"), { width: size, height: size }), antialias: true, preserveDrawingBuffer: true }), scene = new Scene(), model = modelOf(parts);
  Object.assign(canvas, { width: 2 * size, height: size });
  scene.background = new Color(0xffffff);
  scene.add(model, lights());
  box ??= boxOf(model);
  [[1, -1.4, 0.9], [-1.2, 1, -0.8]].forEach((from, i) => {
    const half = box.size * 0.55, camera = new OrthographicCamera(-half, half, half, -half, 0, box.size * 40);
    camera.up.set(0, 0, 1);
    camera.position.copy(new Vector3(...from).normalize().multiplyScalar(box.size * 20)).add(box.middle);
    camera.lookAt(box.middle);
    renderer.render(scene, camera);
    canvas.getContext("2d").drawImage(renderer.domElement, i * size, 0);
  });
  free(model);
  renderer.dispose();
  renderer.forceContextLoss();
  return { canvas, box };
}
