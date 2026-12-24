export const testEventConfirmation = 'テスト開催と記録を完全に削除';

export function deletionCounts(preview) {
  const keys = ['reservation_count', 'attendance_count', 'payment_count', 'reward_count', 'guest_count'];
  if (!preview || typeof preview.can_delete !== 'boolean' || keys.some(key => !Number.isSafeInteger(preview[key]) || preview[key] < 0)) {
    throw Error('削除対象を確認できません。最新情報に更新してください。');
  }
  return Object.fromEntries(keys.map(key => [key, preview[key]]));
}

export function checkedDeletion(checked) {
  if (checked !== true) throw Error('削除内容を確認して、チェックを入れてください。');
  return testEventConfirmation;
}
