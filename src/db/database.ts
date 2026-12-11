import Dexie, { type Table } from 'dexie';
import type {
  PlayerProfile,
  RoundEvent,
  RulePreset,
  Session,
} from '../engine/types';
import { BUILT_IN_PRESETS } from '../engine/presets';

export class MahjongScorerDB extends Dexie {
  sessions!: Table<Session, string>;
  roundEvents!: Table<RoundEvent, string>;
  rulePresets!: Table<RulePreset, string>;
  playerProfiles!: Table<PlayerProfile, string>;

  constructor() {
    super('mahjong_scorer_db');
    this.version(1).stores({
      sessions: 'id, updatedAt, mode, status',
      roundEvents: 'id, sessionId, [sessionId+seq]',
      rulePresets: 'id, mode, isBuiltIn, updatedAt',
      playerProfiles: 'id, &name',
    });
  }
}

export const db = new MahjongScorerDB();

export async function ensureBuiltInPresetsSeeded(): Promise<void> {
  await db.transaction('rw', db.rulePresets, async () => {
    for (const preset of BUILT_IN_PRESETS) {
      await db.rulePresets.put(preset);
    }
  });
}

export async function saveSessionWithEvents(
  session: Session,
  events: RoundEvent[]
): Promise<void> {
  await db.transaction('rw', db.sessions, db.roundEvents, async () => {
    await db.sessions.put(session);
    await db.roundEvents.where('sessionId').equals(session.id).delete();
    if (events.length > 0) {
      await db.roundEvents.bulkPut(events);
    }
  });
}

export async function appendRoundEvent(event: RoundEvent): Promise<void> {
  await db.transaction('rw', db.roundEvents, db.sessions, async () => {
    await db.roundEvents.put(event);
    await db.sessions.update(event.sessionId, { updatedAt: Date.now() });
  });
}

export async function updateRoundEvent(event: RoundEvent): Promise<void> {
  await db.transaction('rw', db.roundEvents, db.sessions, async () => {
    await db.roundEvents.put(event);
    await db.sessions.update(event.sessionId, { updatedAt: Date.now() });
  });
}

export async function upsertPlayerProfiles(names: string[]): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.playerProfiles, async () => {
    for (const raw of names) {
      const name = raw.trim();
      if (!name) continue;
      const existing = await db.playerProfiles.where('name').equals(name).first();
      if (existing) {
        await db.playerProfiles.update(existing.id, { updatedAt: now });
      } else {
        await db.playerProfiles.put({
          id: `pf_${Math.random().toString(36).slice(2, 10)}_${now}`,
          name,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  });
}
