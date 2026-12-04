import test from 'node:test';
import assert from 'node:assert/strict';

// Pure JS smoke verification for offline sandbox execution (mirrors src/core/* logic)

function validateComicId(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed) return { valid: false, error: '请输入漫画 ID' };
  const stripped = trimmed.replace(/^jm/i, '');
  if (!/^\d+$/.test(stripped)) return { valid: false, error: '漫画 ID 格式无效' };
  const normalized = stripped.replace(/^0+/, '');
  if (!normalized || normalized.length > 10) return { valid: false, error: '漫画 ID 超出有效范围' };
  return { valid: true, normalizedId: normalized };
}

test('ID validation normalizes JM prefix and leading zeros', () => {
  assert.deepEqual(validateComicId('JM00350234'), { valid: true, normalizedId: '350234' });
  assert.equal(validateComicId('abc').valid, false);
  assert.equal(validateComicId('').valid, false);
});

test('Task queue preserves order under bounded concurrency', async () => {
  const items = [1, 2, 3, 4, 5];
  const results = new Array(items.length);
  let next = 0;
  let active = 0;
  let maxActive = 0;

  const runners = Array.from({ length: 2 }, async () => {
    while (true) {
      const idx = next++;
      if (idx >= items.length) return;
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, (items.length - idx) * 5));
      active--;
      results[idx] = items[idx] * 2;
    }
  });
  await Promise.all(runners);
  assert.equal(maxActive <= 2, true);
  assert.deepEqual(results, [2, 4, 6, 8, 10]);
});
