import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

const defaultAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

interface CustomApiConfig {
  apiMode?: 'builtin' | 'custom';
  apiUrl?: string;
  apiKey?: string;
  model?: string;
}

interface ContentPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface NormalizedTurn {
  role: 'user' | 'model';
  parts: ContentPart[];
}

function resolveThinkingLevel(level?: string): ThinkingLevel {
  switch (level) {
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM;
    case 'LOW':
    default:
      return ThinkingLevel.LOW;
  }
}

function normalizeChatContents(
  history: ChatMessageInput[],
  imageBase64?: string,
  imageMimeType?: string
): NormalizedTurn[] {
  const cleaned = history
    .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0)
    .map((item) => ({
      role: (item.role === 'model' ? 'model' : 'user') as 'user' | 'model',
      text: item.text.trim(),
    }));

  if (cleaned.length === 0) return [];

  const merged: Array<{ role: 'user' | 'model'; text: string }> = [];
  for (const item of cleaned) {
    const last = merged[merged.length - 1];
    if (last && last.role === item.role) {
      last.text = `${last.text}\n${item.text}`;
    } else {
      merged.push({ ...item });
    }
  }

  if (merged[0]?.role === 'model') {
    merged.unshift({
      role: 'user',
      text: '（微信聊天窗口已打开，请延续之前的语气与记忆自然对话）',
    });
  }

  if (merged[merged.length - 1]?.role === 'model') {
    merged.push({
      role: 'user',
      text: '（对方没有立刻回复，只是安静看着聊天框，请你自然地接着往下说一句）',
    });
  }

  const turns: NormalizedTurn[] = merged.map((item) => ({
    role: item.role,
    parts: [{ text: item.text }],
  }));

  if (imageBase64 && typeof imageBase64 === 'string' && imageBase64.length > 32) {
    const lastTurn = turns[turns.length - 1];
    if (lastTurn && lastTurn.role === 'user') {
      lastTurn.parts.push({
        inlineData: {
          mimeType: (imageMimeType || 'image/jpeg').split(';')[0].trim() || 'image/jpeg',
          data: imageBase64,
        },
      });
    }
  }

  return turns;
}

function extractGeminiText(resp: unknown): string {
  if (!resp || typeof resp !== 'object') return '';
  const r = resp as {
    text?: string;
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };
  if (typeof r.text === 'string' && r.text.length > 0) return r.text;
  const parts = r.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    return parts
      .map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .filter(Boolean)
      .join('');
  }
  return '';
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return trimmed;
}

function extractReadableError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error || '请求失败');
  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('401') ||
    raw.includes('403')
  ) {
    return {
      status: 403,
      message: 'API Key 无效或权限不足，请检查接口设置或密钥配置。',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: '当前接口调用次数已达上限，请稍后再试或切换其他可用接口。',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: '模型或接口地址不可用，请检查自定义 URL 与模型名称。',
    };
  }
  return {
    status: 500,
    message: raw.length > 160 ? '模型服务暂时波动，请点击重试。' : raw,
  };
}

function isGeminiEndpoint(url?: string): boolean {
  const trimmed = (url || '').trim().toLowerCase();
  if (!trimmed) return true;
  return trimmed.includes('generativelanguage.googleapis.com');
}

function resolveOpenAiEndpoint(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (cleaned.endsWith('/chat/completions')) return cleaned;
  if (cleaned.endsWith('/v1')) return `${cleaned}/chat/completions`;
  if (cleaned.match(/\/v\d+$/)) return `${cleaned}/chat/completions`;
  return `${cleaned}/v1/chat/completions`;
}

async function callOpenAiCompatible(params: {
  apiUrl: string;
  apiKey: string;
  model: string;
  contents: unknown;
  systemInstruction?: string;
  responseMimeType?: string;
  jsonSchemaHint?: string;
}): Promise<{ text: string }> {
  const endpoint = resolveOpenAiEndpoint(params.apiUrl);
  const messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
  }> = [];

  const systemParts = [params.systemInstruction || ''];
  if (params.responseMimeType === 'application/json') {
    systemParts.push(
      `请严格只输出合法 JSON，不要包含 Markdown 代码块或任何额外解释。${
        params.jsonSchemaHint ? `格式要求：${params.jsonSchemaHint}` : ''
      }`
    );
  }
  const sysText = systemParts.filter(Boolean).join('\n\n').trim();
  if (sysText) {
    messages.push({ role: 'system', content: sysText });
  }

  if (typeof params.contents === 'string') {
    messages.push({ role: 'user', content: params.contents });
  } else if (Array.isArray(params.contents)) {
    for (const turn of params.contents as NormalizedTurn[]) {
      const role = turn.role === 'model' ? 'assistant' : 'user';
      const hasImage = Array.isArray(turn.parts) && turn.parts.some((p) => Boolean(p.inlineData));
      if (!hasImage) {
        const text = (turn.parts || [])
          .map((p) => p.text || '')
          .filter(Boolean)
          .join('\n');
        if (text) messages.push({ role, content: text });
      } else {
        const contentArr: Array<{ type: string; text?: string; image_url?: { url: string } }> = [];
        for (const p of turn.parts) {
          if (p.text) {
            contentArr.push({ type: 'text', text: p.text });
          } else if (p.inlineData) {
            contentArr.push({
              type: 'image_url',
              image_url: {
                url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}`,
              },
            });
          }
        }
        messages.push({ role, content: contentArr });
      }
    }
  }

  const bodyPayload: Record<string, unknown> = {
    model: params.model,
    messages,
    temperature: 0.85,
  };
  if (params.responseMimeType === 'application/json') {
    bodyPayload.response_format = { type: 'json_object' };
  }

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify(bodyPayload),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`自定义 API 返回 ${resp.status}: ${errText.slice(0, 120)}`);
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('自定义 API 未返回有效文本');
  }
  return { text: content.trim() };
}

async function generateWithFallback(params: {
  contents: unknown;
  systemInstruction?: string;
  thinkingLevel?: ThinkingLevel;
  responseMimeType?: string;
  responseSchema?: unknown;
  jsonSchemaHint?: string;
  customConfig?: CustomApiConfig;
}): Promise<{ text: string }> {
  const custom = params.customConfig;
  if (custom?.apiMode === 'custom') {
    const apiKey = (custom.apiKey || '').trim();
    const apiUrl = (custom.apiUrl || '').trim();
    const model = (custom.model || '').trim();

    if (!apiKey) {
      throw new Error('403: 请先在接口设置中填写自定义 API Key。');
    }

    if (isGeminiEndpoint(apiUrl)) {
      const customGemini = new GoogleGenAI({
        apiKey,
        ...(apiUrl ? { httpOptions: { baseUrl: apiUrl } } : {}),
      });
      const chosenModel = model || FALLBACK_MODEL;
      const cfg: Record<string, unknown> = {};
      if (params.systemInstruction) cfg.systemInstruction = params.systemInstruction;
      if (params.responseMimeType) cfg.responseMimeType = params.responseMimeType;
      if (params.responseSchema) cfg.responseSchema = params.responseSchema;
      const resp = await customGemini.models.generateContent({
        model: chosenModel,
        contents: params.contents as never,
        config: cfg as never,
      });
      return { text: extractGeminiText(resp) };
    }

    if (!model) {
      throw new Error('404: 请先在接口设置中填写自定义模型名称（如 gpt-4o-mini / deepseek-chat）。');
    }

    return await callOpenAiCompatible({
      apiUrl,
      apiKey,
      model,
      contents: params.contents,
      systemInstruction: params.systemInstruction,
      responseMimeType: params.responseMimeType,
      jsonSchemaHint: params.jsonSchemaHint,
    });
  }

  const buildConfig = (model: string) => {
    const cfg: Record<string, unknown> = {};
    if (params.systemInstruction) cfg.systemInstruction = params.systemInstruction;
    if (params.responseMimeType) cfg.responseMimeType = params.responseMimeType;
    if (params.responseSchema) cfg.responseSchema = params.responseSchema;
    if (model === PRIMARY_MODEL && params.thinkingLevel) {
      cfg.thinkingConfig = { thinkingLevel: params.thinkingLevel };
    }
    return cfg;
  };

  try {
    const resp = await defaultAi.models.generateContent({
      model: PRIMARY_MODEL,
      contents: params.contents as never,
      config: buildConfig(PRIMARY_MODEL) as never,
    });
    return { text: extractGeminiText(resp) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || '');
    const isQuotaOrRate =
      msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('quota');
    if (!isQuotaOrRate) throw err;

    const resp = await defaultAi.models.generateContent({
      model: FALLBACK_MODEL,
      contents: params.contents as never,
      config: buildConfig(FALLBACK_MODEL) as never,
    });
    return { text: extractGeminiText(resp) };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      ok: true,
      model: PRIMARY_MODEL,
      fallbackModel: FALLBACK_MODEL,
      configured: hasKey,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/health', async (req, res) => {
    try {
      const { customConfig } = (req.body || {}) as { customConfig?: CustomApiConfig };
      if (customConfig?.apiMode === 'custom') {
        const result = await generateWithFallback({
          contents: '只回复两个字：正常',
          systemInstruction: '连接检测测试，只需简短回答“正常”。',
          customConfig,
        });
        res.json({
          ok: true,
          configured: true,
          mode: 'custom',
          model: customConfig.model || FALLBACK_MODEL,
          probeReply: result.text.slice(0, 24),
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const hasKey = Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      );
      res.json({
        ok: true,
        mode: 'builtin',
        model: PRIMARY_MODEL,
        fallbackModel: FALLBACK_MODEL,
        configured: hasKey,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  const VALID_EMOTIONS = new Set([
    'gentle_peek',
    'neutral',
    'blush',
    'smirk',
    'angry',
    'peek',
    'blink',
    'sad',
    'sleepy',
  ]);

  const VALID_ACTIONS = new Set([
    'none',
    'stretch',
    'pat_head',
    'lean_in',
    'head_tilt',
    'adjust_collar',
    'relax_sigh',
  ]);

  app.post('/api/chat', async (req, res) => {
    try {
      const {
        systemInstruction,
        history,
        thinkingLevel,
        structuredEmotion,
        imageBase64,
        imageMimeType,
        customConfig,
      } = req.body as {
        systemInstruction?: string;
        history?: ChatMessageInput[];
        thinkingLevel?: string;
        structuredEmotion?: boolean;
        imageBase64?: string;
        imageMimeType?: string;
        customConfig?: CustomApiConfig;
      };

      if (!Array.isArray(history) || history.length === 0) {
        res.status(400).json({ error: '缺少对话内容，请先输入消息再发送。' });
        return;
      }

      const contents = normalizeChatContents(history, imageBase64, imageMimeType);
      if (contents.length === 0) {
        res.status(400).json({ error: '有效消息不能为空。' });
        return;
      }

      const response = await generateWithFallback({
        contents,
        systemInstruction: systemInstruction || '你正在进行真实自然的微信文字聊天。',
        thinkingLevel: resolveThinkingLevel(thinkingLevel),
        customConfig,
        ...(structuredEmotion
          ? {
              responseMimeType: 'application/json',
              jsonSchemaHint:
                '{"emotion":"gentle_peek|neutral|blush|smirk|angry|peek|sad|sleepy","action":"none|stretch|pat_head|lean_in|head_tilt|adjust_collar|relax_sigh","reply":"纯台词文本"}',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  emotion: {
                    type: Type.STRING,
                    enum: [
                      'gentle_peek',
                      'neutral',
                      'blush',
                      'smirk',
                      'angry',
                      'peek',
                      'blink',
                      'sad',
                      'sleepy',
                    ],
                    description:
                      '当前回复时角色最贴合的真实情绪：gentle_peek温柔浅笑带偷看、neutral平静、blush脸红害羞、smirk偷笑开心、angry生气吃醋、peek暗中偷看打量、sad委屈沉默、sleepy困倦轻声',
                  },
                  action: {
                    type: Type.STRING,
                    enum: [
                      'none',
                      'stretch',
                      'pat_head',
                      'lean_in',
                      'head_tilt',
                      'adjust_collar',
                      'relax_sigh',
                    ],
                    description:
                      '当前伴随的正常人自然日常动作：none平静保持、stretch伸懒腰、pat_head探身摸摸对方的头、lean_in前倾靠近看、head_tilt轻歪头、adjust_collar整理衣领袖口、relax_sigh放松长舒一口气',
                  },
                  reply: {
                    type: Type.STRING,
                    description: '角色直接开口说出的纯对话台词，绝对禁止包含括号或星号动作描写',
                  },
                },
                required: ['emotion', 'action', 'reply'],
              },
            }
          : {}),
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: '对方暂时没发出内容，请点一次重试。' });
        return;
      }

      if (structuredEmotion) {
        const cleanedJsonCandidate = stripJsonCodeFence(rawText);
        const jsonMatch = cleanedJsonCandidate.match(/\{[\s\S]*\}/);
        const candidates = [cleanedJsonCandidate, ...(jsonMatch ? [jsonMatch[0]] : [])];
        for (const candidate of candidates) {
          try {
            const parsed = JSON.parse(candidate) as {
              emotion?: string;
              action?: string;
              reply?: string;
            };
            const replyText = String(parsed.reply || '').trim();
            const emotion =
              parsed.emotion && VALID_EMOTIONS.has(parsed.emotion) ? parsed.emotion : 'gentle_peek';
            const action =
              parsed.action && VALID_ACTIONS.has(parsed.action) ? parsed.action : 'none';
            if (replyText) {
              res.json({ reply: replyText, emotion, action });
              return;
            }
          } catch {
            // Try next candidate or fall back
          }
        }
      }

      res.json({ reply: rawText, emotion: 'gentle_peek', action: 'none' });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/summarize', async (req, res) => {
    try {
      const { characterName, userName, messages, customConfig } = req.body as {
        characterName?: string;
        userName?: string;
        messages?: Array<{ sender: string; text: string; time?: string }>;
        customConfig?: CustomApiConfig;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: '暂无可用于总结的聊天记录。' });
        return;
      }

      const transcript = messages
        .slice(-40)
        .map((m) => `${m.sender}: ${m.text}`)
        .join('\n');

      const response = await generateWithFallback({
        contents: `请从以下「${characterName || '角色'}」与「${userName || '我'}」的聊天记录中，提炼 2 到 4 条最值得长期记住的关键事实、约定、偏好或关系变化。每条要简短精准（不超过 45 字），便于后续对话直接回忆使用。\n\n聊天记录：\n${transcript}`,
        systemInstruction:
          '你是角色长期记忆整理助手，只提取明确发生过或约定好的事实，不要脑补未出现的情节。',
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        jsonSchemaHint: '[{"title":"简短标题","content":"具体内容"}]',
        customConfig,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: '简短记忆标题，例如：周六去海边散步的约定',
              },
              content: {
                type: Type.STRING,
                description: '具体记忆内容，保留人名、时间、物品与细节',
              },
            },
            required: ['title', 'content'],
          },
        },
      });

      const raw = stripJsonCodeFence(response.text || '[]');
      const parsed = JSON.parse(raw);
      res.json({ memories: Array.isArray(parsed) ? parsed : [] });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/diary', async (req, res) => {
    try {
      const { systemInstruction, recentTranscript, characterName, userName, customConfig } =
        req.body as {
          systemInstruction?: string;
          recentTranscript?: string;
          characterName?: string;
          userName?: string;
          customConfig?: CustomApiConfig;
        };

      const prompt = `请你完全以「${characterName || '角色'}」的第一人称口吻，写一篇今天私下里记录在手机备忘录里的短日记（120~260字）。结合你最近和「${userName || '对方'}」聊过的内容，写出真实细腻的心理活动、小细节和没说出口的一点想法，不要写成总结报告，也不要加标题。\n\n最近对话参考：\n${recentTranscript || '（今天还没有聊太多，只是想起了对方。）'}`;

      const response = await generateWithFallback({
        contents: prompt,
        systemInstruction: systemInstruction || '保持角色本人的一贯性格、语气与内心细节。',
        thinkingLevel: ThinkingLevel.LOW,
        customConfig,
      });

      res.json({ entry: (response.text ?? '').trim() });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/forum-reply', async (req, res) => {
    try {
      const {
        mode,
        board,
        title,
        content,
        userComment,
        userNickname,
        mood,
        existingAuthors,
        customConfig,
      } = req.body as {
        mode?: 'replies' | 'new_topic';
        board?: string;
        title?: string;
        content?: string;
        userComment?: string;
        userNickname?: string;
        mood?: 'casual' | 'warm';
        existingAuthors?: string[];
        customConfig?: CustomApiConfig;
      };

      const toneHint =
        mood === 'warm'
          ? '论坛整体氛围温柔友善、接地气，大家认真讨论或安慰。'
          : '论坛整体氛围像真实的高校匿名版或天涯生活版，说话自然口语化、有吐槽也有干货，各抒己见。';

      if (mode === 'new_topic') {
        const response = await generateWithFallback({
          contents: `请为一个校园与日常生活混合的匿名论坛随机创作一个全新的帖子主题（绝对不要写蛋包饭或便利店打字），并同时生成 4 到 6 个不同匿名用户的回帖讨论。版块为「${
            board || '校园日常'
          }」。${toneHint} 每个回帖必须紧扣该主题本身，有具体细节与不同视角。`,
          systemInstruction:
            '你是匿名论坛内容生成器，所有角色网名和回复都必须像真人发帖，禁止空洞敷衍。',
          thinkingLevel: ThinkingLevel.LOW,
          responseMimeType: 'application/json',
          customConfig,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              author: { type: Type.STRING, description: '发帖楼主匿名网名' },
              title: { type: Type.STRING, description: '帖子标题，12~26字' },
              content: { type: Type.STRING, description: '主楼正文，50~130字' },
              replies: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    author: { type: Type.STRING, description: '匿名回帖网友网名' },
                    content: { type: Type.STRING, description: '紧扣主题的评论内容' },
                  },
                  required: ['author', 'content'],
                },
              },
            },
            required: ['author', 'title', 'content', 'replies'],
          },
        });
        const parsed = JSON.parse(stripJsonCodeFence(response.text || '{}'));
        res.json(parsed);
        return;
      }

      const response = await generateWithFallback({
        contents: `论坛帖子版块：「${board || '校园日常'}」\n标题：${title || ''}\n主楼内容：${
          content || ''
        }\n用户「${userNickname || '匿名路人'}」刚刚在楼里发言：${
          userComment || '（发起了这个主题讨论）'
        }\n\n请生成 4 到 6 条来自不同匿名网友的回复（避开已有网名：${(
          existingAuthors || []
        ).join('、')}）。每条回复都必须紧扣当前帖子主题和用户刚才的发言，给出有血有肉、观点或经历各不相同的真实回应。${toneHint}`,
        systemInstruction:
          '你模拟匿名论坛里 4~6 个正在刷帖的真实网友，回复内容紧扣主题且口语自然。',
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        customConfig,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              author: { type: Type.STRING, description: '匿名网友网名' },
              content: { type: Type.STRING, description: '与主题直接相关的回复内容' },
            },
            required: ['author', 'content'],
          },
        },
      });

      const parsed = JSON.parse(stripJsonCodeFence(response.text || '[]'));
      res.json({ replies: Array.isArray(parsed) ? parsed : [] });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/browser-visit', async (req, res) => {
    try {
      const { query, customConfig } = req.body as {
        query?: string;
        customConfig?: CustomApiConfig;
      };
      if (!query?.trim()) {
        res.status(400).json({ error: '请输入搜索词' });
        return;
      }
      const response = await generateWithFallback({
        contents: `用户在手机浏览器里搜索或访问了：「${query.trim()}」。请创意生成一条合理的网页浏览记录结果，包含网页标题、拟真域名、分类（如 校园/生活/料理/手工/科技/阅读）、简短摘要和约 120 字的正文。`,
        systemInstruction: '你是本地浏览器的网页内容生成器，内容自然真实、条理清晰。',
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        jsonSchemaHint: '{"title":"","domain":"","category":"","summary":"","content":""}',
        customConfig,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            domain: { type: Type.STRING },
            category: { type: Type.STRING },
            summary: { type: Type.STRING },
            content: { type: Type.STRING },
          },
          required: ['title', 'domain', 'category', 'summary', 'content'],
        },
      });
      const parsed = JSON.parse(stripJsonCodeFence(response.text || '{}'));
      res.json(parsed);
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType, customConfig } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        customConfig?: CustomApiConfig;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 32) {
        res.status(400).json({ error: '未收到有效语音数据' });
        return;
      }

      const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
      const customKey =
        customConfig?.apiMode === 'custom' && isGeminiEndpoint(customConfig.apiUrl)
          ? (customConfig.apiKey || '').trim()
          : '';
      const client = customKey
        ? new GoogleGenAI({
            apiKey: customKey,
            ...(customConfig?.apiUrl
              ? { httpOptions: { baseUrl: customConfig.apiUrl.trim() } }
              : {}),
          })
        : defaultAi;

      const response = await client.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: audioBase64,
              },
            },
            {
              text: '请准确转写这段中文语音通话内容，只输出说话人真实说出的中文或夹杂外语原文，不要添加任何解释、括号备注或多余标点。如果只有静音或环境杂音，请返回空字符串。',
            },
          ],
        },
      });

      const text = extractGeminiText(response).trim();
      res.json({ text });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/schedule', async (req, res) => {
    try {
      const {
        characterName,
        characterPersona,
        personaSummary,
        dateStr,
        weekdayLabel,
        fixedRoutines,
        routinesText,
        weatherText,
        recentContext,
        memoryHints,
        customConfig,
      } = req.body as {
        characterName?: string;
        characterPersona?: string;
        personaSummary?: string;
        dateStr?: string;
        weekdayLabel?: string;
        fixedRoutines?: Array<{ title: string; startTime: string; endTime: string; kind: string }>;
        routinesText?: string;
        weatherText?: string;
        recentContext?: string;
        memoryHints?: string;
        customConfig?: CustomApiConfig;
      };

      const routineText =
        Array.isArray(fixedRoutines) && fixedRoutines.length > 0
          ? fixedRoutines
              .map(
                (r) =>
                  `${r.startTime}-${r.endTime} ${r.title}（${r.kind === 'sleep' ? '睡眠休息' : '固定事务'}）`
              )
              .join('；')
          : routinesText?.trim() || '00:00-07:30 睡觉；09:00-12:00 日常事务';

      const personaText = (characterPersona || personaSummary || '').slice(0, 320);
      const contextText = (recentContext || memoryHints || '').trim();

      const prompt = [
        `请为角色「${characterName || 'Load'}」规划 ${dateStr || '今天'}（${weekdayLabel || ''}）的 4 到 5 条真实日常时间线日程。`,
        `角色设定参考：${personaText}`,
        `固定作息要求（必须优先尊重时间段，不得冲突）：${routineText}`,
        weatherText ? `当日天气氛围：${weatherText}` : '',
        contextText ? `最近互动背景：${contextText}` : '',
        `要求：贴合校园/学生会/日常生活与恋爱细节，每条包含具体地点、简短内心独白（第一人称口吻，10~28字）、起始时间(HH:MM)和持续分钟数。不要出现测试员或抓bug等字样。`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await generateWithFallback({
        contents: prompt,
        systemInstruction: '你是角色日常作息编排助手，严格输出结构化 JSON 日程数组。',
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        jsonSchemaHint:
          '[{"startTime":"08:30","durationMin":60,"title":"","location":"","monologue":"","importance":"normal","iconKind":"work"}]',
        customConfig,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              startTime: { type: Type.STRING, description: 'HH:MM 格式开始时间，例如 08:30' },
              durationMin: { type: Type.INTEGER, description: '持续分钟数，例如 90' },
              title: { type: Type.STRING, description: '日程正文，12~34字，自然生动' },
              location: { type: Type.STRING, description: '具体地点，如 学生会资料室、公寓厨房' },
              monologue: { type: Type.STRING, description: '角色的一句简短心声，10~28字' },
              importance: {
                type: Type.STRING,
                enum: ['normal', 'important'],
                description: '普通或重点事项',
              },
              iconKind: {
                type: Type.STRING,
                enum: ['sleep', 'work', 'meal', 'leisure', 'study'],
              },
            },
            required: [
              'startTime',
              'durationMin',
              'title',
              'location',
              'monologue',
              'importance',
              'iconKind',
            ],
          },
        },
      });

      const parsed = JSON.parse(stripJsonCodeFence(response.text || '[]'));
      res.json({ items: Array.isArray(parsed) ? parsed : [] });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const { text, emotion, characterName, customConfig } = req.body as {
        text?: string;
        emotion?: string;
        characterName?: string;
        customConfig?: CustomApiConfig;
      };

      const sourceText = String(text || '').trim();
      if (!sourceText) {
        res.status(400).json({ error: '缺少需要配音的台词内容' });
        return;
      }

      const emotionHintMap: Record<string, string> = {
        gentle_peek: 'gentle, composed, softly affectionate',
        neutral: 'calm, poised, understated',
        blush: 'slightly flustered yet trying to remain composed, warm breathy whisper',
        smirk: 'amused, lightly teasing, quietly confident',
        angry: 'low, cold, subtly irritated and possessive, restraining anger',
        peek: 'playfully observant, teasing, intimate',
        sad: 'soft, fragile, quietly hurt yet gentle',
        sleepy: 'drowsy, slow, soothing low murmur',
      };
      const moodStyle = emotionHintMap[emotion || 'gentle_peek'] || 'calm, composed, gently teasing';

      // Step 1: Translate exact meaning of Chinese bubble into natural Japanese spoken dialogue
      const translationResp = await generateWithFallback({
        contents: `角色「${characterName || 'Load'}」的中文台词：\n${sourceText}`,
        systemInstruction:
          '你是一位资深乙女视觉小说日语本地化脚本师。请把用户的中文恋人台词精准翻译成自然口语日语（保持完全相同的含义、第二人称亲密距离感、轻微占有欲与石田彰式清冷温柔的少年感/青年感语尾，如「〜だね」「〜かな」「〜しろよ」「〜だろう？」）。绝对只输出翻译后的纯日语台词本身，严禁任何解释、括号、假名注音或多余符号。',
        thinkingLevel: ThinkingLevel.LOW,
        customConfig,
      });

      const japaneseText = translationResp.text
        .replace(/^[「『"']|[」』"']$/g, '')
        .replace(/（[^）]*）|\([^)]*\)/g, '')
        .trim();

      if (!japaneseText) {
        res.status(502).json({ error: '日语台词转换失败' });
        return;
      }

      const ttsPrompt = {
        role: 'user',
        parts: [
          {
            text: japaneseText,
            speechMetadata: {
              style: `Japanese anime male lead voice inspired by voice actor Akira Ishida: calm, silky, crystal-clear mid-high young-man tenor, ${moodStyle}, natural Japanese conversational cadence.`,
            },
          },
        ],
      };

      let ttsResp;
      try {
        ttsResp = await ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-tts',
          contents: [ttsPrompt] as never,
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Puck' },
              },
            },
          } as never,
        });
      } catch {
        ttsResp = await ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [ttsPrompt] as never,
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Puck' },
              },
            },
          } as never,
        });
      }

      const inlineData = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: '语音生成暂时未返回音频数据' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: inlineData?.mimeType || 'audio/wav',
        japaneseText,
      });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
