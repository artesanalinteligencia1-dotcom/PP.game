import * as THREE from 'three'

/**
 * What a rocket with people carries instead of the fairing: the capsule under its shroud and, on top, the escape tower,
 * a small rocket that pulls the capsule away if the big one fails. Origin at the base, y up.
 */
export function buildCrewTop(R: number, H: number) {
  const bin: { dispose: () => void }[] = []
  const keep = <D extends { dispose: () => void }>(d: D) => (bin.push(d), d)
  const white = keep(new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.42, metalness: 0.05 }))
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x22242b, roughness: 0.55, metalness: 0.2 }))
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.35, metalness: 0.7 }))
  const red = keep(new THREE.MeshStandardMaterial({ color: 0xb3202c, roughness: 0.5 }))
  const lit = keep(new THREE.MeshBasicMaterial({ color: 0xffd48a }))
  const group = new THREE.Group()
  const add = (g: THREE.BufferGeometry, m: THREE.Material, y = 0, x = 0, z = 0) => {
    const mesh = new THREE.Mesh(keep(g), m)
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }
  const cone = H * 0.46
  const r1 = R * 0.34
  const at = (y: number) => R + (r1 - R) * ((y - H * 0.08) / (cone - H * 0.08))
  add(new THREE.CylinderGeometry(R, R, H * 0.08, 40), dark, H * 0.04)
  add(new THREE.CylinderGeometry(r1, R, cone - H * 0.08, 40), white, (cone + H * 0.08) / 2)
  add(new THREE.CylinderGeometry(at(H * 0.14) * 1.012, at(H * 0.11) * 1.012, H * 0.03, 40), red, H * 0.125)
  // two lit windows: someone is in there
  for (const a of [0.35, 1.05]) {
    const y = H * 0.27
    const r = at(y)
    const w = add(new THREE.CircleGeometry(R * 0.15, 20), lit, y, Math.cos(a) * r * 1.01, Math.sin(a) * r * 1.01)
    const rim = add(new THREE.TorusGeometry(R * 0.16, R * 0.035, 8, 24), dark, y, Math.cos(a) * r * 1.01, Math.sin(a) * r * 1.01)
    for (const m of [w, rim]) m.rotation.set(0, Math.PI / 2 - a, 0)
  }
  // the tower: lattice, motor with four canted nozzles, needle
  const low = cone
  const high = H * 0.7
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    add(new THREE.CylinderGeometry(R * 0.035, R * 0.035, high - low, 6), steel, (low + high) / 2, Math.cos(a) * r1 * 0.62, Math.sin(a) * r1 * 0.62)
  }
  for (let i = 1; i < 4; i++) {
    const ring = add(new THREE.TorusGeometry(r1 * 0.62, R * 0.025, 6, 20), steel, low + ((high - low) * i) / 4)
    ring.rotation.x = Math.PI / 2
  }
  add(new THREE.CylinderGeometry(r1 * 0.62, r1 * 0.62, H * 0.22, 24), red, high + H * 0.11)
  add(new THREE.ConeGeometry(r1 * 0.62, H * 0.08, 24), white, high + H * 0.26)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const n = add(new THREE.ConeGeometry(R * 0.12, R * 0.34, 14, 1, true), dark, high - R * 0.06, Math.cos(a) * r1 * 0.86, Math.sin(a) * r1 * 0.86)
    n.rotation.set(Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5)
  }
  return { group, motorY: high, dispose: () => bin.forEach((d) => d.dispose()) }
}
