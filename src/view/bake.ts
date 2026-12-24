// Slow, soft backgrounds are worked out once and kept as a picture, instead of sixty times a second for every point of the screen.
import * as THREE from 'three';
const quad = (): THREE.Mesh => new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
/** A flat picture. The fragment code sees `vUv` from 0 to 1 and sets gl_FragColor. */
export function bakeFlat(r: THREE.WebGLRenderer, fragment: string, size: number, o: { /** Eight bits are enough for things that are not dark and smooth. */ byte?: boolean; repeat?: THREE.Wrapping } = {}): THREE.Texture {
  const t = new THREE.WebGLRenderTarget(size, size, { type: o.byte ? THREE.UnsignedByteType : THREE.HalfFloatType, wrapS: o.repeat ?? THREE.ClampToEdgeWrapping, wrapT: o.repeat ?? THREE.ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), q = quad(), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: fragment }), was = r.getRenderTarget(), s = new THREE.Scene();
  q.material = m; q.frustumCulled = false; s.add(q); r.setRenderTarget(t); r.render(s, new THREE.Camera()); r.setRenderTarget(was); m.dispose(); q.geometry.dispose(); t.texture.anisotropy = 8; return t.texture;
}
/** A picture all around. The fragment code sees the direction `vD`. */
export function bakeRound(r: THREE.WebGLRenderer, fragment: string, size: number): THREE.CubeTexture {
  const t = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main() { vD = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: fragment }), box = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), m), s = new THREE.Scene(), cam = new THREE.CubeCamera(0.1, 20, t);
  s.add(box); cam.update(r, s); m.dispose(); box.geometry.dispose(); return t.texture;
}
