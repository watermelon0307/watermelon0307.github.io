import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roomForComment} from '../../os/angel/ensemble.mjs';

test('reserve enough time before the final note for a short reply',()=>{
  assert(roomForComment(12));
  assert(roomForComment(32,13500));
  assert(!roomForComment(32,16500));
  assert(!roomForComment(40.01));
  assert(!roomForComment(46,0));
  assert(!roomForComment(NaN));
  assert(!roomForComment(-1));
  assert(roomForComment(12,45000));
});
