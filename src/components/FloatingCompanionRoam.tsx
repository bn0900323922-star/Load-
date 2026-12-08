import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CharacterCard,
  ChatMessage,
  CompanionOutfit,
  EngineConfig,
  LoadAction,
  LoadEmotion,
  MemoryItem,
  PhoneAppId,
  UserPersona,
  WeatherSnapshot,
  WorldbookEntry,
} from '../types';
import { buildRoleplayPrompt, cleanDialogueReply } from '../utils/promptBuilder';
import { toCustomApiPayload } from '../utils/apiClient';
import { playWechatSendChime } from '../utils/sound';
import { ChibiLoadSprite, ChibiPoseMode, ChibiStrideMode } from './ChibiLoadSprite';

export interface ChibiSummonSignal {
  seq: number;
  forcedMood?: 'coaxed' | 'cry' | 'gift_happy';
  giftName?: string;
}

interface FloatingCompanionRoamProps {
  currentView: 'home' | PhoneAppId;
  desktopPage?: 0 | 1;
  onChangeDesktopPage?: (page: 0 | 1) => void;
  hiddenOnScreen?: boolean;
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  engine: EngineConfig;
  outfit: CompanionOutfit;
  weatherSnapshot?: WeatherSnapshot;
  savedPos?: { x: number; y: number };
  isHidden?: boolean;
  summonSignal?: ChibiSummonSignal | null;
  onSavePos: (pos: { x: number; y: number }) => void;
  onChangeHidden: (hidden: boolean) => void;
  onAngrySummonBlocked?: () => void;
}

type RoamPresence = 'offscreen' | 'peeking' | 'entering' | 'present' | 'leaving_angry';

const VIEW_CONTEXT_LABELS: Record<'home' | PhoneAppId, string> = {
  home: '手机主桌面，正滑来滑去看看点什么',
  chat: '微信聊天列表或对话界面',
  shop: '拾光虚拟商城，正在挑东西看商品',
  wallet: '钱包页面，在看卡片和亲属卡',
  browser: '手机浏览器，在搜东西浏览网页',
  forum: '陪伴空间',
  game: '双人小游戏界面，正在对局',
  schedule: '角色日程表，在看今天和每周的作息安排',
  character: '人设卡页面，在调整角色或自己的头像资料',
  worldbook: '世界书设定页面',
  memory: '长期记忆库页面',
  engine: '接口、导出备份与记忆引擎设置页面',
  diary: '私密日记页面',
  locks: '应用锁状态查看页面',
};

const SHOO_REGEX = /(走开|别烦|烦死|滚|回去|不理你|别出来|不想见|不想理|讨厌|消失|退下|一边去)/;
const INVITE_REFUSE_REGEX = /(不可以|不行|不要|别出来|算了|忙|不准|滚|走开|不许)/;
const INVITE_ACCEPT_REGEX = /(可以|好呀|好啊|好|行|出来|来吧|贴贴|嗯|要|欢迎|快出来)/;

const CLINGY_CRY_LINES = [
  '呜……你刚才那么凶，现在又双击叫我，我才不走，就要赖在这里看着你……',
  '吸溜……不准再赶我回去了，我就赖在你屏幕上不走了，好不好嘛……',
  '呜呜……明明舍不得我吧，我不管，我要一直黏在这里盯着你……',
];

function stripPetEmojisAndStickers(raw: string): string {
  return String(raw || '')
    .replace(/\[[^\]\n]{1,64}\]/g, '')
    .replace(/【[^】\n]{1,64}】/g, '')
    .replace(/<[^>\n]{1,48}>/g, '')
    .replace(/:[a-zA-Z0-9_+-]{2,28}:/g, '')
    .replace(/\*[^*\n]{1,48}\*/g, '')
    .replace(/[（(][^）)\n]{1,28}[）)]/g, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}♡♥❤❥★☆♪♫✨]/gu, '')
    .replace(/(?:QwQ|qwq|QAQ|qaq|TvT|T_T|>_<|><|<3|\^ω\^|\^_\^|￣▽￣|O_o|o_O|UwU|OwO|;w;|\/ω＼)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const SPRITE_W = 104;
const SPRITE_H = 134;
const INITIAL_PEEK_DELAY_MS = 180_000; // 3 minutes after entering before subtly peeking out

export const FloatingCompanionRoam: React.FC<FloatingCompanionRoamProps> = ({
  currentView,
  desktopPage = 0,
  onChangeDesktopPage,
  hiddenOnScreen = false,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  engine,
  outfit,
  weatherSnapshot,
  savedPos,
  isHidden,
  summonSignal,
  onSavePos,
  onChangeHidden,
  onAngrySummonBlocked,
}) => {
  const defaultTargetPos = useMemo(() => {
    if (savedPos && savedPos.x >= 0 && savedPos.x <= 245) {
      return savedPos;
    }
    return { x: 18, y: 468 };
  }, [savedPos]);

  // Strictly isolated desk-pet conversation state ("陪伴和桌宠的对话不会同步")
  const [roamMessages, setRoamMessages] = useState<ChatMessage[]>([]);
  const latestRoamMsgsRef = useRef<ChatMessage[]>(roamMessages);
  latestRoamMsgsRef.current = roamMessages;

  const [, setPos] = useState<{ x: number; y: number }>(() => defaultTargetPos);
  const [presence, setPresence] = useState<RoamPresence>('offscreen');
  const [bubbleState, setBubbleState] = useState<{ key: number; text: string } | null>(null);
  const [emotion, setEmotion] = useState<LoadEmotion>('gentle_peek');
  const [action, setAction] = useState<LoadAction>('none');
  const [poseMode, setPoseMode] = useState<ChibiPoseMode>('stand');
  const [isWalking, setIsWalking] = useState(false);
  const [isDraggingSprite, setIsDraggingSprite] = useState(false);
  const [isCrying, setIsCrying] = useState(false);
  const [facing, setFacing] = useState<1 | -1>(1);
  const [showPatGlow, setShowPatGlow] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [miniInput, setMiniInput] = useState('');

  // Movable ultra-minimal composer offset
  const [composerPos, setComposerPos] = useState<{ x: number; y: number }>({ x: 84, y: 516 });
  const composerDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 84, origY: 516 });

  // Occasional "Can I come out to play?" mini popup prompt
  const [playInviteOpen, setPlayInviteOpen] = useState(false);
  const [playInviteReply, setPlayInviteReply] = useState('');
  const [playInviteReaction, setPlayInviteReaction] = useState<{
    mode: 'cry' | 'happy';
    text: string;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const figRef = useRef<HTMLDivElement>(null);

  const bubbleTimerRef = useRef<number | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const arriveTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const leaveFinishTimerRef = useRef<number | null>(null);
  const peekStepOutTimerRef = useRef<number | null>(null);
  const pendingLeaveRef = useRef(false);
  const hasDoneInitialPeekRef = useRef(false);
  const lastCuriosityAtRef = useRef<number>(Date.now());
  const prevViewRef = useRef<string>(currentView);
  const hasGreetedOnceRef = useRef(false);
  const hiddenOnScreenRef = useRef(hiddenOnScreen);
  hiddenOnScreenRef.current = hiddenOnScreen;
  const currentViewRef = useRef(currentView);
  currentViewRef.current = currentView;
  const desktopPageRef = useRef<0 | 1>(desktopPage);
  desktopPageRef.current = desktopPage;
  const onChangeDesktopPageRef = useRef(onChangeDesktopPage);
  onChangeDesktopPageRef.current = onChangeDesktopPage;
  const isHiddenRef = useRef(Boolean(isHidden));
  isHiddenRef.current = Boolean(isHidden);
  const handledSummonSeqRef = useRef<number>(0);
  const wasDismissedByShooRef = useRef<boolean>(false);

  const motionRef = useRef({
    presence: 'offscreen' as RoamPresence,
    visualX: -155,
    visualY: defaultTargetPos.y,
    targetX: defaultTargetPos.x,
    targetY: defaultTargetPos.y,
    isWalking: false,
    curDy: 0,
    curRot: 0,
    prevTimeMs: 0,
    isDragging: false,
  });

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  const parentBounds = useMemo(() => ({ w: 382, h: 780 }), []);

  useLayoutEffect(() => {
    motionRef.current.presence = presence;
    if (presence !== 'offscreen' && containerRef.current) {
      const m = motionRef.current;
      containerRef.current.style.transform = `translate3d(${m.visualX.toFixed(
        2
      )}px, ${m.visualY.toFixed(2)}px, 0)`;
    }
  }, [presence]);

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
      if (leaveFinishTimerRef.current) clearTimeout(leaveFinishTimerRef.current);
      if (peekStepOutTimerRef.current) clearTimeout(peekStepOutTimerRef.current);
    };
  }, []);

  const showTempBubble = (text: string, minDurationMs?: number): number => {
    const cleanText = stripPetEmojisAndStickers(text) || '我在看你呢。';
    const speakDurationMs = Math.min(4400, Math.max(1900, cleanText.length * 145));
    const bubbleDurationMs = Math.max(speakDurationMs + 1400, minDurationMs ?? 5600);

    setBubbleState({ key: Date.now(), text: cleanText });
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubbleState(null);
    }, bubbleDurationMs);

    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    setIsSpeaking(true);
    speakTimerRef.current = window.setTimeout(() => {
      setIsSpeaking(false);
    }, speakDurationMs);

    return speakDurationMs;
  };

  const spawnChibiOntoScreen = (opts?: {
    crying?: boolean;
    emotion?: LoadEmotion;
    bubbleText?: string;
    heartGlow?: boolean;
  }) => {
    pendingLeaveRef.current = false;
    hasDoneInitialPeekRef.current = true;
    hasGreetedOnceRef.current = true;
    if (peekStepOutTimerRef.current) {
      clearTimeout(peekStepOutTimerRef.current);
      peekStepOutTimerRef.current = null;
    }
    onChangeHidden(false);
    motionRef.current.visualX = -125;
    motionRef.current.visualY = defaultTargetPos.y;
    motionRef.current.targetX = defaultTargetPos.x;
    motionRef.current.targetY = defaultTargetPos.y;
    setPos(defaultTargetPos);
    setFacing(1);
    setPoseMode('stand');
    setIsCrying(Boolean(opts?.crying));
    setEmotion(opts?.emotion || (opts?.crying ? 'sad' : 'gentle_peek'));
    if (opts?.heartGlow) {
      setShowPatGlow(true);
      window.setTimeout(() => setShowPatGlow(false), 3200);
    }
    setPresence('entering');
    if (opts?.bubbleText) {
      window.setTimeout(() => {
        showTempBubble(opts.bubbleText!, opts?.crying ? 6200 : 5200);
      }, 720);
    }
  };

  // Handle Double-Click Screen Summon & Story Responses
  useEffect(() => {
    if (!summonSignal || summonSignal.seq <= handledSummonSeqRef.current) return;
    handledSummonSeqRef.current = summonSignal.seq;

    if (summonSignal.forcedMood === 'coaxed') {
      wasDismissedByShooRef.current = false;
      spawnChibiOntoScreen({
        emotion: 'blush',
        heartGlow: true,
        bubbleText: '……真拿你没办法，只原谅这一次，以后不许再赶我走了。',
      });
      return;
    }

    if (summonSignal.forcedMood === 'cry') {
      wasDismissedByShooRef.current = false;
      const clingText = CLINGY_CRY_LINES[Math.floor(Math.random() * CLINGY_CRY_LINES.length)];
      spawnChibiOntoScreen({
        crying: true,
        emotion: 'sad',
        bubbleText: clingText,
      });
      return;
    }

    if (summonSignal.forcedMood === 'gift_happy') {
      wasDismissedByShooRef.current = false;
      spawnChibiOntoScreen({
        emotion: 'blush',
        heartGlow: true,
        bubbleText: summonSignal.giftName
          ? `哼……看在你送「${summonSignal.giftName}」的份上，我就出来陪你吧。`
          : '哼，算你有心。礼物我收下了，过来贴贴。',
      });
      return;
    }

    // Normal double-click on screen:
    if (presence === 'present' && !isHidden) {
      // Already present -> hop & greet cutely
      setEmotion('peek');
      showTempBubble('干嘛一直点屏幕呀，我不是正好好待在这儿看着你嘛。', 4200);
      return;
    }

    // Never angry upfront! ONLY after user explicitly shooed/dismissed him away can angry summon trigger
    if (!wasDismissedByShooRef.current) {
      spawnChibiOntoScreen({
        emotion: 'peek',
        bubbleText: '……听到你叫我了，才不是特地跑出来的。',
      });
      return;
    }

    const roll = Math.random();
    if (roll < 0.4) {
      // Angry after being shooed & refuses to come out -> trigger top banner with 3 options
      onAngrySummonBlocked?.();
    } else if (roll < 0.72) {
      // Cries and refuses to leave once summoned
      wasDismissedByShooRef.current = false;
      const clingText = CLINGY_CRY_LINES[Math.floor(Math.random() * CLINGY_CRY_LINES.length)];
      spawnChibiOntoScreen({
        crying: true,
        emotion: 'sad',
        bubbleText: clingText,
      });
    } else {
      wasDismissedByShooRef.current = false;
      spawnChibiOntoScreen({
        emotion: 'peek',
        bubbleText: '刚才还赶我走，现在又双击叫我出来……算了，这次先理你一下。',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summonSignal]);

  // 3-minute initial peek timer (runs continuously regardless of app view, NEVER resets on app switches!)
  useEffect(() => {
    if (isHidden) {
      pendingLeaveRef.current = false;
      setIsWalking(false);
      motionRef.current.isWalking = false;
      setPresence('offscreen');
      motionRef.current.visualX = -155;
      return;
    }

    if (presence === 'offscreen' && !hasDoneInitialPeekRef.current) {
      const tid = window.setTimeout(() => {
        if (isHiddenRef.current || hasDoneInitialPeekRef.current) return;
        hasDoneInitialPeekRef.current = true;

        // First peek subtly from left edge ("微微探头")
        const entryTarget = { x: defaultTargetPos.x, y: defaultTargetPos.y };
        setPos(entryTarget);
        motionRef.current.targetX = -50;
        motionRef.current.targetY = entryTarget.y;
        motionRef.current.visualY = entryTarget.y;
        motionRef.current.visualX = -125;
        setFacing(1);
        setEmotion('gentle_peek');
        setAction('none');
        setPresence('peeking');

        peekStepOutTimerRef.current = window.setTimeout(() => {
          if (isHiddenRef.current || pendingLeaveRef.current) return;
          motionRef.current.targetX = entryTarget.x;
          setPresence('entering');
        }, 5600);
      }, INITIAL_PEEK_DELAY_MS);
      return () => clearTimeout(tid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHidden]);

  // Occasional Play-Out Invitation Popup (~4.5–6.5 min when offscreen/hidden or peeking quietly)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (hiddenOnScreenRef.current || playInviteOpen || playInviteReaction) return;
      if (presence === 'present' || pendingLeaveRef.current) return;
      if (Math.random() < 0.28) {
        setPlayInviteReply('');
        setPlayInviteOpen(true);
      }
    }, 190_000);
    return () => window.clearInterval(id);
  }, [presence, playInviteOpen, playInviteReaction]);

  // Autonomous roaming walk + prone / box resting poses
  useEffect(() => {
    if (presence !== 'present') {
      setPoseMode('stand');
      setIsWalking(false);
      motionRef.current.isWalking = false;
      return;
    }

    let timeoutId = 0;
    const scheduleNextPatrol = () => {
      const delay = 4400 + Math.random() * 4400;
      timeoutId = window.setTimeout(() => {
        if (
          motionRef.current.isDragging ||
          pendingLeaveRef.current ||
          chatOpen ||
          isReplying
        ) {
          scheduleNextPatrol();
          return;
        }

        if (Math.random() < 0.62) {
          const parentEl = containerRef.current?.parentElement;
          const maxW = (parentEl ? parentEl.clientWidth : parentBounds.w) - SPRITE_W - 8;
          const maxH = (parentEl ? parentEl.clientHeight : parentBounds.h) - SPRITE_H - 12;

          const curX = motionRef.current.visualX;
          const curY = motionRef.current.visualY;

          let nx = 10 + Math.random() * Math.max(40, maxW - 10);
          if (currentViewRef.current === 'home' && onChangeDesktopPageRef.current) {
            if (desktopPageRef.current === 0 && Math.random() < 0.34) {
              nx = maxW + 22;
            } else if (desktopPageRef.current === 1 && Math.random() < 0.38) {
              nx = -18;
            } else if (Math.abs(nx - curX) < 55) {
              nx = curX < maxW * 0.5 ? Math.min(maxW, curX + 95) : Math.max(10, curX - 95);
            }
          } else if (Math.abs(nx - curX) < 55) {
            nx = curX < maxW * 0.5 ? Math.min(maxW, curX + 95) : Math.max(10, curX - 95);
          }
          const ny = Math.max(92, Math.min(maxH, curY + (Math.random() - 0.5) * 180));

          setPoseMode('stand');
          setFacing(nx < curX ? -1 : 1);
          motionRef.current.targetX = nx;
          motionRef.current.targetY = ny;
          motionRef.current.isWalking = true;
          setIsWalking(true);
        } else {
          motionRef.current.isWalking = false;
          setIsWalking(false);
          const restPool: ChibiPoseMode[] = ['lie_paws', 'in_box', 'in_box', 'stand'];
          setPoseMode(restPool[Math.floor(Math.random() * restPool.length)]);
        }

        scheduleNextPatrol();
      }, delay);
    };

    scheduleNextPatrol();
    return () => window.clearTimeout(timeoutId);
  }, [presence, chatOpen, isReplying, parentBounds]);

  const askMiniLoad = async (
    cueText: string,
    opts?: {
      forcedEmotion?: LoadEmotion;
      userSpoken?: string;
      allowInterrupt?: boolean;
      keepCrying?: boolean;
    }
  ): Promise<{ reply: string; speakDurationMs: number } | null> => {
    if (isReplying && !opts?.allowInterrupt) return null;
    if (pendingLeaveRef.current && !opts?.allowInterrupt) return null;

    setIsReplying(true);

    let snapshot = latestRoamMsgsRef.current;
    if (opts?.userSpoken) {
      const userMsg: ChatMessage = {
        id: `roam_u_${Date.now()}`,
        characterId: activeCharacter.id,
        sender: 'user',
        text: opts.userSpoken,
        timestamp: Date.now(),
      };
      snapshot = [...snapshot, userMsg].slice(-20);
      setRoamMessages(snapshot);
    }

    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), 16000);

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
          companionOutfit: outfit,
          strictDialogueOnly: true,
          isChibiPet: true,
          weatherSnapshot,
        }
      );

      const historyPayload = [
        ...assembled.historyPayload.slice(-8),
        { role: 'user' as const, text: cueText },
      ];

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: assembled.systemInstruction,
          history: historyPayload,
          thinkingLevel: 'LOW',
          structuredEmotion: true,
          customConfig: toCustomApiPayload(engine),
        }),
      });

      const data = await res.json();
      if (!res.ok) return null;

      const reply = stripPetEmojisAndStickers(
        cleanDialogueReply(String(data.reply || '').replace(/\|\|\|/g, ' ').trim())
      );
      if (!reply) return null;

      const emo = opts?.forcedEmotion || (data.emotion as LoadEmotion) || 'gentle_peek';
      const act = (data.action as LoadAction) || 'none';
      if (!opts?.keepCrying) setIsCrying(false);
      setEmotion(emo);
      setAction(act);
      window.setTimeout(() => setAction('none'), 2600);

      if (act === 'pat_head') {
        setShowPatGlow(true);
        window.setTimeout(() => setShowPatGlow(false), 2600);
      }

      const speakDurationMs = showTempBubble(reply);

      const charMsg: ChatMessage = {
        id: `roam_c_${Date.now()}`,
        characterId: activeCharacter.id,
        sender: 'character',
        text: reply,
        emotion: emo,
        timestamp: Date.now(),
      };
      setRoamMessages([...snapshot, charMsg].slice(-20));

      return { reply, speakDurationMs };
    } catch {
      return null;
    } finally {
      clearTimeout(timerId);
      setIsReplying(false);
    }
  };

  // Unified 60fps 2D strolling & container sway
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    motionRef.current.prevTimeMs = t0;

    const tick = (now: number) => {
      const m = motionRef.current;
      const frameDt = Math.max(0.004, Math.min(0.045, (now - m.prevTimeMs) / 1000));
      m.prevTimeMs = now;
      const dt = (now - t0) / 1000;

      if (m.presence === 'peeking') {
        m.visualX += (m.targetX - m.visualX) * (1 - Math.exp(-3.5 * frameDt));
      } else if (m.presence === 'entering') {
        const diffX = m.targetX - m.visualX;
        if (Math.abs(diffX) < 0.8) {
          m.visualX = m.targetX;
          m.visualY = m.targetY;
          m.presence = 'present';
          setPresence('present');
          if (!hasGreetedOnceRef.current && !arriveTimerRef.current) {
            hasGreetedOnceRef.current = true;
            arriveTimerRef.current = window.setTimeout(() => {
              arriveTimerRef.current = null;
              if (pendingLeaveRef.current || hiddenOnScreenRef.current) return;
              lastCuriosityAtRef.current = Date.now();
              const appDesc = VIEW_CONTEXT_LABELS[currentView] || '手机界面';
              void askMiniLoad(
                `[主动跑来陪伴提示：你刚才探头看了半天后悄悄溜到屏幕上，看到用户停在「${appDesc}」。只说1句极简短自然的话（10~20字），严禁使用任何表情包、emoji 或颜文字]`
              );
            }, 420);
          }
        } else {
          m.visualX += diffX * (1 - Math.exp(-5.4 * frameDt));
        }
      } else if (m.presence === 'leaving_angry') {
        m.visualX += (-165 - m.visualX) * (1 - Math.exp(-3.6 * frameDt));
      } else if (m.presence === 'present' && !m.isDragging) {
        const dx = m.targetX - m.visualX;
        const dy = m.targetY - m.visualY;
        const dist = Math.hypot(dx, dy);

        if (m.isWalking && dist > 1.8) {
          const walkSpeed = 52;
          const step = Math.min(dist, walkSpeed * frameDt);
          m.visualX += (dx / dist) * step;
          m.visualY += (dy / dist) * step;

          // Cross-page walk onto Desktop Page 2 or back to Page 1 ("Q版人物也可以直接走到第二页了")
          if (currentViewRef.current === 'home' && onChangeDesktopPageRef.current) {
            const pWidth = containerRef.current?.parentElement?.clientWidth || parentBounds.w;
            const maxRight = pWidth - SPRITE_W - 8;
            if (desktopPageRef.current === 0 && m.visualX > maxRight + 10) {
              desktopPageRef.current = 1;
              onChangeDesktopPageRef.current(1);
              m.visualX = 12;
              m.targetX = Math.min(maxRight - 24, 54);
              setFacing(1);
            } else if (desktopPageRef.current === 1 && m.visualX < -8) {
              desktopPageRef.current = 0;
              onChangeDesktopPageRef.current(0);
              m.visualX = maxRight - 10;
              m.targetX = Math.max(24, maxRight - 56);
              setFacing(-1);
            }
          }
        } else {
          m.visualX += dx * (1 - Math.exp(-10 * frameDt));
          m.visualY += dy * (1 - Math.exp(-10 * frameDt));
          if (m.isWalking && dist <= 1.8) {
            m.visualX = m.targetX;
            m.visualY = m.targetY;
            m.isWalking = false;
            setIsWalking(false);
            setPos({ x: m.visualX, y: m.visualY });
          }
        }
      }

      if (containerRef.current) {
        containerRef.current.style.transform = `translate3d(${m.visualX.toFixed(
          2
        )}px, ${m.visualY.toFixed(2)}px, 0)`;
      }

      let targetDy = Math.sin(dt * 1.65) * 1.4;
      let targetRot = Math.sin(dt * 0.95) * 1.1;
      if (m.presence === 'entering') {
        targetDy = -(0.5 - 0.5 * Math.cos(dt * 11)) * 4.2;
        targetRot = 1.6;
      } else if (m.presence === 'leaving_angry') {
        targetDy = -(0.5 - 0.5 * Math.cos(dt * 10)) * 3.5;
        targetRot = -2.2;
      } else if (m.isWalking) {
        targetDy = -(0.5 - 0.5 * Math.cos(dt * 7.8)) * 3.2;
        targetRot = Math.sin(dt * 7.8) * 1.5;
      }
      const ease = 1 - Math.exp(-9.5 * frameDt);
      m.curDy += (targetDy - m.curDy) * ease;
      m.curRot += (targetRot - m.curRot) * ease;

      if (figRef.current) {
        figRef.current.style.transform = `translate3d(0, ${m.curDy.toFixed(
          2
        )}px, 0) rotate(${m.curRot.toFixed(2)}deg)`;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Occasional curious remark on app switches
  useEffect(() => {
    if (prevViewRef.current === currentView) return;
    prevViewRef.current = currentView;

    if (
      isHidden ||
      hiddenOnScreen ||
      presence !== 'present' ||
      currentView === 'chat' ||
      pendingLeaveRef.current
    ) {
      return;
    }

    const now = Date.now();
    if (now - lastCuriosityAtRef.current < 160_000) return;
    if (Math.random() > 0.18) return;

    const delay = 2800 + Math.random() * 1800;
    const tid = window.setTimeout(() => {
      if (
        isHiddenRef.current ||
        hiddenOnScreenRef.current ||
        presence !== 'present' ||
        isReplying ||
        pendingLeaveRef.current
      ) {
        return;
      }
      lastCuriosityAtRef.current = Date.now();
      const appDesc = VIEW_CONTEXT_LABELS[currentView] || '手机界面';
      void askMiniLoad(
        `[暗中偷看提示：你悄悄扒着屏幕看到用户正停在「${appDesc}」，随口说1句极短的话（10~20字，禁止动作描写、严禁带表情包或emoji）]`
      );
    }, delay);

    return () => clearTimeout(tid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentView, isHidden, hiddenOnScreen, presence]);

  // Rare quiet check-in when idling on another app (>190s)
  useEffect(() => {
    if (isHidden || hiddenOnScreen || presence !== 'present') return;
    const id = window.setInterval(() => {
      if (isReplying || chatOpen || bubbleState || pendingLeaveRef.current || hiddenOnScreenRef.current) return;
      if (Date.now() - lastCuriosityAtRef.current < 190_000) return;
      lastCuriosityAtRef.current = Date.now();
      const appDesc = VIEW_CONTEXT_LABELS[currentView] || '当前页面';
      void askMiniLoad(
        `[偷窥陪伴提示：用户在「${appDesc}」待了挺久，你偶尔冒出1句简短黏人的话，不超过20字，禁止动作描写、严禁带表情包或emoji]`
      );
    }, 15000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHidden, hiddenOnScreen, presence, isReplying, chatOpen, bubbleState, currentView]);

  // Dismissal ONLY via shooing words in mini input!
  const handleShooAwayAngry = async () => {
    if (pendingLeaveRef.current) return;
    pendingLeaveRef.current = true;
    wasDismissedByShooRef.current = true;

    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    if (leaveFinishTimerRef.current) clearTimeout(leaveFinishTimerRef.current);

    motionRef.current.isWalking = false;
    setIsWalking(false);
    setFacing(-1);
    setEmotion('sad');
    setIsCrying(true);
    setPoseMode('stand');
    setChatOpen(false);

    const res = await askMiniLoad(
      '[被赶走提示：用户刚才明确说烦你、叫你走开了！你心里既委屈又舍不得地小声抱怨一句再缩回屏幕外（10~22字，纯口语，禁止动作描写、严禁带表情包或emoji）]',
      { forcedEmotion: 'sad', allowInterrupt: true, keepCrying: true }
    );

    let waitSpeechMs = res?.speakDurationMs ?? 0;
    if (!res) {
      const fallbackText = '……行吧，不烦你就是了，想我的时候再双击叫我。';
      waitSpeechMs = showTempBubble(fallbackText, 2400);
    }

    const holdUntilWalkMs = waitSpeechMs + 850;
    leaveTimerRef.current = window.setTimeout(() => {
      setBubbleState(null);
      setPresence('leaving_angry');
      leaveFinishTimerRef.current = window.setTimeout(() => {
        pendingLeaveRef.current = false;
        setIsCrying(false);
        setPresence('offscreen');
        onChangeHidden(true);
      }, 950);
    }, holdUntilWalkMs);
  };

  // Dragging Load by scruff of neck clothes
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pendingLeaveRef.current) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    motionRef.current.isDragging = true;
    motionRef.current.isWalking = false;
    setIsDraggingSprite(true);
    setIsWalking(false);
    setPoseMode('stand');
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: motionRef.current.visualX,
      origY: motionRef.current.visualY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > 5) {
      d.moved = true;
    }

    const parentEl = containerRef.current?.parentElement;
    const maxW = (parentEl ? parentEl.clientWidth : parentBounds.w) - SPRITE_W - 4;
    const maxH = (parentEl ? parentEl.clientHeight : parentBounds.h) - SPRITE_H - 8;

    let nx = d.origX + dx;
    const ny = Math.max(54, Math.min(maxH, d.origY + dy));
    if (currentViewRef.current === 'home' && onChangeDesktopPageRef.current) {
      if (desktopPageRef.current === 0 && nx > maxW + 18) {
        desktopPageRef.current = 1;
        onChangeDesktopPageRef.current(1);
        d.startX = e.clientX;
        d.origX = 16;
        nx = 16;
      } else if (desktopPageRef.current === 1 && nx < -14) {
        desktopPageRef.current = 0;
        onChangeDesktopPageRef.current(0);
        d.startX = e.clientX;
        d.origX = maxW - 16;
        nx = maxW - 16;
      }
    }
    nx = Math.max(4, Math.min(maxW, nx));

    motionRef.current.visualX = nx;
    motionRef.current.targetX = nx;
    motionRef.current.visualY = ny;
    motionRef.current.targetY = ny;
    setPos({ x: nx, y: ny });
  };

  const handlePointerUp = () => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    motionRef.current.isDragging = false;
    setIsDraggingSprite(false);

    if (!d.moved) {
      setEmotion('blush');
      setChatOpen((v) => !v);
      window.setTimeout(() => {
        if (!pendingLeaveRef.current) setEmotion('gentle_peek');
      }, 2200);
      return;
    }

    const parentEl = containerRef.current?.parentElement;
    const maxW = (parentEl ? parentEl.clientWidth : parentBounds.w) - SPRITE_W - 4;
    const maxH = (parentEl ? parentEl.clientHeight : parentBounds.h) - SPRITE_H - 8;
    const clampedX = Math.max(4, Math.min(maxW, motionRef.current.visualX));
    const clampedY = Math.max(54, Math.min(maxH, motionRef.current.visualY));
    const nextPos = { x: clampedX, y: clampedY };
    motionRef.current.visualX = clampedX;
    motionRef.current.targetX = clampedX;
    motionRef.current.visualY = clampedY;
    motionRef.current.targetY = clampedY;
    setPos(nextPos);
    onSavePos(nextPos);
  };

  // Movable Minimal Composer Drag Handlers
  const handleComposerDragDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    composerDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: composerPos.x,
      origY: composerPos.y,
    };
  };

  const handleComposerDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const cd = composerDragRef.current;
    if (!cd.active) return;
    const maxX = Math.max(8, parentBounds.w - 224);
    const maxY = Math.max(58, parentBounds.h - 70);
    setComposerPos({
      x: Math.max(8, Math.min(maxX, cd.origX + (e.clientX - cd.startX))),
      y: Math.max(58, Math.min(maxY, cd.origY + (e.clientY - cd.startY))),
    });
  };

  const handleComposerDragUp = () => {
    composerDragRef.current.active = false;
  };

  const handleSendMiniReply = () => {
    const text = miniInput.trim();
    if (!text || isReplying || pendingLeaveRef.current) return;
    setMiniInput('');
    setChatOpen(false);
    playWechatSendChime();
    lastCuriosityAtRef.current = Date.now();

    if (SHOO_REGEX.test(text)) {
      void handleShooAwayAngry();
      return;
    }

    const appDesc = VIEW_CONTEXT_LABELS[currentView] || '当前页面';
    void askMiniLoad(
      `[用户此时正在「${appDesc}」里停下对你说这句，请用 1~2 句简短自然的口语回复（总共不超过 36 字），禁止动作描写、严禁带表情包或emoji]`,
      { userSpoken: text }
    );
  };

  const handleSubmitPlayInvite = () => {
    const ans = playInviteReply.trim();
    if (!ans) return;

    if (INVITE_REFUSE_REGEX.test(ans) && !INVITE_ACCEPT_REGEX.test(ans.replace(INVITE_REFUSE_REGEX, ''))) {
      wasDismissedByShooRef.current = true;
      setPlayInviteOpen(false);
      setPlayInviteReaction({
        mode: 'cry',
        text: '呜……被拒绝了。那好吧，我乖乖躲起来不吵你，想我的时候双击屏幕叫我出来哦……',
      });
      onChangeHidden(true);
      setPresence('offscreen');
      window.setTimeout(() => setPlayInviteReaction(null), 3800);
    } else {
      wasDismissedByShooRef.current = false;
      setPlayInviteOpen(false);
      spawnChibiOntoScreen({
        emotion: 'blush',
        heartGlow: true,
        bubbleText: '好耶！就知道你最宠我了，贴贴——',
      });
    }
  };

  const showFloatingShell = !hiddenOnScreen;

  // Strictly viewport-clamped speech bubble coordinates
  const parentWidth = containerRef.current?.parentElement?.clientWidth || parentBounds.w;
  const parentHeight = containerRef.current?.parentElement?.clientHeight || parentBounds.h;
  const curSpriteX = Math.max(0, motionRef.current.visualX);
  const curSpriteY = motionRef.current.visualY;
  const placeBubbleLeft = curSpriteX > parentWidth * 0.45;
  const bubbleWidth = 178;
  const desiredBubbleLeft = placeBubbleLeft ? -bubbleWidth + 6 : SPRITE_W - 2;
  const absoluteBubbleLeft = curSpriteX + desiredBubbleLeft;
  const clampedAbsLeft = Math.max(8, Math.min(parentWidth - bubbleWidth - 8, absoluteBubbleLeft));
  const finalRelLeft = clampedAbsLeft - curSpriteX;

  const desiredBubbleTop = 4;
  const absTop = curSpriteY + desiredBubbleTop;
  const clampedAbsTop = Math.max(54, Math.min(parentHeight - 130, absTop));
  const finalRelTop = clampedAbsTop - curSpriteY;

  const strideMode: ChibiStrideMode =
    presence === 'peeking'
      ? 'peeking'
      : presence === 'entering'
      ? 'run_in'
      : presence === 'leaving_angry'
      ? 'run_out'
      : isWalking
      ? 'walk'
      : 'idle';

  return (
    <div
      className={showFloatingShell ? 'pointer-events-none absolute inset-0 z-40' : 'hidden'}
      aria-hidden={!showFloatingShell}
    >
      {/* Draggable & Autonomously Strolling Chibi Body */}
      {presence !== 'offscreen' && (
        <div
          ref={containerRef}
          className="pointer-events-none absolute top-0 left-0 z-40 will-change-transform"
        >
          {showPatGlow && (
            <div
              aria-hidden="true"
              className="absolute -top-4 left-1/2 -translate-x-1/2 w-24 h-8 rounded-full blur-md bg-amber-200/75 animate-pulse"
            />
          )}

          {/* Strictly Viewport-Clamped Speech Bubble */}
          {bubbleState && (
            <div
              key={bubbleState.key}
              style={{
                left: `${finalRelLeft}px`,
                top: `${finalRelTop}px`,
                width: `${bubbleWidth}px`,
              }}
              className={`animate-bubble-pop pointer-events-auto absolute z-50 rounded-2xl bg-white/96 border border-stone-200/90 text-[#727680] px-3 py-2 text-[12px] leading-[1.45] shadow-[0_8px_22px_rgba(0,0,0,0.09)] ${
                placeBubbleLeft ? 'rounded-br-sm' : 'rounded-bl-sm'
              }`}
            >
              <p className="relative z-10 whitespace-pre-wrap break-words">{bubbleState.text}</p>
            </div>
          )}

          <div
            ref={figRef}
            data-no-dblclick="true"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={(e) => e.stopPropagation()}
            style={{ width: `${SPRITE_W}px`, height: `${SPRITE_H}px` }}
            className="pointer-events-auto relative touch-none cursor-grab active:cursor-grabbing select-none"
          >
            <ChibiLoadSprite
              outfit={outfit}
              emotion={emotion}
              action={action}
              poseMode={strideMode === 'idle' ? poseMode : 'stand'}
              strideMode={strideMode}
              facing={facing}
              isDragging={isDraggingSprite}
              isCrying={isCrying}
              isSpeaking={isSpeaking}
              isTypingByUser={chatOpen && miniInput.trim().length > 0}
              className="w-full h-full bg-transparent"
            />
          </div>
        </div>
      )}

      {/* Movable Ultra-Clean Floating Input Box (ONLY text input inside) */}
      {chatOpen && !pendingLeaveRef.current && presence !== 'offscreen' && (
        <div
          data-no-dblclick="true"
          style={{ left: `${composerPos.x}px`, top: `${composerPos.y}px` }}
          onPointerDown={handleComposerDragDown}
          onPointerMove={handleComposerDragMove}
          onPointerUp={handleComposerDragUp}
          onPointerCancel={handleComposerDragUp}
          onDoubleClick={(e) => e.stopPropagation()}
          className="animate-bubble-pop pointer-events-auto absolute z-50 w-[212px] rounded-2xl bg-white/96 backdrop-blur-md border border-stone-200/90 p-1.5 shadow-xl cursor-move touch-none"
        >
          <input
            type="text"
            autoFocus
            value={miniInput}
            onChange={(e) => setMiniInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSendMiniReply();
              } else if (e.key === 'Escape') {
                setChatOpen(false);
              }
            }}
            placeholder="输入文本…"
            className="w-full h-9 px-3 rounded-xl bg-[#F7F8FA] border border-stone-200/80 text-[12.5px] text-[#5E636D] placeholder:text-[#B5B9C2] focus:outline-none cursor-text"
          />
        </div>
      )}

      {/* Play-Out Invite Modal */}
      {playInviteOpen && (
        <div
          data-no-dblclick="true"
          className="pointer-events-auto absolute inset-0 z-50 bg-black/28 backdrop-blur-[2px] flex items-center justify-center p-5"
        >
          <div className="animate-bubble-pop w-full max-w-[292px] rounded-3xl bg-white border border-stone-200 p-4 shadow-2xl space-y-3 text-center">
            <div className="w-20 h-24 mx-auto">
              <ChibiLoadSprite outfit={outfit} emotion="gentle_peek" className="w-full h-full" />
            </div>
            <div className="space-y-1">
              <div className="text-[14px] font-semibold text-[#464952]">
                {activeCharacter.name} 悄悄探出了小脑袋
              </div>
              <p className="text-[12.5px] text-[#7A7F89] leading-relaxed">
                “在手机外面待着有点闷……现在可以出来陪你玩一会儿吗？”
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={playInviteReply}
                onChange={(e) => setPlayInviteReply(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmitPlayInvite();
                  }
                }}
                placeholder="输入 可以 / 不可以…"
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F4F5F7] border border-stone-200 text-[12.5px] text-[#464952] placeholder:text-[#A4A8B0] focus:outline-none"
              />
              <button
                type="button"
                disabled={!playInviteReply.trim()}
                onClick={handleSubmitPlayInvite}
                className="h-10 px-3.5 rounded-xl bg-[#464952] text-white text-xs font-medium disabled:opacity-40 shrink-0"
              >
                回答
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refusal Crying Toast */}
      {playInviteReaction && (
        <div className="pointer-events-auto absolute bottom-20 inset-x-4 z-50 flex justify-center">
          <div className="animate-bubble-pop flex items-center gap-2.5 rounded-2xl bg-white/98 border border-stone-200 px-3.5 py-2.5 shadow-lg max-w-[310px]">
            <div className="w-12 h-14 shrink-0">
              <ChibiLoadSprite
                outfit={outfit}
                emotion="sad"
                isCrying={playInviteReaction.mode === 'cry'}
                className="w-full h-full"
              />
            </div>
            <p className="text-[12px] leading-relaxed text-[#6E737D]">{playInviteReaction.text}</p>
          </div>
        </div>
      )}
    </div>
  );
};
