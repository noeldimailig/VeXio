import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFS } from '../src/ui/parts/index.js';

test('selecting a part never changes its props', () => {
  for (const [type, def] of Object.entries(DEFS)) {
    assert.equal(def.click, undefined, `${type} must not mutate on click`);
  }
});

test('every part prop is editable from the inspector', () => {
  for (const [type, def] of Object.entries(DEFS)) {
    const keys = (def.fields || []).map((f) => f.k);
    for (const key of Object.keys(def.props || {})) {
      assert.ok(keys.includes(key), `${type}.${key} needs an inspector field`);
    }
  }
});
