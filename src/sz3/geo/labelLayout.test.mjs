import test from 'node:test';
import assert from 'node:assert/strict';
import { LabelLayout } from './labelLayout.js';

test('place accepts free rectangle and rejects overlap', () => {
  const ll = new LabelLayout(200, 100, 32);
  assert.equal(ll.place(50, 50, 40, 20), true);
  assert.equal(ll.place(60, 55, 40, 20), false); // overlaps
  assert.equal(ll.place(120, 50, 40, 20), true); // far enough
});

test('reserve is unconditional and blocks later place', () => {
  const ll = new LabelLayout(200, 100, 32);
  ll.reserve(30, 30, 30, 20); // occupies space
  assert.equal(ll.place(30, 30, 30, 20), false);
  // even partially out-of-bounds reserve is kept (unconditional)
  ll.reserve(-5, 10, 20, 20);
  assert.equal(ll.place(5, 10, 10, 10), false);
});

test('out-of-bounds and invalid sizes return false', () => {
  const ll = new LabelLayout(100, 80, 16);
  assert.equal(ll.place(5, 20, 20, 20), false); // left edge outside
  assert.equal(ll.place(95, 20, 20, 20), false); // right edge outside
  assert.equal(ll.place(50, 5, 20, 20), false); // top outside
  assert.equal(ll.place(50, 75, 20, 20), false); // bottom outside
  assert.equal(ll.place(50, 40, 0, 10), false);
  assert.equal(ll.place(50, 40, 10, -1), false);
});

test('reset clears occupancy and supports new dimensions', () => {
  const ll = new LabelLayout(100, 100, 32);
  assert.equal(ll.place(50, 50, 40, 20), true);
  assert.equal(ll.place(50, 50, 40, 20), false);
  ll.reset(120, 60);
  assert.equal(ll.place(50, 50, 40, 20), true); // cleared
  assert.equal(ll.place(110, 30, 30, 20), false); // outside new width bound (95..125)
  assert.equal(ll.place(100, 30, 30, 20), true); // inside (85..115)
});

test('grid handles many labels without false negatives on separated points', () => {
  const ll = new LabelLayout(500, 300, 32);
  let placed = 0;
  for (let y = 20; y < 300; y += 40) {
    for (let x = 30; x < 500; x += 60) {
      if (ll.place(x, y, 50, 20)) placed++;
    }
  }
  // Seven centers along y (20..260), eight along x.
  assert.equal(placed, 56);
  // placing at an occupied slot fails
  assert.equal(ll.place(30, 20, 50, 20), false);
});

test('stamp wrap path stays correct (simulated via many queries)', () => {
  const ll = new LabelLayout(100, 100, 50);
  ll.reserve(50, 50, 10, 10);
  // force stamp wrap by setting internal counter near uint32 max
  ll._stampId = 0xfffffffe;
  assert.equal(ll.place(50, 50, 10, 10), false); // conflict detected across wrap
  assert.equal(ll.place(80, 80, 10, 10), true); // free slot still works
});
