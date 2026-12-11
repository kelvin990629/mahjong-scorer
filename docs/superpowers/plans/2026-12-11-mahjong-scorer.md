# Mahjong Scorer PWA (港麻・港式台麻 影相計番、參考表與 4 人共編記分) Implementation Plan

> **Goal:** Build and deploy a 100% static, mobile-first PWA (`kelvin990629/mahjong-scorer` on GitHub Pages) for Hong Kong Old Style (13-tile 港麻) and HK-Style Taiwanese (16-tile 港式台麻) Mahjong featuring Gemini Vision photo tile recognition with 1-tap verification, Visual Tile Picker, Quick Checklist / Direct Fan entry, bespoke 42-tile inline SVG graphics, unified Pattern Registry + visual Reference & Payout Tables + customizable House Rules, Event-Sourced 4-player scoreboard with authentic HK-TW 拉／踢半／斬纜 accounting, and serverless 4-player P2P WebRTC co-editing with Host Vision Relay.

**Spec:** `docs/superpowers/specs/2026-12-11-mahjong-scorer-design.md`

**Tasks:**
1. Repository Creation, Design/Plan Docs & Vite PWA Scaffold
2. Tile Model, Core Types & 42 Bespoke SVG Mahjong Tiles
3. Universal Hand Decomposer & Tenpai Wait Analyzer (13-Tile HK & 16-Tile TW)
4. Unified Pattern Registry, Rule Presets & Scoring/Payout Engines
5. Event-Sourced Scoreboard Replay Engine, 拉／踢半 State Machine & Settlement
6. IndexedDB Persistence (Dexie), Settings, i18n, Stats & JSON Backup
7. Gemini Vision Tile Recognition & Image Preprocessor
8. Serverless P2P Co-Editing (`SyncTransport`, Trystero 0.27) & Host Vision Relay
9. Calculator Tab UI (Photo Scan, 1-Tap Verify/Context, Visual Tile Picker & Quick Checklist)
10. Table Scoreboard Tab UI, Multi-Player P2P Room QR Modal & Settlement
11. Reference Tables, Rules/Settings, App Shell Integration & End-to-End Verification
