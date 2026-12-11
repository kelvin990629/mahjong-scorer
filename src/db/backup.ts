import type { BackupPayload, RulePreset } from '../engine/types';

export function serializeBackup(
  data: Pick<
    BackupPayload,
    'sessions' | 'roundEvents' | 'rulePresets' | 'playerProfiles'
  > & { version?: 1; exportedAt?: number }
): string {
  // Explicitly whitelist backup fields so secrets like geminiApiKey are NEVER included
  const cleanPayload: BackupPayload = {
    version: 1,
    exportedAt: data.exportedAt ?? Date.now(),
    sessions: data.sessions ?? [],
    roundEvents: data.roundEvents ?? [],
    rulePresets: data.rulePresets ?? [],
    playerProfiles: data.playerProfiles ?? [],
  };
  return JSON.stringify(cleanPayload, null, 2);
}

export function parseBackupJson(json: string): BackupPayload {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('備份檔案格式錯誤（非有效 JSON）');
  }
  if (!raw || typeof raw !== 'object') {
    throw new Error('備份檔案格式不正確');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    throw new Error(`不支援的備份版本：${String(obj.version)}`);
  }
  if (
    !Array.isArray(obj.sessions) ||
    !Array.isArray(obj.roundEvents) ||
    !Array.isArray(obj.rulePresets) ||
    !Array.isArray(obj.playerProfiles)
  ) {
    throw new Error('備份檔案缺少必要資料表');
  }
  return {
    version: 1,
    exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    sessions: obj.sessions as BackupPayload['sessions'],
    roundEvents: obj.roundEvents as BackupPayload['roundEvents'],
    rulePresets: obj.rulePresets as BackupPayload['rulePresets'],
    playerProfiles: obj.playerProfiles as BackupPayload['playerProfiles'],
  };
}

export function serializePreset(preset: RulePreset): string {
  return JSON.stringify(
    {
      kind: 'mahjong-scorer-preset',
      version: 1,
      preset: {
        ...preset,
        isBuiltIn: false,
      },
    },
    null,
    2
  );
}

export function parsePresetJson(json: string): RulePreset {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('規則檔案非有效 JSON');
  }
  if (!raw || typeof raw !== 'object') {
    throw new Error('規則檔案格式不正確');
  }
  const obj = raw as Record<string, unknown>;
  const presetRaw =
    obj.kind === 'mahjong-scorer-preset' && obj.preset && typeof obj.preset === 'object'
      ? (obj.preset as Record<string, unknown>)
      : obj;

  if (
    typeof presetRaw.nameZh !== 'string' ||
    !presetRaw.config ||
    typeof presetRaw.config !== 'object'
  ) {
    throw new Error('規則檔案缺少名稱或規則設定');
  }

  const now = Date.now();
  const mode = presetRaw.mode === 'hk' || presetRaw.mode === 'tw'
    ? presetRaw.mode
    : (presetRaw.config as { mode?: 'hk' | 'tw' }).mode === 'hk'
    ? 'hk'
    : 'tw';

  const newId = `custom_${mode}_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const config = {
    ...(presetRaw.config as RulePreset['config']),
    presetId: newId,
  };

  return {
    id: newId,
    nameZh: presetRaw.nameZh,
    nameEn: typeof presetRaw.nameEn === 'string' ? presetRaw.nameEn : presetRaw.nameZh,
    mode,
    isBuiltIn: false,
    config,
    updatedAt: now,
  };
}
