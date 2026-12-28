// The rope walker. No canned animation: feet are placed on the rope and hands on the pole with two-bone IK.
import * as THREE from 'three';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), a = V(), b = V(), c = V(), d = V(), e = V(), f = V(), q = Q(), q2 = Q(), m = new THREE.Matrix4(), lerp = THREE.MathUtils.lerp, sm = THREE.MathUtils.smoothstep;

// the head is the piece whose skin never touches a hand or leg bone
const isHead = o => { const w = o.geometry.attributes.skinIndex, bones = o.skeleton.bones; let h = 0; for (let i = 0; i < w.count; i += 7) h += /Head|Eye|Lip|Mouth|Jaw|brow|Cheek|Nose/.test(bones[w.getX(i)].name) ? 1 : 0; return h > w.count / 7 * .4; };
export class Walker {
  constructor(gltf, T) {
    this.root = new THREE.Group(); this.lean = new THREE.Group(); this.body = gltf.scene; this.body.rotation.y = Math.PI; this.root.add(this.lean); this.lean.add(this.body); this.B = {};
    this.body.traverse(o => {
      if (o.isBone) this.B[o.name.replace(/^Bip01_?/, '')] = o;
      if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); const p = isHead(o) ? 'head' : 'body'; o.material = new THREE.MeshStandardMaterial({ map: T[p + 'c'], normalMap: T[p + 'n'], roughnessMap: T[p + 'r'], roughness: 1 }); o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
        // skin lets a little red light through at the shadow edge
        o.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat skin = smoothstep(.06, .22, diffuseColor.r - diffuseColor.b) * step(diffuseColor.b, diffuseColor.g); reflectedLight.directDiffuse += skin * diffuseColor.rgb * vec3(.20, .055, .03) * smoothstep(-.45, .1, dot(normal, directLight.direction));'); }; }
    });
    this.rest = new Map(); for (const k in this.B) this.rest.set(this.B[k], this.B[k].quaternion.clone());
    this.hipRest = this.B.Pelvis.position.clone(); this.body.updateMatrixWorld(true);
    const L = (x, y) => this.B[x].getWorldPosition(a).distanceTo(this.B[y].getWorldPosition(b)); this.len = { leg: [L('L_Thigh', 'L_Calf'), L('L_Calf', 'L_Foot')], arm: [L('L_UpperArm', 'L_Forearm'), L('L_Forearm', 'L_Hand')] };
    this.footRest = {}; this.handRest = {};
    for (const s of ['L', 'R']) { this.footRest[s] = this.B[s + '_Foot'].getWorldQuaternion(Q()); this.handRest[s] = this.basis(s); }
    // balancing pole: 6.4 m, thin, bends a little under its own weight
    const N = 40, P = 6.4, g = new THREE.CylinderGeometry(.017, .017, P, 10, N).rotateZ(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (P / 2); p.setY(i, p.getY(i) - .2 * x * x); const t = 1 - .3 * Math.abs(x); p.setZ(i, p.getZ(i) * t); } g.computeVertexNormals();
    this.pole = new THREE.Group(); const alu = new THREE.MeshStandardMaterial({ color: 0xb5aca0, metalness: 1, roughness: .46 }), grip = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: .85 }), mesh = new THREE.Mesh(g, alu); this.pole.add(mesh);
    const wrap = (x, l) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.0215, .0215, l, 12).rotateZ(Math.PI / 2), grip); w.position.set(x, -.2 * (x / 3.2) ** 2, 0); w.rotation.z = -.4 * x / 3.2 / 3.2; this.pole.add(w); }; [[-.44, .34], [.44, .34], [-3.1, .2], [3.1, .2]].forEach(x => wrap(...x)); this.pole.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); this.root.add(this.pole);
    this.phase = 0; this.t = 0; this.stepL = .43;
  }
  basis(s) {   // hand frame from the knuckles: x = towards the index finger, y = back of the hand, z = along the fingers
    const w = this.B[s + '_Hand'].getWorldPosition(V()), f2 = this.B[s + '_Finger2'].getWorldPosition(V()), i = this.B[s + '_Finger1'].getWorldPosition(V()), k = this.B[s + '_Finger4'].getWorldPosition(V()), z = f2.sub(w).normalize(), x = i.sub(k); x.addScaledVector(z, -x.dot(z)).normalize();
    return this.B[s + '_Hand'].getWorldQuaternion(Q()).premultiply(q.setFromRotationMatrix(m.makeBasis(x, V().crossVectors(z, x), z)).invert().clone());
  }
  setWorld(bone, wq) { bone.parent.getWorldQuaternion(q2).invert(); bone.quaternion.copy(q2.multiply(wq)); bone.updateMatrixWorld(true); }
  turn(bone, axis, ang) { q.setFromAxisAngle(axis, ang); this.setWorld(bone, bone.getWorldQuaternion(Q()).premultiply(q)); }
  aim(bone, child, target) { bone.getWorldPosition(a); child.getWorldPosition(b).sub(a).normalize(); c.copy(target).sub(a).normalize(); q.setFromUnitVectors(b, c); this.setWorld(bone, bone.getWorldQuaternion(Q()).premultiply(q)); }
  ik(up, lo, end, L, target, hint) {
    up.getWorldPosition(d); e.copy(target).sub(d); const D = Math.min(e.length(), (L[0] + L[1]) * .998); e.normalize(); const x = (L[0] ** 2 - L[1] ** 2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L[0] ** 2 - x * x));
    f.copy(hint).addScaledVector(e, -hint.dot(e)).normalize(); const knee = V().copy(d).addScaledVector(e, x).addScaledVector(f, h), tip = V().copy(d).addScaledVector(e, D); this.aim(up, lo, knee); this.aim(lo, end, tip);
  }
  /** s: {mode, z, lean, push, speed, onRope, ground(z)->{x,y}, danger, hang, swing, cheer} */
  pose(s, dt) {
    const { B, body, root, lean, pole } = this; this.t += dt; const t = this.t; for (const [k, r] of this.rest) k.quaternion.copy(r);
    const n = (f, o) => Math.sin(t * f + o) * .6 + Math.sin(t * f * 1.73 + o * 2.1) * .4, G = s.ground(s.z), hang = s.hang || 0, wob = s.danger;
    root.position.set(G.x, G.y, s.z); root.rotation.set(0, 0, 0); const X = V().set(1, 0, 0), Y = V().set(0, 1, 0), Z = V().set(0, 0, 1);
    if (s.mode === 'fall') { root.position.copy(s.pos); lean.position.set(0, .95, 0); lean.rotation.set(s.spin.x, s.spin.y, s.spin.z); body.position.set(0, -.95, 0); }
    else { lean.rotation.set(0, 0, -s.lean * (1 - hang)); lean.position.set(0, 0, 0); body.position.set(0, 0, 0); }
    // hips
    const w = this.phase * Math.PI, walk = Math.min(1, s.speed / .6), crouch = .055 + .05 * wob + (s.steady || 0) * .09 + .012 * n(1.6, 0);
    if (s.mode !== 'fall') { body.position.y = lerp(-crouch + .012 * Math.cos(w * 2) * walk, -2.02 + .04 * n(1.2, 1), hang); body.position.x = lerp(.022 * Math.sin(w) * walk, 0, hang); body.position.z = lerp(.02, .06, hang); body.rotation.set(0, Math.PI, 0); if (hang) body.rotation.x = hang * .16 * Math.sin(t * 2.3) ; }
    root.updateMatrixWorld(true);
    // back: works against the lean, breathes, twists a little with each step
    const lx = s.mode === 'fall' ? 0 : s.lean * (1 - hang), fw = .06 + .10 * wob + (s.steady || 0) * .12;
    this.turn(B.Spine, X, -fw * .5 * (1 - hang)); this.turn(B.Spine, Z, lx * .42 - s.push * .05 + .012 * n(2.1, 3)); this.turn(B.Spine1, Y, .05 * Math.sin(w) * walk); this.turn(B.Spine1, Z, lx * .3 - s.push * .06); this.turn(B.Spine2, X, -.03 + .012 * Math.sin(t * 1.9));
    this.turn(B.Neck, Z, lx * .22); this.turn(B.Head, Z, lx * .25); this.turn(B.Head, X, lerp(-.2 + .03 * n(.7, 5), .35, Math.max(hang, s.cheer ? .3 : 0))); this.turn(B.Head, Y, .10 * n(.45, 2) + s.push * -.08);
    // legs
    const ph = this.phase, k = Math.floor(ph), u = ph - k, SL = this.stepL;
    for (const sd of ['L', 'R']) {
      const sg = sd === 'L' ? -1 : 1, mine = (k % 2 === 0) === (sd === 'L'); let tgt = V(), yaw = sg * -.17, pit = 0;   // walking towards -z, left is -x
      if (s.mode === 'fall') { tgt.set(sg * (.22 + .12 * n(5, sg)), .12 + .22 * Math.abs(n(6.3, sg * 2)), .1 + .38 * n(5.3, sg * 1.7)); lean.localToWorld(tgt.sub(V().set(0, .95, 0))); }
      else if (hang > .5) { root.localToWorld(tgt.set(sg * .1, body.position.y + .16 + .1 * Math.max(0, n(3.2, sg)), .06 + .2 * Math.sin(t * 3.4 + sg * 1.4) )); pit = .55; }
      else {
        let zf, lift = 0, out = 0;
        if (s.stand) { zf = sd === 'L' ? .04 : -.05; out = .1; yaw *= 1.2; }
        else if (mine) { const v = sm(u, .04, .96); zf = lerp(SL * .5 + SL * u, SL * -1.5 + SL * u, v) ; lift = Math.sin(v * Math.PI) * .085; out = Math.sin(v * Math.PI) * .115; pit = .35 * Math.sin(v * Math.PI) * (1 - v) * 2 - .12 * Math.sin(v * Math.PI) * v; }
        else zf = -SL * .5 + SL * u;
        const g2 = s.ground(s.z + zf); tgt.set(g2.x + sg * (out + (s.stand ? 0 : .012)), g2.y + lift + .098 + Math.sin(Math.max(0, pit)) * .06, s.z + zf);
      }
      this.ik(B[sd + '_Thigh'], B[sd + '_Calf'], B[sd + '_Foot'], this.len.leg, tgt, V().set(sg * .25, 0, -1).applyQuaternion(s.mode === 'fall' ? lean.quaternion : q.identity()));
      const wq = this.footRest[sd].clone(); q.setFromAxisAngle(Y, yaw); wq.premultiply(q); if (pit) { q.setFromAxisAngle(X, -pit); wq.premultiply(q); } if (s.mode === 'fall') wq.premultiply(lean.quaternion); this.setWorld(B[sd + '_Foot'], wq);
    }
    // pole
    if (s.mode === 'fall') { pole.position.copy(s.polePos).sub(root.position); pole.rotation.set(s.spin.x * .3, s.spin.y * .5 + .2, s.poleRoll); }
    else { const chest = V().set(0, lerp(1.05, 1.0, wob), -.36); lean.localToWorld(chest); root.worldToLocal(chest); pole.position.set(lerp(chest.x + s.push * .10, 0, hang), lerp(chest.y + .012 * n(1.7, 0) + .1 * wob, .062, hang), lerp(chest.z, -.02, hang)); pole.rotation.set(0, lerp(.02 * n(.8, 1) + .03 * Math.sin(w), 0, hang), lerp(s.pole, .03 * Math.sin(t * 2), hang)); }
    pole.updateMatrixWorld(true);
    // arms
    const pq = pole.getWorldQuaternion(Q()), px = V().set(1, 0, 0).applyQuaternion(pq);
    for (const sd of ['L', 'R']) {
      const sg = sd === 'L' ? -1 : 1, U = B[sd + '_UpperArm'], F = B[sd + '_Forearm'], H = B[sd + '_Hand'];
      if (s.mode === 'fall' || (s.cheer && sd === 'R')) {
        const T = s.cheer ? lean.localToWorld(V().set(.34 + .05 * n(4, 1), 1.98 + .06 * Math.sin(t * 7), -.05)) : lean.localToWorld(V().set(sg * (.55 + .14 * n(6, sg)), .55 + .38 * n(5.1, sg * 1.3), -.18 + .3 * n(4.4, sg * 2.6))); this.ik(U, F, H, this.len.arm, T, V().set(sg, -.2, .5));
        if (s.cheer) this.curl(sd, V().set(1, 0, 0), 1.25); continue;
      }
      const gx = sg * lerp(.44, .36, hang), grip = pole.localToWorld(V().set(gx, -.2 * (gx / 3.2) ** 2, 0));
      // overhand grip: knuckles forward, wrist a little above and behind the pole
      const fz = V().set(0, lerp(-.62, .72, hang), lerp(-.78, -.69, hang)).normalize(), fx = px.clone().multiplyScalar(-sg); fz.addScaledVector(fx, -fz.dot(fx)).normalize(); const fy = V().crossVectors(fz, fx), hq = Q().setFromRotationMatrix(m.makeBasis(fx, fy, fz)).multiply(this.handRest[sd]);
      const palm = sg > 0 ? -1 : 1, wrist = grip.clone().addScaledVector(fz, -.088).addScaledVector(fy, -palm * .034);
      this.ik(U, F, H, this.len.arm, wrist, V().set(sg * .75, -.55, .45).lerp(V().set(sg * .7, -.2, -.7), hang)); this.setWorld(H, hq); this.curl(sd, fx.multiplyScalar(palm), 1.12);
    }
  }
  curl(sd, axis, amt) { for (let i = 1; i < 5; i++) { const n = `${sd}_Finger${i}`; this.turn(this.B[n], axis, amt * .75); this.turn(this.B[n + '1'], axis, amt * 1.15); this.turn(this.B[n + '2'], axis, amt * .8); } const th = `${sd}_Finger0`; this.turn(this.B[th + '1'], axis, amt * .35); this.turn(this.B[th + '2'], axis, amt * .5); }
}
