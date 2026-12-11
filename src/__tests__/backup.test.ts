import { describe, expect, it } from 'vitest';
import { getPresetById } from '../engine/presets';
import {
  parseBackupJson,
  parsePresetJson,
  serializeBackup,
  serializePreset,
} from '../db/backup';

describe('JSON backup and rule preset export/import', () => {
  it('serializes and parses full backup cleanly while stripping any API key fields', () => {
    const preset = getPresetById('tw-hk-30-80')!;
    const dirtyInput = {
      version: 1 as const,
      exportedAt: 1700000000000,
      sessions: [
        {
          id: 's1',
          title: 'Saturday Mahjong',
          mode: 'tw' as const,
          status: 'ended' as const,
          players: [
            { id: 'A', name: '阿明', seatIndex: 0 as const },
            { id: 'B', name: '阿強', seatIndex: 1 as const },
            { id: 'C', name: '阿玲', seatIndex: 2 as const },
            { id: 'D', name: '阿傑', seatIndex: 3 as const },
          ],
          initialRules: preset.config,
          createdAt: 100,
          updatedAt: 200,
        },
      ],
      roundEvents: [],
      rulePresets: [preset],
      playerProfiles: [{ id: 'p1', name: '阿明', createdAt: 100, updatedAt: 100 }],
      geminiApiKey: 'SECRET-KEY-SHOULD-NOT-EXPORT',
      apiKey: 'SECRET-2',
    };

    const json = serializeBackup(dirtyInput);
    expect(json).not.toContain('SECRET-KEY-SHOULD-NOT-EXPORT');
    expect(json).not.toContain('geminiApiKey');
    expect(json).not.toContain('apiKey');

    const parsed = parseBackupJson(json);
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.sessions[0].title).toBe('Saturday Mahjong');
    expect(parsed.playerProfiles[0].name).toBe('阿明');
  });

  it('rejects malformed backup JSON', () => {
    expect(() => parseBackupJson('not json')).toThrow();
    expect(() => parseBackupJson('{"version": 999}')).toThrow();
  });

  it('exports and imports single rule presets as custom (isBuiltIn: false)', () => {
    const builtIn = getPresetById('hk-classic-8')!;
    const json = serializePreset(builtIn);
    const imported = parsePresetJson(json);
    expect(imported.isBuiltIn).toBe(false);
    expect(imported.mode).toBe('hk');
    expect(imported.config.mode).toBe('hk');
    expect(imported.id).not.toBe(builtIn.id);
  });
});
