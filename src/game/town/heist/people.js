import * as THREE from 'three';
import { Person } from '../../../entities/person.js';
import { mesh } from '../../../world/props.js';
import { townsperson, crowdLook } from '../../townsfolk.js';
import { RNG } from '../../../core/rng.js';

// The grown-ups guarding the goodies, dressed for the job: each is a Person (entities/person.js) with their own
// look (game/townsfolk.js), baked down to a handful of meshes (one per moving part) for phones.
/**
 * Bake the hat, apron and things added since the Person was made in with the rest (Person.bake): a person
 * is ~6 draw calls instead of ~20, and still walks, waves and turns their head.
 */
export function bakePerson(p) {
  return p.bake();
}

/** The baker, the butcher and the BBQ cook: each their own self (game/townsfolk.js). */
export const baker = () => townsperson('baker');
export const butcher = () => townsperson('butcher');
export const cook = () => townsperson('cook');

const GUEST_SHIRTS = [0xf2a0b4, 0x5b86c4, 0xe39a52, 0x8e6fb0, 0x4aa3a0];
/** A party guest with a drink (and, sometimes, a paper party hat). */
export function guest(i) {
  const party = i % 2 === 0 ? { hat: { kind: 'party', c: 0xf6d06a } } : {};
  const p = new Person(crowdLook(new RNG(`guest:${i}:${Math.random()}`), { shirt: GUEST_SHIRTS[i % GUEST_SHIRTS.length], cheeks: true, ...party }));
  mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.1, 12), [0xf6d06a, 0xd9534f, 0x9fc6e8][i % 3], p.arms[1], [0, -0.6, 0.05]); // a drink
  return bakePerson(p);
}
