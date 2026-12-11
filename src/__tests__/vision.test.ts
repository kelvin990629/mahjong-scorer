import { describe, expect, it, vi } from 'vitest';
import {
  TILE_RECOGNITION_SCHEMA,
  VisionError,
  parseAndSanitizeVisionResponse,
  recognizeTilesWithGemini,
} from '../vision/geminiVision';

describe('Gemini Vision tile recognition & sanitization', () => {
  it('parses valid structured output JSON cleanly', () => {
    const raw = JSON.stringify({
      concealed: ['1m', '2m', '3m', '9p', '9p'],
      exposedMelds: [{ type: 'pong', tiles: ['5z', '5z', '5z'] }],
      flowers: ['f1'],
      winningTile: '9p',
      uncertainTiles: [{ section: 'concealed', index: 1, reason: 'glare' }],
    });
    const res = parseAndSanitizeVisionResponse(raw, 'hk');
    expect(res.concealed).toEqual(['1m', '2m', '3m', '9p', '9p']);
    expect(res.exposedMelds).toEqual([{ type: 'pong', tiles: ['5z', '5z', '5z'] }]);
    expect(res.flowers).toEqual(['f1']);
    expect(res.winningTile).toBe('9p');
    expect(res.uncertainTiles).toHaveLength(1);
    expect(res.warnings).toEqual([]);
  });

  it('sanitizes invalid tile IDs, flowers in concealed, and duplicate flowers without crashing (Review Focus #4)', () => {
    const raw = JSON.stringify({
      concealed: ['1m', 'red', '10m', 'f1', '9p'],
      exposedMelds: [
        { type: 'pong', tiles: ['5z', '5z', 'bad'] },
        { type: 'chow', tiles: ['2s', '3s', '4s'] },
      ],
      flowers: ['f1', 'f1', 'invalid_flower'],
      winningTile: 'unknown_tile',
      uncertainTiles: [],
    });
    const res = parseAndSanitizeVisionResponse(raw, 'tw');
    expect(res.concealed).toEqual(['1m', '9p']);
    // 'f1' spotted in concealed is rescued into flowers (deduped)
    expect(res.flowers).toEqual(['f1']);
    // Invalid meld dropped, valid meld kept
    expect(res.exposedMelds).toEqual([{ type: 'chow', tiles: ['2s', '3s', '4s'] }]);
    expect(res.winningTile).toBeNull();
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('throws typed VisionError on malformed JSON', () => {
    expect(() => parseAndSanitizeVisionResponse('{bad json', 'hk')).toThrow(VisionError);
    try {
      parseAndSanitizeVisionResponse('{bad json', 'hk');
    } catch (err) {
      expect(err).toBeInstanceOf(VisionError);
      expect((err as VisionError).code).toBe('INVALID_RESPONSE');
    }
  });

  it('calls Interactions API with store: false, gemini-4-hydrogen, image input, and strict response_format', async () => {
    const mockCreate = vi.fn().mockResolvedValue({
      output_text: JSON.stringify({
        concealed: ['1m', '2m', '3m'],
        exposedMelds: [],
        flowers: [],
        winningTile: '3m',
        uncertainTiles: [],
      }),
    });

    const result = await recognizeTilesWithGemini({
      apiKey: 'test-key',
      model: 'gemini-4-hydrogen',
      imageBase64: 'AAAABBBB',
      mimeType: 'image/jpeg',
      mode: 'hk',
      clientFactory: () =>
        ({
          interactions: { create: mockCreate },
        }) as unknown as import('@google/genai').GoogleGenAI,
    });

    expect(mockCreate).toHaveBeenCalledTimes(1);
    const callArg = mockCreate.mock.calls[0][0];
    expect(callArg.model).toBe('gemini-4-hydrogen');
    expect(callArg.store).toBe(false);
    expect(callArg.response_format).toEqual({
      type: 'text',
      mime_type: 'application/json',
      schema: TILE_RECOGNITION_SCHEMA,
    });
    expect(
      callArg.input.some(
        (item: { type: string; data?: string; mime_type?: string }) =>
          item.type === 'image' && item.data === 'AAAABBBB' && item.mime_type === 'image/jpeg'
      )
    ).toBe(true);
    expect(result.concealed).toEqual(['1m', '2m', '3m']);
  });

  it('maps 401/403 authentication errors to VisionError INVALID_API_KEY', async () => {
    const mockCreate = vi.fn().mockRejectedValue({ status: 401, message: 'API key not valid' });

    await expect(
      recognizeTilesWithGemini({
        apiKey: 'bad-key',
        model: 'gemini-4-hydrogen',
        imageBase64: 'AAA',
        mimeType: 'image/jpeg',
        mode: 'hk',
        clientFactory: () =>
          ({
            interactions: { create: mockCreate },
          }) as unknown as import('@google/genai').GoogleGenAI,
      })
    ).rejects.toMatchObject({ code: 'INVALID_API_KEY' });
  });
});
