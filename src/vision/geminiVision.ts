import { GoogleGenAI } from '@google/genai';
import type {
  Meld,
  MeldType,
  RulesetMode,
  TileId,
  VisionRecognitionResult,
  VisionUncertainTile,
} from '../engine/types';
import { isFlower, isValidTileId } from '../engine/tiles';

export const GEMINI_VISION_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
] as const;

export type GeminiVisionModel = (typeof GEMINI_VISION_MODELS)[number];

export type VisionErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'INVALID_RESPONSE'
  | 'NETWORK_ERROR';

export class VisionError extends Error {
  readonly code: VisionErrorCode;
  constructor(code: VisionErrorCode, message: string) {
    super(message);
    this.name = 'VisionError';
    this.code = code;
  }
}

export const TILE_RECOGNITION_SCHEMA = {
  type: 'object',
  properties: {
    concealed: {
      type: 'array',
      items: { type: 'string' },
      description: 'Standing/concealed regular tiles including winning tile (never flowers).',
    },
    exposedMelds: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['chow', 'pong', 'kong_exposed', 'kong_concealed'],
          },
          tiles: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['type', 'tiles'],
      },
    },
    flowers: {
      type: 'array',
      items: { type: 'string' },
    },
    winningTile: {
      type: ['string', 'null'],
    },
    uncertainTiles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          section: {
            type: 'string',
            enum: ['concealed', 'exposedMelds', 'flowers'],
          },
          index: { type: 'integer' },
          meldIndex: { type: 'integer' },
          reason: { type: 'string' },
        },
        required: ['section', 'index', 'reason'],
      },
    },
  },
  required: ['concealed', 'exposedMelds', 'flowers', 'winningTile', 'uncertainTiles'],
} as const;

function buildPrompt(mode: RulesetMode): string {
  const expectedTotal = mode === 'hk' ? 14 : 17;
  return [
    `You are an expert Hong Kong & Taiwanese Mahjong tile recognizer.`,
    `Examine the photo carefully and return ONLY JSON matching the schema.`,
    `Mode: ${mode === 'hk' ? 'Hong Kong 13-tile (14 tiles at win)' : 'Taiwanese 16-tile (17 tiles at win)'}.`,
    `Tile ID legend:`,
    `- 萬子 Characters/Wan: 1m..9m (一萬..九萬)`,
    `- 筒子 Dots/Pin: 1p..9p (一筒..九筒)`,
    `- 索子 Bamboo/Sou: 1s..9s (一索 has bird icon, 2s..9s)`,
    `- 風牌 Winds: 1z=東, 2z=南, 3z=西, 4z=北`,
    `- 三元 Dragons: 5z=中 (red), 6z=發 (green), 7z=白 (blue/blank frame)`,
    `- 花牌 Flowers: f1=春(1), f2=夏(2), f3=秋(3), f4=冬(4), f5=梅(1), f6=蘭(2), f7=菊(3), f8=竹(4)`,
    `Instructions:`,
    `- Put concealed standing tiles (and the winning tile if separated slightly to the right) in "concealed".`,
    `- Put separated exposed chows/pongs/kongs in "exposedMelds". If a 4-tile meld has face-down middle/outer tiles, mark it "kong_concealed".`,
    `- Put all flower tiles in "flowers" (never in "concealed").`,
    `- Set "winningTile" to the rightmost separated winning tile if visually obvious, else null.`,
    `- Aim for ${expectedTotal} logical regular tiles (each kong counts as 3 logical tiles).`,
    `- List any tile affected by glare, blur, tilt, or partial occlusion in "uncertainTiles" with a short reason.`,
  ].join('\n');
}

const VALID_MELD_TYPES = new Set<string>([
  'chow',
  'pong',
  'kong_exposed',
  'kong_concealed',
]);

export function parseAndSanitizeVisionResponse(
  rawText: string,
  _mode: RulesetMode
): VisionRecognitionResult {
  let parsed: unknown;
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new VisionError('INVALID_RESPONSE', 'AI 回傳格式無法解析，請重試或手動砌牌');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new VisionError('INVALID_RESPONSE', 'AI 回傳資料結構不正確');
  }

  const obj = parsed as Record<string, unknown>;
  const warnings: string[] = [];
  const concealed: TileId[] = [];
  const flowerSet = new Set<TileId>();

  if (Array.isArray(obj.flowers)) {
    for (const raw of obj.flowers) {
      if (typeof raw === 'string' && isValidTileId(raw) && isFlower(raw)) {
        if (flowerSet.has(raw)) {
          warnings.push(`移除重複花牌 ${raw}`);
        } else {
          flowerSet.add(raw);
        }
      } else {
        warnings.push(`略過無效花牌「${String(raw)}」`);
      }
    }
  }

  if (Array.isArray(obj.concealed)) {
    for (const raw of obj.concealed) {
      if (typeof raw === 'string' && isValidTileId(raw)) {
        if (isFlower(raw)) {
          if (!flowerSet.has(raw)) flowerSet.add(raw);
          warnings.push(`已將手牌中誤認的花牌 ${raw} 移至花牌區`);
        } else {
          concealed.push(raw);
        }
      } else {
        warnings.push(`略過未能識別的手牌代碼「${String(raw)}」`);
      }
    }
  }

  const exposedMelds: Meld[] = [];
  if (Array.isArray(obj.exposedMelds)) {
    for (const mRaw of obj.exposedMelds) {
      if (!mRaw || typeof mRaw !== 'object') continue;
      const m = mRaw as Record<string, unknown>;
      if (typeof m.type !== 'string' || !VALID_MELD_TYPES.has(m.type) || !Array.isArray(m.tiles)) {
        warnings.push('略過一組格式不正確的副露');
        continue;
      }
      const validTiles: TileId[] = [];
      let bad = false;
      for (const t of m.tiles) {
        if (typeof t === 'string' && isValidTileId(t) && !isFlower(t)) {
          validTiles.push(t);
        } else {
          bad = true;
        }
      }
      if (bad || validTiles.length < 3 || validTiles.length > 4) {
        warnings.push('已忽略無法識別的副露組合，請於下方手動檢查');
        continue;
      }
      exposedMelds.push({
        type: m.type as MeldType,
        tiles: validTiles,
      });
    }
  }

  let winningTile: TileId | null = null;
  if (typeof obj.winningTile === 'string' && obj.winningTile.length > 0) {
    if (isValidTileId(obj.winningTile) && !isFlower(obj.winningTile)) {
      winningTile = obj.winningTile;
    } else {
      warnings.push(`略過無效胡牌張「${obj.winningTile}」`);
    }
  }

  const uncertainTiles: VisionUncertainTile[] = [];
  if (Array.isArray(obj.uncertainTiles)) {
    for (const uRaw of obj.uncertainTiles) {
      if (!uRaw || typeof uRaw !== 'object') continue;
      const u = uRaw as Record<string, unknown>;
      if (
        (u.section === 'concealed' || u.section === 'exposedMelds' || u.section === 'flowers') &&
        typeof u.index === 'number'
      ) {
        uncertainTiles.push({
          section: u.section,
          index: u.index,
          meldIndex: typeof u.meldIndex === 'number' ? u.meldIndex : undefined,
          reason: typeof u.reason === 'string' ? u.reason : 'uncertain',
        });
      }
    }
  }

  return {
    concealed,
    exposedMelds,
    flowers: [...flowerSet],
    winningTile,
    uncertainTiles,
    warnings,
  };
}

function mapSdkError(err: unknown): VisionError {
  if (err instanceof VisionError) return err;
  const e = err as { status?: number; code?: number; message?: string };
  const status = e?.status ?? e?.code;
  const msg = e?.message ?? String(err);
  if (status === 401 || status === 403 || /api key|unauthorized|permission/i.test(msg)) {
    return new VisionError('INVALID_API_KEY', 'Gemini API Key 無效或權限不足，請於設定檢查');
  }
  return new VisionError('NETWORK_ERROR', `連線 Gemini 失敗：${msg}`);
}

export interface RecognizeTilesParams {
  apiKey: string;
  model: GeminiVisionModel;
  baseUrl?: string;
  imageBase64: string;
  mimeType: string;
  mode: RulesetMode;
  clientFactory?: (opts: { apiKey: string; baseUrl?: string }) => GoogleGenAI;
}

function createClient(
  apiKey: string,
  baseUrl?: string,
  clientFactory?: RecognizeTilesParams['clientFactory']
): GoogleGenAI {
  if (clientFactory) return clientFactory({ apiKey, baseUrl });
  return new GoogleGenAI({
    apiKey,
    ...(baseUrl?.trim() ? { httpOptions: { baseUrl: baseUrl.trim() } } : {}),
  });
}

export async function recognizeTilesWithGemini(
  params: RecognizeTilesParams
): Promise<VisionRecognitionResult> {
  if (!params.apiKey.trim()) {
    throw new VisionError('MISSING_API_KEY', '尚未設定 Gemini API Key');
  }
  const ai = createClient(params.apiKey.trim(), params.baseUrl, params.clientFactory);

  try {
    const interaction = await ai.interactions.create({
      model: params.model,
      store: false,
      input: [
        { type: 'text', text: buildPrompt(params.mode) },
        {
          type: 'image',
          data: params.imageBase64,
          mime_type: params.mimeType,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: TILE_RECOGNITION_SCHEMA as unknown as Record<string, unknown>,
      },
    });

    const text = interaction.output_text ?? '';
    if (!text) {
      throw new VisionError('INVALID_RESPONSE', 'AI 未回傳任何文字結果');
    }
    return parseAndSanitizeVisionResponse(text, params.mode);
  } catch (err) {
    throw mapSdkError(err);
  }
}

export async function testGeminiConnection(params: {
  apiKey: string;
  model: GeminiVisionModel;
  baseUrl?: string;
  clientFactory?: RecognizeTilesParams['clientFactory'];
}): Promise<{ ok: boolean; error?: string }> {
  if (!params.apiKey.trim()) {
    return { ok: false, error: '請先輸入 Gemini API Key' };
  }
  try {
    const ai = createClient(params.apiKey.trim(), params.baseUrl, params.clientFactory);
    const interaction = await ai.interactions.create({
      model: params.model,
      store: false,
      input: 'Reply with OK',
    });
    if (interaction.output_text !== undefined) {
      return { ok: true };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapSdkError(err).message };
  }
}
