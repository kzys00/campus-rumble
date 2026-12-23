import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Allowed minigame & archetype allowlists for strict server-side input validation
const ALLOWED_MINIGAMES = new Set([
  'giant_ball',
  'spinner_corridor',
  'door_dash',
  'jump_rope',
  'vanishing_floor',
  'color_floor',
  'tail_tag',
  'seesaw_court',
  'blackboard_sprint',
  'slippery_hallway',
  'hula_relay',
  'dodgeball_cannon',
  'wobbly_desks',
  'musical_chairs',
  'area_tug',
  'hoop_jump',
  'tamaire_dash',
  'memory_catch',
  'balloon_pop',
  'summit_flag',
]);
const ALLOWED_ARCHETYPES = new Set([
  'honor',
  'rascal',
  'clumsy',
  'athlete',
  'follower',
  'trickster',
]);
const ALLOWED_DIFFICULTIES = new Set(['easy', 'normal', 'hard', 'oni']);

interface StrategyRequestBody {
  minigameId?: unknown;
  totalPlayers?: unknown;
  difficulty?: unknown;
  roundNumber?: unknown;
  archetypes?: unknown;
}

interface CpuStrategyHint {
  speedBonus: number;
  intelligenceDelta: number;
  aggressionDelta: number;
  jumpBiasDelta: number;
  tactic: 'safe' | 'rush' | 'flank' | 'follow';
}

const aiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
const ai = aiApiKey
  ? new GoogleGenAI({
      apiKey: aiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Simple in-memory per-IP rate limiter for /api/cpu-strategy (max 18 requests / min)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(ip);
  if (!existing || now >= existing.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (existing.count >= 18) return false;
  existing.count += 1;
  return true;
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/cpu-strategy', async (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'リクエスト回数が多すぎます。少し待ってから再試行してください。' });
      return;
    }

    const body = (req.body || {}) as StrategyRequestBody;
    const minigameId = typeof body.minigameId === 'string' && ALLOWED_MINIGAMES.has(body.minigameId)
      ? body.minigameId
      : 'giant_ball';
    const difficulty = typeof body.difficulty === 'string' && ALLOWED_DIFFICULTIES.has(body.difficulty)
      ? body.difficulty
      : 'normal';
    const totalPlayers = Math.round(clampNum(body.totalPlayers, 1, 30, 8));
    const roundNumber = Math.round(clampNum(body.roundNumber, 1, 20, 1));
    const rawArchetypes = Array.isArray(body.archetypes) ? body.archetypes : [];
    const archetypes = [...new Set(rawArchetypes.filter((x): x is string => typeof x === 'string' && ALLOWED_ARCHETYPES.has(x)))];
    const requestedArchetypes = archetypes.length > 0
      ? archetypes
      : ['honor', 'rascal', 'clumsy', 'athlete', 'follower', 'trickster'];

    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEYが未設定のため、ローカルの性格プリセットで動作します。',
      });
      return;
    }

    try {
      const prompt = [
        `3D学園障害物レースゲームのCPU行動パラメータを調整してください。`,
        `ステージ: ${minigameId}`,
        `参加人数: ${totalPlayers}人 / ラウンド: ${roundNumber} / 難易度: ${difficulty}`,
        `対象性格: ${requestedArchetypes.join(', ')}`,
        `性格ごとの特徴を守りつつ、このステージで個性が出る微調整値を返してください。`,
        `- honor(優等生): 高知能・低攻撃性・安定ルート`,
        `- rascal(やんちゃ): 高攻撃性・積極妨害・猪突猛進`,
        `- clumsy(おっちょこちょい): マイペース・判断揺らぎ`,
        `- athlete(体育会系): ジャンプ多用・バランス攻め`,
        `- follower(追従型): 先行ランナー追従`,
        `- trickster(いたずら好き): 側面撹乱・急接近掴み`,
        `数値範囲: speedBonus(-0.04〜0.05), intelligenceDelta(-0.15〜0.18), aggressionDelta(-0.15〜0.2), jumpBiasDelta(-0.15〜0.25)。`,
        `tacticは safe / rush / flank / follow のいずれか。`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: 'Return concise valid JSON only matching the requested schema.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              strategies: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    archetype: { type: 'string' },
                    speedBonus: { type: 'number' },
                    intelligenceDelta: { type: 'number' },
                    aggressionDelta: { type: 'number' },
                    jumpBiasDelta: { type: 'number' },
                    tactic: { type: 'string' },
                  },
                  required: [
                    'archetype',
                    'speedBonus',
                    'intelligenceDelta',
                    'aggressionDelta',
                    'jumpBiasDelta',
                    'tactic',
                  ],
                },
              },
            },
            required: ['strategies'],
          },
        },
      });

      const text = interaction.output_text?.trim() || '';
      if (!text) {
        res.status(502).json({ error: 'Geminiから有効な応答が得られませんでした。' });
        return;
      }

      const parsed = JSON.parse(text) as { strategies?: Array<Record<string, unknown>> };
      const list = Array.isArray(parsed.strategies) ? parsed.strategies : [];
      const result: Record<string, CpuStrategyHint> = {};

      for (const item of list) {
        const key = typeof item.archetype === 'string' ? item.archetype : '';
        if (!ALLOWED_ARCHETYPES.has(key)) continue;
        const rawTactic = typeof item.tactic === 'string' ? item.tactic : 'safe';
        const tactic = rawTactic === 'rush' || rawTactic === 'flank' || rawTactic === 'follow' ? rawTactic : 'safe';
        result[key] = {
          speedBonus: clampNum(item.speedBonus, -0.04, 0.05, 0),
          intelligenceDelta: clampNum(item.intelligenceDelta, -0.15, 0.18, 0),
          aggressionDelta: clampNum(item.aggressionDelta, -0.15, 0.2, 0),
          jumpBiasDelta: clampNum(item.jumpBiasDelta, -0.15, 0.25, 0),
          tactic,
        };
      }

      res.json({ source: 'gemini', strategies: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini呼び出しエラー';
      res.status(502).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Campus Rumble server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
