import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Volume2,
  VolumeX,
  RotateCcw,
  Send,
  AlertCircle,
  Palette,
  Phone,
  Hand,
  AudioLines,
} from 'lucide-react';
import {
  CharacterCard,
  ChatMessage,
  CompanionDecor,
  CompanionOutfit,
  EngineConfig,
  LoadAction,
  LoadEmotion,
  MemoryItem,
  PhoneAppId,
  UserPersona,
  WeatherSnapshot,
  WorldbookEntry,
} from '../../types';
import { buildRoleplayPrompt, cleanDialogueReply } from '../../utils/promptBuilder';
import { toCustomApiPayload } from '../../utils/apiClient';
import { playWechatSendChime } from '../../utils/sound';
import { playLoadJapaneseVoice, stopLoadVoice } from '../../utils/tts';
import { PhoneStatusBar } from '../PhoneStatusBar';
import {
  DECOR_OPTIONS,
  LoadLive2DStage,
  OUTFIT_CONFIG,
  TouchInteractionZone,
  normalizeCompanionDecor,
} from './LoadLive2DStage';

interface CompanionAppProps {
  timeText: string;
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  engine: EngineConfig;
  outfit: CompanionOutfit;
  decor: CompanionDecor;
  defaultEmotion: LoadEmotion;
  companionMessages: ChatMessage[];
  weatherSnapshot?: WeatherSnapshot;
  autoPlayVoice?: boolean;
  onToggleAutoPlayVoice?: () => void;
  onBack: () => void;
  onChangeOutfit: (outfit: CompanionOutfit) => void;
  onChangeDecor: (decor: CompanionDecor) => void;
  onChangeDefaultEmotion: (emotion: LoadEmotion) => void;
  onUpdateMessages: (next: ChatMessage[]) => void;
  onStartCall?: (mode: 'video' | 'audio') => void;
  onLockApp?: (appId: PhoneAppId, reason: string) => void;
  onCharBuyMallGift?: (query: string) => void;
  onCharIncomingCall?: (mode: 'video' | 'audio', openingLine: string) => void;
  onTriggerAngryIntrusion?: (line: string) => void;
}

const HEAD_PAT_VARIETY_THEMES = [
  '耳尖发热装作镇定反客为主',
  '顺势偏头往掌心里轻蹭，顺便抱怨你手有点凉',
  '小声哼了一声，说只有你能这样碰他头发',
  '把你手腕反握住，问是不是刚惹了什么祸才来哄他',
  '提起之前梦里和猫耳有关的小事反过来逗你',
  '顺着你的指尖垂眼笑了一下，要你今晚哪也不准去',
  '一边让你摸，一边拿刚看到的天气或夜宵顺便叮嘱你两句',
  '反问你摸完之后打算怎么补偿他今天的等待',
  '装作很受用其实尾巴都要翘起来，提醒你手别停下',
  '故意靠近半步，说刚刚其实一直在看着屏幕那头的你',
];

export const CompanionApp: React.FC<CompanionAppProps> = ({
  timeText,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  engine,
  outfit,
  decor,
  defaultEmotion,
  companionMessages,
  weatherSnapshot,
  autoPlayVoice = false,
  onToggleAutoPlayVoice,
  onBack,
  onChangeOutfit,
  onChangeDecor,
  onUpdateMessages,
  onStartCall,
  onLockApp,
  onCharBuyMallGift,
  onCharIncomingCall,
  onTriggerAngryIntrusion,
}) => {
  const [input, setInput] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const [isSpeakingLip, setIsSpeakingLip] = useState(false);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [failedSnapshot, setFailedSnapshot] = useState<ChatMessage[] | null>(null);
  const [failedCue, setFailedCue] = useState<string | undefined>(undefined);
  const [failedIsProactive, setFailedIsProactive] = useState(false);

  const [currentEmotion, setCurrentEmotion] = useState<LoadEmotion>(defaultEmotion || 'gentle_peek');
  const [currentAction, setCurrentAction] = useState<LoadAction>('none');
  const [actionSeq, setActionSeq] = useState(0);
  const [decorPickerOpen, setDecorPickerOpen] = useState(false);

  const [stageSpeech, setStageSpeech] = useState<{ id: string; text: string } | null>(null);

  const recentUtterancesRef = useRef<string[]>([]);
  const patCountRef = useRef<number>(0);

  const [ambientOn, setAmbientOn] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const lipTimerRef = useRef<number | null>(null);

  const lastActivityAtRef = useRef<number>(Date.now());
  const nextProactiveDelayRef = useRef<number>(140000 + Math.random() * 80000);
  const consecutiveProactiveRef = useRef<number>(0);
  const maxTypedInCycleRef = useRef<string>('');
  const erasedDraftRef = useRef<string>('');
  const lastTypingPeekAtRef = useRef<number>(0);
  const lastPeekedDraftRef = useRef<string>('');

  const normalizedDecor = normalizeCompanionDecor(decor);

  const charMessages = useMemo(
    () => companionMessages.filter((m) => m.characterId === activeCharacter.id),
    [companionMessages, activeCharacter.id]
  );

  const latestCharacterMsg = useMemo(
    () => [...charMessages].reverse().find((m) => m.sender === 'character') || null,
    [charMessages]
  );

  const rememberUtterance = (line: string) => {
    const clean = line.trim();
    if (!clean) return;
    recentUtterancesRef.current = [...recentUtterancesRef.current.slice(-17), clean];
  };

  const triggerSpeakingMouth = (text: string) => {
    if (lipTimerRef.current) clearTimeout(lipTimerRef.current);
    const durationMs = Math.min(6200, Math.max(2200, text.length * 135));
    setIsSpeakingLip(true);
    lipTimerRef.current = window.setTimeout(() => {
      setIsSpeakingLip(false);
      lipTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    setStageSpeech(null);
    if (charMessages.length === 0) {
      setCurrentEmotion('gentle_peek');
    } else {
      const lastChar = [...charMessages].reverse().find((m) => m.sender === 'character');
      setCurrentEmotion(lastChar?.emotion || 'gentle_peek');
      recentUtterancesRef.current = charMessages
        .filter((m) => m.sender === 'character')
        .slice(-10)
        .map((m) => m.text);
    }
    lastActivityAtRef.current = Date.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCharacter.id]);

  useEffect(() => {
    return () => {
      stopLoadVoice();
      if (lipTimerRef.current) clearTimeout(lipTimerRef.current);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const handlePlayJapaneseVoice = (speechText: string, emo?: LoadEmotion) => {
    const clean = speechText.trim();
    if (!clean) return;
    if (isPlayingVoice) {
      stopLoadVoice();
      setIsPlayingVoice(false);
      return;
    }
    setIsPlayingVoice(true);
    void playLoadJapaneseVoice({
      text: clean,
      characterName: activeCharacter.name,
      emotion: emo || currentEmotion,
      engine,
      onEnd: () => setIsPlayingVoice(false),
      onError: () => setIsPlayingVoice(false),
    });
  };

  const markUserActivity = () => {
    lastActivityAtRef.current = Date.now();
    consecutiveProactiveRef.current = 0;
    nextProactiveDelayRef.current = 140000 + Math.random() * 80000;
  };

  const toggleAmbientSound = () => {
    if (ambientOn) {
      if (gainRef.current && audioCtxRef.current) {
        gainRef.current.gain.setTargetAtTime(0.0001, audioCtxRef.current.currentTime, 0.25);
      }
      setAmbientOn(false);
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        const ctx = new AudioCtx();
        const bufferSize = ctx.sampleRate * 3;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = data[i];
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 480;

        const gain = ctx.createGain();
        gain.gain.value = 0.001;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start();

        audioCtxRef.current = ctx;
        gainRef.current = gain;
      }

      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      if (gainRef.current && audioCtxRef.current) {
        gainRef.current.gain.setTargetAtTime(0.045, audioCtxRef.current.currentTime, 0.35);
      }
      setAmbientOn(true);
    } catch {
      setAmbientOn(false);
    }
  };

  const requestCompanionReply = async (
    snapshot: ChatMessage[],
    options?: {
      activeOutfit?: CompanionOutfit;
      isProactive?: boolean;
      hiddenCue?: string;
      saveToRecord?: boolean;
      liveDraftOverride?: string;
      erasedDraftOverride?: string;
    }
  ) => {
    const activeOutfit = options?.activeOutfit || outfit;
    const isProactive = Boolean(options?.isProactive);
    const saveToRecord = options?.saveToRecord !== false;

    setIsReplying(true);
    setErrorBanner('');
    setFailedSnapshot(null);
    setFailedCue(options?.hiddenCue);
    setFailedIsProactive(isProactive);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const assembled = buildRoleplayPrompt(
        activeCharacter,
        userPersona,
        worldbook,
        memories,
        snapshot,
        engine,
        '',
        {
          companionMode: 'chat',
          companionOutfit: activeOutfit,
          strictDialogueOnly: true,
          isProactiveBeat: isProactive,
          liveTypingDraft: options?.liveDraftOverride ?? input.trim(),
          erasedDraftHint: options?.erasedDraftOverride ?? erasedDraftRef.current,
          weatherSnapshot,
        }
      );

      if (saveToRecord) {
        erasedDraftRef.current = '';
        maxTypedInCycleRef.current = '';
      }

      const antiRepeatBlock =
        recentUtterancesRef.current.length > 0
          ? `\n【严禁重复要求】以下这些句子是你最近刚说过的，这次绝对不能重复或改写相似句式，请务必换全新话题、口癖或角度来说：\n${recentUtterancesRef.current
              .slice(-8)
              .map((line, i) => `${i + 1}. ${line}`)
              .join('\n')}`
          : '';

      const lengthCue =
        '\n【陪伴模式发言长度】请写出2到3句自然饱含情绪与细节的口语台词（约40~80字），像视觉小说男主那样把想法和关心完整表达出来，只输出纯台词，不要任何括号动作描写。';

      let historyPayload =
        assembled.historyPayload.length > 0
          ? [...assembled.historyPayload]
          : [{ role: 'user' as const, text: '我推门走进来坐在你身边。' }];

      if (options?.hiddenCue) {
        historyPayload = [
          ...historyPayload,
          { role: 'user' as const, text: `${options.hiddenCue}${lengthCue}${antiRepeatBlock}` },
        ];
      } else if (isProactive) {
        const proactiveScenarios = [
          '[场景契机：房间里静了一会儿，你主动挑起一个生活新话题或打趣她刚才在想什么，自然温柔地陪她聊天。]',
          '[场景契机：你侧头看了眼窗外天气，接着顺便带着一点占有欲问她待会儿有什么打算、有没有乖乖喝水休息。]',
          '[场景契机：你伸了个小懒腰把注意力转回她身上，顺嘴说起今天一件细节小事并哄她多说几句给你听。]',
        ];
        historyPayload = [
          ...historyPayload,
          {
            role: 'user' as const,
            text: `${
              proactiveScenarios[Math.floor(Math.random() * proactiveScenarios.length)]
            }${lengthCue}${antiRepeatBlock}`,
          },
        ];
      } else {
        const lastIdx = historyPayload.length - 1;
        if (lastIdx >= 0 && historyPayload[lastIdx].role === 'user') {
          historyPayload[lastIdx] = {
            ...historyPayload[lastIdx],
            text: `${historyPayload[lastIdx].text}\n（${lengthCue}${antiRepeatBlock}）`,
          };
        }
      }

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: assembled.systemInstruction,
          history: historyPayload,
          thinkingLevel: engine.thinkingLevel,
          structuredEmotion: true,
          customConfig: toCustomApiPayload(engine),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '连接暂时中断，请点击重试');
      }

      const rawWithLock = String(data.reply || '').replace(/\|\|\|/g, ' ').trim();
      const lockMatch = rawWithLock.match(/\[锁App[:：]([a-zA-Z_]+)[:：]([^\]]+)\]/);
      if (lockMatch && onLockApp) {
        const targetApp = lockMatch[1].trim().toLowerCase() as PhoneAppId;
        const reason = lockMatch[2].trim();
        if (['shop', 'browser', 'game', 'diary', 'wallet', 'schedule', 'memory', 'forum'].includes(targetApp)) {
          onLockApp(targetApp, reason || '先锁起来，好好陪我一会儿。');
        }
      }
      const giftMatch = rawWithLock.match(/\[买礼物[:：]([^\]]+)\]/);
      if (giftMatch && onCharBuyMallGift) {
        onCharBuyMallGift(giftMatch[1].trim());
      }
      const wantsVideoCall = /\[发起视频\]/.test(rawWithLock);
      const wantsAudioCall = /\[发起语音\]/.test(rawWithLock);

      const rawReply = rawWithLock
        .replace(/\[锁App[:：][^\]]+\]/g, '')
        .replace(/\[买礼物[:：][^\]]+\]/g, '')
        .replace(/\[发起(?:视频|语音)\]/g, '')
        .trim();
      const pureDialogue = cleanDialogueReply(rawReply);
      if (!pureDialogue) {
        throw new Error('没有收到有效回复，请点击重试');
      }

      if ((wantsVideoCall || wantsAudioCall) && onCharIncomingCall) {
        window.setTimeout(() => {
          onCharIncomingCall(wantsVideoCall ? 'video' : 'audio', pureDialogue);
        }, 700);
      }

      const nextEmotion = (data.emotion as LoadEmotion) || 'gentle_peek';
      const nextAction = (data.action as LoadAction) || 'head_tilt';

      setCurrentEmotion(nextEmotion);
      setCurrentAction(nextAction);
      setActionSeq((s) => s + 1);
      triggerSpeakingMouth(pureDialogue);
      rememberUtterance(pureDialogue);

      const msgId = `comp_char_${Date.now()}`;
      setStageSpeech({ id: msgId, text: pureDialogue });
      if (autoPlayVoice) {
        setIsPlayingVoice(true);
        void playLoadJapaneseVoice({
          text: pureDialogue,
          characterName: activeCharacter.name,
          emotion: nextEmotion,
          engine,
          onEnd: () => setIsPlayingVoice(false),
          onError: () => setIsPlayingVoice(false),
        });
      }

      if (saveToRecord) {
        const replyMsg: ChatMessage = {
          id: msgId,
          characterId: activeCharacter.id,
          sender: 'character',
          text: pureDialogue,
          emotion: nextEmotion,
          timestamp: Date.now(),
        };
        onUpdateMessages([...snapshot, replyMsg]);
      }
      if (
        onTriggerAngryIntrusion &&
        (nextEmotion === 'angry' || (nextEmotion === 'sad' && Math.random() < 0.35)) &&
        Math.random() < 0.14
      ) {
        onTriggerAngryIntrusion(pureDialogue);
      }
      lastActivityAtRef.current = Date.now();
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      setErrorBanner(
        isTimeout
          ? '响应超时，请点击右侧重试'
          : err instanceof Error
          ? err.message
          : '发送失败，请稍后重试'
      );
      setFailedSnapshot(snapshot);
    } finally {
      clearTimeout(timeoutId);
      setIsReplying(false);
    }
  };

  // Live typing draft awareness
  useEffect(() => {
    const draft = input.trim();
    if (draft.length < 2 || isReplying || isSpeakingLip || decorPickerOpen) {
      return;
    }
    if (draft === lastPeekedDraftRef.current) return;
    if (Date.now() - lastTypingPeekAtRef.current < 52000) return;

    const tid = window.setTimeout(() => {
      if (isReplying || isSpeakingLip) return;
      const latestDraft = input.trim();
      if (latestDraft.length < 2 || latestDraft === lastPeekedDraftRef.current) return;
      lastTypingPeekAtRef.current = Date.now();
      lastPeekedDraftRef.current = latestDraft;
      void requestCompanionReply(companionMessages, {
        liveDraftOverride: latestDraft,
        hiddenCue: `[实时打字窥见提示：用户已经在输入框里打出了「${latestDraft}」又停下没发。你明明看得见她在打什么，带着心照不宣的宠溺逗她快说出来。]`,
        saveToRecord: false,
      });
    }, 4800);

    return () => window.clearTimeout(tid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, isReplying, isSpeakingLip, decorPickerOpen]);

  // Proactive check-ins when quiet
  useEffect(() => {
    const id = window.setInterval(() => {
      if (
        isReplying ||
        isSpeakingLip ||
        input.trim().length > 0 ||
        Boolean(errorBanner) ||
        decorPickerOpen ||
        consecutiveProactiveRef.current >= 2
      ) {
        return;
      }
      const elapsed = Date.now() - lastActivityAtRef.current;
      if (elapsed >= nextProactiveDelayRef.current) {
        consecutiveProactiveRef.current += 1;
        lastActivityAtRef.current = Date.now();
        nextProactiveDelayRef.current = 170000 + Math.random() * 90000;
        requestCompanionReply(companionMessages, { isProactive: true, saveToRecord: false });
      }
    }, 5000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReplying, isSpeakingLip, input, errorBanner, decorPickerOpen, companionMessages]);

  const sendUserSpeech = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isReplying) return;

    const capturedErased =
      erasedDraftRef.current && erasedDraftRef.current !== text ? erasedDraftRef.current : '';
    markUserActivity();
    playWechatSendChime();

    const userMsg: ChatMessage = {
      id: `comp_user_${Date.now()}`,
      characterId: activeCharacter.id,
      sender: 'user',
      text,
      timestamp: Date.now(),
    };
    const nextSnapshot = [...companionMessages, userMsg];
    onUpdateMessages(nextSnapshot);
    setInput('');
    await requestCompanionReply(nextSnapshot, {
      saveToRecord: true,
      liveDraftOverride: '',
      erasedDraftOverride: capturedErased,
    });
  };

  const triggerUniqueHeadPat = () => {
    if (isReplying) return;
    markUserActivity();
    patCountRef.current += 1;
    const count = patCountRef.current;
    const theme = HEAD_PAT_VARIETY_THEMES[(count - 1) % HEAD_PAT_VARIETY_THEMES.length];

    setCurrentEmotion('blush');
    setCurrentAction('pat_head');
    setActionSeq((s) => s + 1);

    requestCompanionReply(companionMessages, {
      hiddenCue: `[第 ${count} 次摸头互动提示：用户刚刚又抬手温柔地摸了摸你的头。本次请围绕「${theme}」来反应，不要和前面任何一次摸头说一样的话！]`,
      saveToRecord: false,
    });
  };

  const handleTouchInteraction = (zone: TouchInteractionZone) => {
    if (isReplying) return;
    if (zone === 'pet_head') {
      triggerUniqueHeadPat();
      return;
    }
    markUserActivity();
    const outfitName = OUTFIT_CONFIG[outfit].label;
    const silentCueByZone: Record<Exclude<TouchInteractionZone, 'pet_head'>, string> = {
      caught_peek:
        '[静默触碰提示：用户发现你一直在看她并点了过来，你唇角微微扬起一点，自然地用两句温柔的话回应并反逗她。]',
      poke_cheek:
        '[静默触碰提示：用户伸手轻轻戳了戳你的脸颊，你耳尖泛红地偏头看她，顺势握住她指尖说几句宠溺的话。]',
      touch_outfit: `[静默触碰提示：用户轻轻拉了拉你这件${outfitName}的衣袖，你把她拉近一点，低声问她是不是喜欢你穿这件。]`,
    };
    requestCompanionReply(companionMessages, {
      hiddenCue: silentCueByZone[zone],
      saveToRecord: false,
    });
  };

  const handleOutfitSwitch = (nextOutfit: CompanionOutfit) => {
    if (nextOutfit === outfit) return;
    markUserActivity();
    onChangeOutfit(nextOutfit);
    setCurrentEmotion(nextOutfit === 'outing' ? 'gentle_peek' : 'neutral');
    setCurrentAction('adjust_collar');
    setActionSeq((s) => s + 1);
  };

  const handleResetCompanion = () => {
    markUserActivity();
    stopLoadVoice();
    setIsPlayingVoice(false);
    const others = companionMessages.filter((m) => m.characterId !== activeCharacter.id);
    onUpdateMessages(others);
    recentUtterancesRef.current = [];
    setStageSpeech(null);
    setCurrentEmotion('gentle_peek');
    setCurrentAction('head_tilt');
    setActionSeq((s) => s + 1);
    setErrorBanner('');
    setFailedSnapshot(null);
  };

  const displayedSpeechText = stageSpeech
    ? cleanDialogueReply(stageSpeech.text)
    : latestCharacterMsg
    ? cleanDialogueReply(latestCharacterMsg.text)
    : '';

  return (
    <div className="flex-1 flex flex-col bg-[#14161D] text-stone-800 overflow-hidden relative select-none">
      {/* Minimal Clean Top Bar (Video Camera & Smile Icons Removed) */}
      <div className="relative z-30 shrink-0 bg-white/95 backdrop-blur-md border-b border-stone-200/80">
        <PhoneStatusBar timeText={timeText} tone="dark" />
        <div className="h-[42px] px-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="返回桌面"
            className="min-w-[44px] min-h-[40px] px-2 flex items-center gap-0.5 text-[13px] font-medium text-[#5A5E68] hover:text-[#2E3138] rounded-xl whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>返回</span>
          </button>

          <span className="text-[13px] font-semibold text-[#3C4049] truncate">
            {activeCharacter.name}
          </span>

          <div className="flex items-center shrink-0">
            {onStartCall && (
              <button
                type="button"
                onClick={() => onStartCall('audio')}
                aria-label="语音通话"
                title="打语音电话"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[#6E727B] hover:bg-[#F2F3F6] transition-colors"
              >
                <Phone className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setDecorPickerOpen((v) => !v)}
              aria-label="切换场景"
              title="切换空盒子场景"
              className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl transition-colors ${
                decorPickerOpen
                  ? 'text-[#3C4049] bg-[#EEF0F4]'
                  : 'text-[#6E727B] hover:bg-[#F2F3F6]'
              }`}
            >
              <Palette className="w-4 h-4" />
            </button>
            {onToggleAutoPlayVoice && (
              <button
                type="button"
                onClick={onToggleAutoPlayVoice}
                aria-label={autoPlayVoice ? '关闭自动日语配音' : '开启自动日语配音'}
                title={autoPlayVoice ? '日语语音（石田彰风）自动播报中' : '开启日语语音自动播报'}
                className={`min-w-[36px] min-h-[38px] px-1.5 flex items-center gap-1 rounded-xl text-[10.5px] font-medium transition-colors ${
                  autoPlayVoice
                    ? 'text-violet-700 bg-violet-100/90'
                    : 'text-[#6E727B] hover:bg-[#F2F3F6]'
                }`}
              >
                <AudioLines className="w-3.5 h-3.5" />
                <span>日语</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleAmbientSound}
              aria-label={ambientOn ? '关闭环境音' : '开启环境音'}
              className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl transition-colors ${
                ambientOn ? 'text-[#3C4049] bg-[#EEF0F4]' : 'text-[#6E727B] hover:bg-[#F2F3F6]'
              }`}
            >
              {ambientOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleResetCompanion}
              aria-label="重置对话"
              title="重新开始"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[#6E727B] hover:bg-[#F2F3F6] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Empty Box Scene Selector Drawer */}
        {decorPickerOpen && (
          <div className="px-3 pb-2.5 border-t border-stone-200/70 pt-2 bg-[#F8F9FB]">
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <span className="text-[11px] font-medium text-[#6E727B]">切换场景（空盒子）</span>
              <button
                type="button"
                onClick={() => setDecorPickerOpen(false)}
                className="text-[11px] text-[#8E929B] hover:text-[#4E525A] px-1.5 py-0.5"
              >
                收起
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {DECOR_OPTIONS.map((opt) => {
                const selected = normalizedDecor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      markUserActivity();
                      onChangeDecor(opt.id);
                      setDecorPickerOpen(false);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-medium border transition-colors truncate ${
                      selected
                        ? 'bg-[#3A3D45] text-white border-[#3A3D45]'
                        : 'bg-white text-[#5E626B] border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Stage with Empty Box Backdrop + Visual Novel Dialogue Box */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <LoadLive2DStage
          outfit={outfit}
          decor={normalizedDecor}
          emotion={currentEmotion}
          action={currentAction}
          actionSeq={actionSeq}
          isTypingByUser={input.trim().length > 0}
          isCharacterSpeaking={isSpeakingLip}
          characterName={activeCharacter.name}
          onInteract={handleTouchInteraction}
        />

        {/* Compact Top-Left Outfit Switcher & Pat Head Action */}
        <div className="pointer-events-none absolute top-2.5 inset-x-3 z-20 flex items-center justify-between gap-2">
          <div className="pointer-events-auto inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-white/82 backdrop-blur-md border border-white/60 shadow-sm">
            {(Object.keys(OUTFIT_CONFIG) as CompanionOutfit[]).map((key) => {
              const item = OUTFIT_CONFIG[key];
              const active = outfit === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleOutfitSwitch(key)}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-medium transition-colors ${
                    active
                      ? 'bg-[#2E3138] text-white'
                      : 'text-[#5A5E68] hover:text-[#2E3138]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isReplying}
            onClick={triggerUniqueHeadPat}
            className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/85 hover:bg-white backdrop-blur-md border border-white/70 text-[11px] font-medium text-[#3C4049] shadow-sm disabled:opacity-50 active:scale-95 transition-all"
          >
            <Hand className="w-3.5 h-3.5 text-rose-500" />
            <span>摸头</span>
          </button>
        </div>

        {/* Visual Novel Bottom Dialogue Panel */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 pb-3 pt-8 bg-gradient-to-t from-black/50 via-black/15 to-transparent flex flex-col gap-2">
          {errorBanner && (
            <div className="pointer-events-auto w-full rounded-xl bg-rose-50/95 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-center justify-between gap-2 shadow-sm">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                <span className="truncate">{errorBanner}</span>
              </div>
              {failedSnapshot && (
                <button
                  type="button"
                  onClick={() =>
                    requestCompanionReply(failedSnapshot, {
                      isProactive: failedIsProactive,
                      hiddenCue: failedCue,
                      saveToRecord: !failedIsProactive && !failedCue,
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-medium shrink-0"
                >
                  重试
                </button>
              )}
            </div>
          )}

          {(Boolean(displayedSpeechText) || isReplying) && (
            <div className="pointer-events-auto rounded-2xl bg-white/92 backdrop-blur-md border border-white/80 shadow-[0_8px_24px_rgba(0,0,0,0.16)] px-3.5 pt-2.5 pb-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#2E3138] text-white text-[10.5px] font-semibold tracking-wide">
                  {activeCharacter.name}
                </span>
                <div className="flex items-center gap-2">
                  {isReplying && (
                    <span className="text-[10.5px] text-[#7A7E87]">正在回应…</span>
                  )}
                  {displayedSpeechText && !isReplying && (
                    <button
                      type="button"
                      onClick={() => handlePlayJapaneseVoice(displayedSpeechText, currentEmotion)}
                      aria-label={isPlayingVoice ? '停止日语配音' : '播放日语配音'}
                      className={`px-2 py-0.5 rounded-lg text-[10.5px] font-medium flex items-center gap-1 transition-colors ${
                        isPlayingVoice
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#EEF0F4] text-[#4C515C] hover:bg-[#E1E4EB]'
                      }`}
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>{isPlayingVoice ? '播报中' : '日语配音'}</span>
                    </button>
                  )}
                </div>
              </div>
              {displayedSpeechText && (
                <p className="text-[13px] leading-[1.6] text-[#2F333B] select-text max-h-[112px] overflow-y-auto phone-scroll whitespace-pre-wrap break-words">
                  {displayedSpeechText}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Simple Clean Bottom Input Bar */}
      <div className="relative z-30 shrink-0 bg-white border-t border-stone-200/80 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => {
              markUserActivity();
              const nextVal = e.target.value;
              const trimmedNext = nextVal.trim();
              if (trimmedNext.length >= maxTypedInCycleRef.current.length) {
                maxTypedInCycleRef.current = trimmedNext;
              } else if (
                maxTypedInCycleRef.current.length >= 3 &&
                trimmedNext.length <= Math.max(1, maxTypedInCycleRef.current.length - 3)
              ) {
                erasedDraftRef.current = maxTypedInCycleRef.current;
              }
              setInput(nextVal);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendUserSpeech(input);
              }
            }}
            placeholder="对他说点什么，或点上方摸摸他的头…"
            className="flex-1 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#F4F5F7] border border-stone-200/80 text-[13px] text-[#3C4049] placeholder:text-[#A4A8B0] focus:outline-none focus:border-stone-400"
          />
          <button
            type="button"
            disabled={!input.trim() || isReplying}
            onClick={() => sendUserSpeech(input)}
            aria-label="发送消息"
            className="w-10 h-10 rounded-xl bg-[#2E3138] text-white hover:bg-[#1F2126] disabled:opacity-35 flex items-center justify-center shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
