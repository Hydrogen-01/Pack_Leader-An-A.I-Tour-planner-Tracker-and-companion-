import { Router, Request, Response } from 'express';
import { env } from '../config/environment';
import { sendSuccess } from '../utils/api-response';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/error-handler';
import { logger } from '../utils/logger';

interface AiSuggestion {
  name: string;
  state: string;
  tagline: string;
  estimatedDays: string;
  estimatedBudgetInr: number;
  climateTip: string;
  caption: string;
}

const FALLBACK_DESTINATIONS: (AiSuggestion & { moods: string[]; seasons: string[] })[] = [
  {
    name: 'Tirthan Valley',
    state: 'Himachal Pradesh',
    tagline: 'Quiet Himalayan river valley, pine trails & zero crowd stress',
    estimatedDays: '4–5 days',
    estimatedBudgetInr: 12500,
    climateTip: 'Crisp chilly evenings — carry thermal layers, fleece & waterproof shoes.',
    caption: 'Trading noise for river songs and pine air in Tirthan Valley.',
    moods: ['relaxing', 'scenic', 'adventure'],
    seasons: ['winter', 'spring', 'summer'],
  },
  {
    name: 'Ziro',
    state: 'Arunachal Pradesh',
    tagline: 'Golden rice terraces, bamboo villages & calm misty hills',
    estimatedDays: '5–6 days',
    estimatedBudgetInr: 17500,
    climateTip: 'Keep Inner Line Permit (ILP) printed & pack warm rainproof layers.',
    caption: 'Slow mornings where mist kisses the paddy fields — Ziro Valley.',
    moods: ['scenic', 'relaxing', 'adventure'],
    seasons: ['winter', 'spring', 'autumn'],
  },
  {
    name: 'Gokarna',
    state: 'Karnataka',
    tagline: 'Cliffside hidden beaches, lantern nights & calm coastal trails',
    estimatedDays: '3–4 days',
    estimatedBudgetInr: 10500,
    climateTip: 'Breezy coastal evenings; carry sunscreen, ORS & light cotton wear.',
    caption: 'Golden cliffs, salty breeze, and nowhere else to be — Gokarna.',
    moods: ['relaxing', 'scenic', 'road trip'],
    seasons: ['winter', 'spring', 'monsoon'],
  },
  {
    name: 'Hampi',
    state: 'Karnataka',
    tagline: 'Ancient boulder-strewn kingdom, sunrise ruins & soulful cafés',
    estimatedDays: '3–4 days',
    estimatedBudgetInr: 9500,
    climateTip: 'Warm days — explore ruins early morning and hydrate frequently.',
    caption: 'Walking through centuries painted in golden stone — Hampi.',
    moods: ['spiritual', 'scenic', 'road trip'],
    seasons: ['winter', 'spring'],
  },
  {
    name: 'Kalimpong',
    state: 'West Bengal',
    tagline: 'Peaceful monasteries, orchid ridges & quiet Himalayan sunsets',
    estimatedDays: '3–4 days',
    estimatedBudgetInr: 9000,
    climateTip: 'Fog rolls in fast after 4 PM — keep warm layers & offline maps ready.',
    caption: 'Above the rush, wrapped in clouds and monastery chimes — Kalimpong.',
    moods: ['relaxing', 'scenic', 'spiritual'],
    seasons: ['winter', 'spring', 'autumn'],
  },
  {
    name: 'Chikmagalur',
    state: 'Karnataka',
    tagline: 'Misty coffee estates, Mullayanagiri peak & winding forest roads',
    estimatedDays: '3–4 days',
    estimatedBudgetInr: 11000,
    climateTip: 'Pack a light rain jacket for mist and hill showers.',
    caption: 'Espresso air, emerald hills, and winding roads — Chikmagalur.',
    moods: ['relaxing', 'road trip', 'scenic', 'adventure'],
    seasons: ['winter', 'monsoon', 'spring'],
  },
  {
    name: 'Bundi',
    state: 'Rajasthan',
    tagline: 'Unspoiled blue lanes, stepwells, hilltop forts & desert calm',
    estimatedDays: '2–3 days',
    estimatedBudgetInr: 7500,
    climateTip: 'Pleasant winter sunshine; carry sunglasses and water bottles.',
    caption: 'Blue alleys, quiet stepwells, and timeless stories — Bundi.',
    moods: ['spiritual', 'relaxing', 'scenic'],
    seasons: ['winter', 'spring'],
  },
  {
    name: 'Varkala',
    state: 'Kerala',
    tagline: 'Red sea cliffs, soothing waves, Ayurvedic calm & sunset decks',
    estimatedDays: '3–4 days',
    estimatedBudgetInr: 11500,
    climateTip: 'Humid coastal air — keep light clothes, hat & sunscreen handy.',
    caption: 'Red cliffs above endless blue — unwinding in Varkala.',
    moods: ['relaxing', 'scenic', 'spiritual'],
    seasons: ['winter', 'spring', 'monsoon'],
  },
  {
    name: 'Spiti',
    state: 'Himachal Pradesh',
    tagline: 'High-altitude desert skies, ancient monasteries & dramatic passes',
    estimatedDays: '7+ days',
    estimatedBudgetInr: 22000,
    climateTip: 'Acclimatize slowly, carry ORS & heavy sub-zero layers.',
    caption: 'Where the sky feels close enough to touch — Spiti Valley.',
    moods: ['adventure', 'road trip', 'scenic'],
    seasons: ['summer', 'spring'],
  },
];

function buildFallbackResponse(mood: string, season: string, days: string, excludeNames: string[]) {
  const excludedSet = new Set(excludeNames.map((n) => n.toLowerCase().trim()));
  const m = mood.toLowerCase();
  const s = season.toLowerCase();

  let pool = FALLBACK_DESTINATIONS.filter((d) => !excludedSet.has(d.name.toLowerCase()));
  if (pool.length < 3) pool = FALLBACK_DESTINATIONS;

  const scored = [...pool].sort((a, b) => {
    const scoreA = (a.moods.includes(m) ? 2 : 0) + (a.seasons.includes(s) ? 2 : 0);
    const scoreB = (b.moods.includes(m) ? 2 : 0) + (b.seasons.includes(s) ? 2 : 0);
    return scoreB - scoreA;
  });

  const suggestions: AiSuggestion[] = scored.slice(0, 3).map(({ moods: _m, seasons: _s, ...rest }) => rest);
  return {
    reply: `Here are 3 fresh, peaceful Indian destinations matched to your **${mood}** mood for **${days} days** in **${season}**. Tap **Plan This Trip** to map the route immediately!`,
    suggestions,
    provider: 'smart-fallback' as const,
  };
}

const router = Router();
router.use(requireAuth);

/**
 * @route   POST /api/ai/suggest
 * @desc    Suggest unique Indian destinations & captions using Gemini (server-side key)
 * @access  Private
 */
router.post(
  '/suggest',
  asyncHandler(async (req: Request, res: Response) => {
    const {
      message = '',
      mood = 'scenic',
      season = 'winter',
      days = '3-5',
      travelMode = 'group',
      history = [],
      excludeNames = [],
    } = req.body || {};

    const cleanExclude: string[] = Array.isArray(excludeNames)
      ? excludeNames.map((x) => String(x).trim()).filter(Boolean).slice(0, 30)
      : [];

    const recentHistoryText = Array.isArray(history)
      ? history
          .slice(-6)
          .map((h: any) => `${h.role === 'user' ? 'User' : 'Destina'}: ${String(h.text || '').slice(0, 220)}`)
          .join('\n')
      : '';

    if (!env.geminiApiKey) {
      sendSuccess(res, buildFallbackResponse(mood, season, days, cleanExclude), 'Suggestions generated');
      return;
    }

    try {
      const prompt = `You are Destina (Destination + Destiny), a warm, emotionally intelligent Indian travel companion inside Pack Leader.
Recent conversation:
${recentHistoryText || '(New conversation)'}

Latest user message: "${String(message).slice(0, 500)}"
Mood: ${mood}
Season: ${season}
Vacation days: ${days}
Travel mode: ${travelMode}
DO NOT suggest ANY of these already-suggested places: ${cleanExclude.length ? cleanExclude.join(', ') : 'none'}

IMPORTANT RULES:
1. Suggest ONLY real, specific places in INDIA (city, town, hill station, or valley name that can be found on OpenStreetMap/India maps).
2. Respect the user's emotional state, who they are traveling with, offbeat requests, and budget. Prefer unique, soulful, offbeat destinations when asked for something different.
3. Never repeat any excluded destination.
4. Respond ONLY with valid JSON (no markdown fences) in this exact shape:
{
  "reply": "Warm, empathetic, personalized 1-3 sentence response referencing what the user actually said",
  "suggestions": [
    {
      "name": "Exact searchable Indian city/town/valley name",
      "state": "Exact Indian state name",
      "tagline": "Concise 8-14 word vibe description",
      "estimatedDays": "e.g. 4-5 days",
      "estimatedBudgetInr": 12000,
      "climateTip": "Short practical weather/safety/packing tip",
      "caption": "Short heartfelt travel caption ready to post"
    }
  ]
}
Return exactly 3 distinct Indian destinations.`;

      const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview'];
      let parsed: any = null;

      for (const model of modelsToTry) {
        try {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
            env.geminiApiKey
          )}`;

          const geminiRes = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.9,
                maxOutputTokens: 1100,
                responseMimeType: 'application/json',
              },
            }),
          });

          if (!geminiRes.ok) {
            const errTxt = (await geminiRes.text()).slice(0, 200);
            logger.warn(`[Destina] ${model} HTTP ${geminiRes.status}: ${errTxt}`);
            continue;
          }

          const data: any = await geminiRes.json();
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const jsonText = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
          const candidate = JSON.parse(jsonText);

          if (Array.isArray(candidate?.suggestions) && candidate.suggestions.length > 0) {
            parsed = candidate;
            logger.info(`[Destina] Responded via ${model}`);
            break;
          }
        } catch (modelErr: any) {
          logger.warn(`[Destina] ${model} failed: ${modelErr?.message || modelErr}`);
        }
      }

      if (!parsed) {
        sendSuccess(res, buildFallbackResponse(mood, season, days, cleanExclude), 'Suggestions generated');
        return;
      }

      sendSuccess(
        res,
        {
          reply: String(parsed.reply || 'Here are 3 fresh places picked just for you!'),
          suggestions: parsed.suggestions.slice(0, 3),
          provider: 'gemini',
        },
        'Destina suggestions generated'
      );
    } catch (err: any) {
      logger.warn(`[Destina] Error: ${err?.message || err}`);
      sendSuccess(res, buildFallbackResponse(mood, season, days, cleanExclude), 'Suggestions generated');
    }
  })
);

export const aiRoutes = router;
