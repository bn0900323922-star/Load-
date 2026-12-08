import { EngineConfig, LoadEmotion } from '../types';
import { toCustomApiPayload } from './apiClient';

interface CachedTtsAudio {
  audioBase64: string;
  mimeType: string;
  japaneseText: string;
}

const ttsMemoryCache = new Map<string, CachedTtsAudio>();
let activeAudioEl: HTMLAudioElement | null = null;
let activePlayToken = 0;

export function stopLoadVoice(): void {
  activePlayToken += 1;
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore pause errors
    }
    activeAudioEl = null;
  }
}

export async function playLoadJapaneseVoice(params: {
  text: string;
  characterName?: string;
  emotion?: LoadEmotion | string;
  engine?: EngineConfig;
  onStart?: (japaneseText: string) => void;
  onEnd?: () => void;
  onError?: (msg: string) => void;
}): Promise<void> {
  const cleanText = String(params.text || '').trim();
  if (!cleanText) return;

  const token = ++activePlayToken;
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }

  const cacheKey = `${params.emotion || 'gentle_peek'}::${cleanText}`;

  try {
    let cached = ttsMemoryCache.get(cacheKey);
    if (!cached) {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          emotion: params.emotion || 'gentle_peek',
          characterName: params.characterName || 'Load',
          customConfig: params.engine ? toCustomApiPayload(params.engine) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.audioBase64) {
        throw new Error(data?.error || '语音合成暂不可用');
      }
      cached = {
        audioBase64: String(data.audioBase64),
        mimeType: String(data.mimeType || 'audio/wav'),
        japaneseText: String(data.japaneseText || ''),
      };
      if (ttsMemoryCache.size > 40) {
        const firstKey = ttsMemoryCache.keys().next().value;
        if (firstKey) ttsMemoryCache.delete(firstKey);
      }
      ttsMemoryCache.set(cacheKey, cached);
    }

    if (token !== activePlayToken) return;

    const audio = new Audio(`data:${cached.mimeType};base64,${cached.audioBase64}`);
    activeAudioEl = audio;
    params.onStart?.(cached.japaneseText);

    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (token === activePlayToken) {
        params.onEnd?.();
      }
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (token === activePlayToken) {
        params.onError?.('语音播放失败');
        params.onEnd?.();
      }
    };

    await audio.play();
  } catch (err) {
    if (token === activePlayToken) {
      params.onError?.(err instanceof Error ? err.message : '语音播放失败');
      params.onEnd?.();
    }
  }
}
