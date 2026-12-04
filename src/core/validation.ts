export interface ValidationResult {
  valid: boolean;
  normalizedId?: string;
  error?: string;
}

const MAX_ID_LENGTH = 10;

/**
 * Validates and normalizes user-entered comic IDs.
 * Accepts numeric IDs (e.g. "350234") or prefixed IDs ("JM350234", "jm350234").
 */
export function validateComicId(rawInput: string): ValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: '请输入漫画 ID' };
  }

  const stripped = trimmed.replace(/^jm/i, '');
  if (!/^\d+$/.test(stripped)) {
    return {
      valid: false,
      error: '漫画 ID 格式无效，请输入纯数字或 JM 开头的编号（例如 350234）'
    };
  }

  const normalized = stripped.replace(/^0+/, '');
  if (!normalized || normalized.length > MAX_ID_LENGTH) {
    return {
      valid: false,
      error: '漫画 ID 超出有效范围'
    };
  }

  return { valid: true, normalizedId: normalized };
}

export function sanitizeFilename(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100) || 'comic';
}
