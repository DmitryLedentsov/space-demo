import test from 'node:test';
import assert from 'node:assert/strict';
import {mossCatalog,createMossLibrary} from '../src/moss_assets.js';

test('Moss asset library contains all authored fixed meshes',()=>{
 const models=createMossLibrary();
 assert.equal(Object.keys(models).length,19);
 for(const [name,group] of Object.entries(models)){
  const g=group.children[0].geometry,a=mossCatalog[name];
  assert.equal(g.attributes.position.count,a.vertices);
  assert.equal(g.index.count/3,a.triangles);
  assert.ok(Number.isFinite(g.boundingSphere.radius)&&g.boundingSphere.radius>0);
  for(const key of ['position','normal','color'])assert.ok(g.attributes[key].array.every(Number.isFinite),name+': '+key);
  assert.ok(g.index.array.every(i=>i<a.vertices));
  assert.ok(group.userData.radius>0&&group.userData.height>0);
 }
});
