import assert from 'node:assert/strict';
import {checkedDeletion, deletionCounts, testEventConfirmation} from '../assets/js/demo/event-deletion.js';

for (const value of [false, undefined, null, 'true', 1, {}, []]) {
  assert.throws(() => checkedDeletion(value), /チェック/);
}
assert.equal(checkedDeletion(true), testEventConfirmation);
assert.notEqual(testEventConfirmation, '完全に削除', 'history cleanup must require the new explicit confirmation');
const preview = {can_delete:true, reservation_count:2, attendance_count:1, payment_count:1, reward_count:0, guest_count:1};
assert.deepEqual(deletionCounts(preview), {reservation_count:2, attendance_count:1, payment_count:1, reward_count:0, guest_count:1});
for (const key of Object.keys(deletionCounts(preview))) {
  for (const value of [-1, 0.5, '1', null, undefined, NaN]) assert.throws(() => deletionCounts({...preview, [key]:value}));
}
assert.throws(() => deletionCounts({...preview,can_delete:'true'}));
console.log('OK explicit checkbox confirmation and safe archive deletion counts.');
