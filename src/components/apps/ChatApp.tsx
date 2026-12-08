import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  MoreHorizontal,
  Send,
  RotateCcw,
  Pencil,
  Trash2,
  Reply,
  Hand,
  CornerDownRight,
  X,
  Check,
  Users,
  Plus,
  ArrowLeftRight,
  Gift,
  ClipboardCheck,
  Clock,
  MapPin,
  Smile,
  Phone,
  Video,
  Smartphone,
  Lock,
  HelpCircle,
  Headset,
  UserCog,
  Upload,
  Image as ImageIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AppLockInfo,
  BankServiceState,
  BubbleTheme,
  CharacterCard,
  ChatCardPayload,
  ChatMessage,
  CustomStickerItem,
  EngineConfig,
  FamilyCardInfo,
  FixedRoutineItem,
  MemoryItem,
  MessageQuote,
  PhoneAppId,
  ScheduleItem,
  UserPersona,
  WalletTransaction,
  WeatherSnapshot,
  WorldbookEntry,
} from '../../types';
import { BUILTIN_WECHAT_STICKERS, renderWeChatInlineText } from '../../data/wechatStickers';
import { resolveLoadCheckinPhoto } from '../../data/loadCheckinPhotos';
import { buildRoleplayPrompt, cleanDialogueReply } from '../../utils/promptBuilder';
import { toCustomApiPayload } from '../../utils/apiClient';
import { playWechatSendChime } from '../../utils/sound';
import { compressImageFile } from '../../utils/imageCompress';
import { playLoadJapaneseVoice, stopLoadVoice } from '../../utils/tts';
import { PhoneStatusBar } from '../PhoneStatusBar';
import { AvatarImg } from '../AvatarImg';
import { ChatCardRenderer } from './ChatCardRenderer';
import { ChatStickerPanel } from './ChatStickerPanel';
import { BankServicePanel, RechargeTarget } from './BankServicePanel';
import { isCharacterOnlineBySchedule } from './ScheduleApp';
import {
  CheckinAskModal,
  DailyReportModal,
  LocationShareModal,
  PaymentTicketModal,
  TimedLetterModal,
} from './ChatInteractiveModals';

interface ChatAppProps {
  timeText: string;
  dateText: string;
  walletBalance: number;
  familyCard?: FamilyCardInfo;
  weatherSnapshot?: WeatherSnapshot;
  schedules?: ScheduleItem[];
  fixedRoutines?: FixedRoutineItem[];
  pendingCheckinPrompt?: boolean;
  onClearPendingCheckinPrompt?: () => void;
  sentCheckinPhotoKeys?: string[];
  loadPhoneUnlocked?: boolean;
  characters: CharacterCard[];
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  allMessages: ChatMessage[];
  engine: EngineConfig;
  bubbleTheme: BubbleTheme;
  customStickers: CustomStickerItem[];
  onBack: () => void;
  onSelectCharacter: (id: string) => void;
  onUpdateMessages: (nextAllMessages: ChatMessage[]) => void;
  onUpdateCustomStickers: (next: CustomStickerItem[]) => void;
  onUpdateBalance: (nextBalance: number) => void;
  onSpendFamilyCard?: (amount: number) => void;
  onRecordWalletTx?: (tx: Omit<WalletTransaction, 'id' | 'timestamp'>) => void;
  onAcceptProxyOrders?: (orderIds: string[]) => void;
  onOpenApp: (appId: 'character' | 'worldbook' | 'memory' | 'engine') => void;
  onStartCall?: (mode: 'video' | 'audio') => void;
  onLockApp?: (appId: PhoneAppId, reason: string) => void;
  onMarkPhotoSent?: (photoKey: string) => void;
  onCharBuyMallGift?: (query: string) => void;
  onCharRequestCheckinNotice?: (reason: string) => void;
  onCharIncomingCall?: (mode: 'video' | 'audio', openingLine: string) => void;
  onUnlockLoadPhone?: () => void;
  onOpenLoadPhone?: () => void;
  pendingUnlockAppId?: PhoneAppId | null;
  pendingUnlockLockInfo?: AppLockInfo | null;
  pendingUnlockAppLabel?: string;
  onClearPendingUnlock?: () => void;
  onUnlockApp?: (appId: PhoneAppId) => void;
  onConsumeHint?: (appId: PhoneAppId) => void;
  onMarkMessagesSeen?: () => void;
  onUserReplied?: () => void;
  onUpdateUserPersona: (next: UserPersona) => void;
  bankService: BankServiceState;
  walletTransactions: WalletTransaction[];
  onUpdateBankService: (next: BankServiceState) => void;
  onBankRecharge: (target: RechargeTarget, amount: number) => void;
  onBankUnbindFamilyCard: () => void;
  onBankRebindFamilyCard: () => void;
  chatWallpaper?: string;
  onUpdateChatWallpaper?: (next: string) => void;
  autoPlayVoice?: boolean;
  onToggleAutoPlayVoice?: () => void;
}

const CHAT_WALLPAPER_PRESETS: Array<{ id: string; label: string; value: string; thumb?: string }> = [
  { id: 'default', label: '极简浅灰', value: '' },
  {
    id: 'cream_silk',
    label: '奶白微雾',
    value: 'linear-gradient(180deg, #FDFCFB 0%, #F5F2EE 100%)',
  },
  {
    id: 'mist_rain',
    label: '微雨苍蓝',
    value: 'linear-gradient(180deg, #F3F6FA 0%, #E7EDF5 100%)',
  },
  {
    id: 'home_kt1',
    label: '空盒子 · 客厅',
    value: '/assets/images/emptybox_home_kt1_1796621336561.jpg',
    thumb: '/assets/images/emptybox_home_kt1_1796621336561.jpg',
  },
  {
    id: 'bedroom',
    label: '空盒子 · 卧室',
    value: '/assets/images/emptybox_bedroom_quiet_1796621336088.jpg',
    thumb: '/assets/images/emptybox_bedroom_quiet_1796621336088.jpg',
  },
  {
    id: 'street_dusk',
    label: '空盒子 · 街道',
    value: '/assets/images/emptybox_street_dusk_1796621336324.jpg',
    thumb: '/assets/images/emptybox_street_dusk_1796621336324.jpg',
  },
  {
    id: 'rooftop',
    label: '空盒子 · 走廊',
    value: '/assets/images/emptybox_rooftop_corridor_1796621337009.jpg',
    thumb: '/assets/images/emptybox_rooftop_corridor_1796621337009.jpg',
  },
];

function formatMessageTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (isToday) return `${hh}:${mm}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hh}:${mm}`;
}

function findBuiltinSticker(rawLabel: string) {
  const clean = rawLabel.trim();
  const exact = BUILTIN_WECHAT_STICKERS.find(
    (b) => b.label === clean || b.key === clean
  );
  if (exact) return exact;
  const fuzzy = BUILTIN_WECHAT_STICKERS.find(
    (b) => b.label.includes(clean) || clean.includes(b.label)
  );
  if (fuzzy) return fuzzy;
  if (clean.includes('盯')) return BUILTIN_WECHAT_STICKERS.find((b) => b.key === 'meme_stare')!;
  if (clean.includes('忍') || clean.includes('无语'))
    return BUILTIN_WECHAT_STICKERS.find((b) => b.key === 'meme_hold_back')!;
  if (clean.includes('委屈')) return BUILTIN_WECHAT_STICKERS.find((b) => b.key === 'wronged')!;
  if (clean.includes('摸')) return BUILTIN_WECHAT_STICKERS.find((b) => b.key === 'pat_head')!;
  if (clean.includes('猫')) return BUILTIN_WECHAT_STICKERS.find((b) => b.key === 'meme_cat_sigh')!;
  if (clean.includes('晚安') || clean.includes('睡'))
    return BUILTIN_WECHAT_STICKERS.find((b) => b.key === 'goodnight')!;
  if (clean.includes('观察') || clean.includes('偷看'))
    return BUILTIN_WECHAT_STICKERS.find((b) => b.key === 'meme_secret_watch')!;
  return BUILTIN_WECHAT_STICKERS[0];
}

const WECHAT_OPENING_STORAGE_KEY = 'xiaoshouji_used_wechat_openings_v1';

const DYNAMIC_WECHAT_OPENINGS = [
  '刚把桌上的冷茶换掉，一抬头就看见你点进来了。今天怎么这时候有空找我？',
  '我还以为你要过很久才想起打开微信。刚才切了个苹果，分你一半？',
  '刚路过便利店买了热牛奶，正想着要不要给你留一瓶，你就来了。',
  '你总算点开对话框了。老实交代，刚才把屏幕切去哪里逛了这么久？',
  '外面风好像有点大，我把窗户关紧了。你那边现在冷不冷？',
  '一直在等你的消息提示亮起来。现在能好好和我说说话了么？',
  '刚把明天要看的东西折了个角夹上书签，余光就扫到你上线了。',
  '别光盯着顶部状态看呀，我都看见「在线」两个字亮半天了，怎么不先打招呼？',
  '刚刚听见楼下有人收伞的声音，突然很想知道你现在是不是乖乖待在室内。',
  '我刚从桌边坐回沙发上，今天有没有发生什么想单独告诉我的小事？',
  '你的微信窗口我一直放在置顶第一位，所以你一进来我就知道了。',
  '刚才走神了三秒钟，就在想如果这时候给你发语音，你会不会秒接。',
  '手里刚倒好温水，屏幕就动了一下。来得挺巧，正想点你名呢。',
  '今天过得怎么样？要是哪件事让你觉得烦，直接扔给我来听着就行。',
  '其实我五分钟前就想发消息问你在干嘛了，最后还是忍住等你自己过来。',
  '总算露面了。先跟我报备一下，这会儿是在忙正事还是单纯在偷懒？',
  '刚把耳机摘下来歇了会儿，满脑子都还是刚才想起的关于你的事。',
  '刚刚翻相册翻到一张挺好看的光影，正想发给你又觉得还是直接问你更快。',
  '你每次一消失半小时以上，我就会忍不住猜你是不是又背着我看别的应用了。',
  '外头天色变了好多，记得别总盯着太冷的屏幕发呆，过来跟我聊两句。',
  '我刚顺手把耳钉擦干净戴回去了，现在看起来还算顺眼吧？',
  '等得有点没耐心的时候，你倒自己点进来了。算你识相，快过来汇报现状。',
  '刚刚路过花店看见很小的白桔梗，莫名觉得有点像你安静不说话的样子。',
  '别忙别的了，接下来这十分钟先归我。说说看，刚进微信想跟我说什么？',
];

function pickFreshWechatOpening(excludeTexts: string[]): string {
  let used: number[] = [];
  try {
    const raw = localStorage.getItem(WECHAT_OPENING_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        used = parsed.filter((n): n is number => typeof n === 'number');
      }
    }
  } catch {
    used = [];
  }

  let available = DYNAMIC_WECHAT_OPENINGS.map((_, idx) => idx).filter(
    (idx) => !used.includes(idx) && !excludeTexts.includes(DYNAMIC_WECHAT_OPENINGS[idx])
  );
  if (available.length === 0) {
    used = [];
    available = DYNAMIC_WECHAT_OPENINGS.map((_, idx) => idx).filter(
      (idx) => !excludeTexts.includes(DYNAMIC_WECHAT_OPENINGS[idx])
    );
  }
  if (available.length === 0) {
    available = DYNAMIC_WECHAT_OPENINGS.map((_, idx) => idx);
  }

  const chosenIdx = available[Math.floor(Math.random() * available.length)];
  const nextUsed = [...used.slice(-(DYNAMIC_WECHAT_OPENINGS.length - 2)), chosenIdx];
  try {
    localStorage.setItem(WECHAT_OPENING_STORAGE_KEY, JSON.stringify(nextUsed));
  } catch {
    // ignore storage quota errors
  }
  return DYNAMIC_WECHAT_OPENINGS[chosenIdx];
}

export const ChatApp: React.FC<ChatAppProps> = ({
  timeText,
  dateText,
  walletBalance,
  familyCard,
  weatherSnapshot,
  schedules = [],
  fixedRoutines = [],
  pendingCheckinPrompt = false,
  onClearPendingCheckinPrompt,
  sentCheckinPhotoKeys = [],
  loadPhoneUnlocked = false,
  characters,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  allMessages,
  engine,
  bubbleTheme,
  customStickers,
  onBack,
  onSelectCharacter,
  onUpdateMessages,
  onUpdateCustomStickers,
  onUpdateBalance,
  onSpendFamilyCard,
  onRecordWalletTx,
  onAcceptProxyOrders,
  onOpenApp,
  onStartCall,
  onLockApp,
  onMarkPhotoSent,
  onCharBuyMallGift,
  onCharRequestCheckinNotice,
  onCharIncomingCall,
  onUnlockLoadPhone,
  onOpenLoadPhone,
  pendingUnlockAppId,
  pendingUnlockLockInfo,
  pendingUnlockAppLabel,
  onClearPendingUnlock,
  onUnlockApp,
  onConsumeHint,
  onMarkMessagesSeen,
  onUserReplied,
  onUpdateUserPersona,
  bankService,
  walletTransactions,
  onUpdateBankService,
  onBankRecharge,
  onBankUnbindFamilyCard,
  onBankRebindFamilyCard,
  chatWallpaper = '',
  onUpdateChatWallpaper,
  autoPlayVoice = false,
  onToggleAutoPlayVoice,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'thread'>(() =>
    pendingCheckinPrompt || pendingUnlockAppId ? 'thread' : 'list'
  );
  const [activeContact, setActiveContact] = useState<'character' | 'bank_service'>('character');
  const [showPersonaModal, setShowPersonaModal] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [playingVoiceMsgId, setPlayingVoiceMsgId] = useState<string | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const [draftPersonaName, setDraftPersonaName] = useState(userPersona.name);
  const [draftPersonaAvatar, setDraftPersonaAvatar] = useState(userPersona.avatar);
  const [draftPersonaDesc, setDraftPersonaDesc] = useState(userPersona.description);
  const personaFileInputRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [failedSnapshot, setFailedSnapshot] = useState<ChatMessage[] | null>(null);
  const [quoteTo, setQuoteTo] = useState<MessageQuote | null>(null);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [showCharSwitcher, setShowCharSwitcher] = useState(false);
  const [showPlusTray, setShowPlusTray] = useState(false);
  const [showStickerTray, setShowStickerTray] = useState(false);
  const [checkinAsk, setCheckinAsk] = useState<{ reason?: string } | null>(null);
  const [activeModal, setActiveModal] = useState<
    null | 'transfer' | 'red_packet' | 'report' | 'timed_letter' | 'location'
  >(null);

  const listEndRef = useRef<HTMLDivElement>(null);
  const mountedAtRef = useRef<number>(Date.now());
  const lastActivityAtRef = useRef<number>(Date.now());
  const nextProactiveDelayMsRef = useRef<number>((30 + Math.random() * 25) * 60 * 1000);
  const proactiveCountRef = useRef<number>(0);
  const sessionSentPhotosRef = useRef<string[]>(sentCheckinPhotoKeys);
  sessionSentPhotosRef.current = sentCheckinPhotoKeys;

  const charMessages = allMessages.filter((m) => m.characterId === activeCharacter.id);

  // Mark Load's latest message as seen whenever user views this chat window
  useEffect(() => {
    const last = charMessages[charMessages.length - 1];
    if (last && last.sender === 'character') {
      onMarkMessagesSeen?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charMessages.length, activeCharacter.id]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [charMessages.length, isTyping, activeCharacter.id]);

  useEffect(() => {
    if (pendingCheckinPrompt) {
      setActiveContact('character');
      setViewMode('thread');
      setCheckinAsk({ reason: '你刚才在忙什么呢？拍张照或简单描述给我看。' });
      onClearPendingCheckinPrompt?.();
    }
  }, [pendingCheckinPrompt, onClearPendingCheckinPrompt]);

  useEffect(() => {
    if (pendingUnlockAppId) {
      setActiveContact('character');
      setViewMode('thread');
    }
  }, [pendingUnlockAppId]);

  useEffect(() => {
    return () => {
      stopLoadVoice();
    };
  }, []);

  const handlePlayMsgVoice = async (msgId: string, rawText: string) => {
    const clean = cleanDialogueReply(rawText);
    if (!clean) return;
    setPlayingVoiceMsgId(msgId);
    try {
      await playLoadJapaneseVoice({
        text: clean,
        characterName: activeCharacter.name,
        engine,
      });
    } finally {
      setPlayingVoiceMsgId((curr) => (curr === msgId ? null : curr));
    }
  };

  useEffect(() => {
    setDraftPersonaName(userPersona.name);
    setDraftPersonaAvatar(userPersona.avatar);
    setDraftPersonaDesc(userPersona.description);
  }, [userPersona.name, userPersona.avatar, userPersona.description]);

  const scheduleOnline = isCharacterOnlineBySchedule(fixedRoutines, activeCharacter.id);
  const isOnline = isTyping || scheduleOnline.online;

  const isSoftLime = bubbleTheme === 'soft_lime';

  const userBubbleClass = isSoftLime
    ? 'bg-[#EEF6E4] text-[#5E636D] rounded-[18px] px-3 py-1.5 border border-[#E1ECD4]'
    : bubbleTheme === 'wechat'
    ? 'bg-[#EAF5E1] text-[#5E636D] rounded-[18px] px-3 py-1.5 border border-[#DCEBD0]'
    : bubbleTheme === 'slate'
    ? 'bg-[#464952] text-white rounded-[18px] px-3 py-1.5'
    : 'bg-[#EEF2F7] text-[#5E636D] rounded-[18px] px-3 py-1.5 border border-[#E2E7EE]';

  const charBubbleClass =
    'bg-white text-[#5E636D] rounded-[18px] px-3 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-[#ECEEF2]';

  const requestCharacterReply = async (
    messagesSnapshot: ChatMessage[],
    proactiveCue?: string
  ) => {
    setIsTyping(true);
    setErrorBanner('');
    setFailedSnapshot(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const assembled = buildRoleplayPrompt(
        activeCharacter,
        userPersona,
        worldbook,
        memories,
        messagesSnapshot,
        engine,
        '',
        {
          weatherSnapshot,
          schedules,
          fixedRoutines,
          pendingUnlockContext:
            pendingUnlockAppId && pendingUnlockLockInfo
              ? {
                  appLabel: pendingUnlockAppLabel || pendingUnlockAppId,
                  question: pendingUnlockLockInfo.question || pendingUnlockLockInfo.reason,
                  hintsRemaining: Math.max(
                    0,
                    pendingUnlockLockInfo.maxHints - pendingUnlockLockInfo.hintsUsed
                  ),
                }
              : undefined,
        }
      );

      const baseHistory =
        assembled.historyPayload.length > 0
          ? assembled.historyPayload
          : [
              {
                role: 'user' as const,
                text: `（${userPersona.name} 刚刚点开了和你的微信聊天窗口）`,
              },
            ];

      const payloadHistory = proactiveCue
        ? [...baseHistory, { role: 'user' as const, text: proactiveCue }]
        : baseHistory;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: assembled.systemInstruction,
          history: payloadHistory,
          thinkingLevel: engine.thinkingLevel,
          customConfig: toCustomApiPayload(engine),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '对方暂时没收到消息，请稍后重试');
      }

      const rawReplyRaw = String(data.reply || '').trim();
      if (!rawReplyRaw) {
        throw new Error('对方没有发来有效文字，请点击重试');
      }

      const lockMatch = rawReplyRaw.match(/\[锁App[:：]([a-zA-Z_]+)[:：]([^\]]+)\]/);
      if (lockMatch && onLockApp) {
        const targetApp = lockMatch[1].trim().toLowerCase() as PhoneAppId;
        const reason = lockMatch[2].trim();
        if (['shop', 'browser', 'game', 'diary', 'wallet', 'schedule', 'memory', 'forum'].includes(targetApp)) {
          onLockApp(targetApp, reason || '先锁起来，乖乖来求我才给你开。');
        }
      }

      if (/\[解锁\]/.test(rawReplyRaw) && pendingUnlockAppId && onUnlockApp) {
        onUnlockApp(pendingUnlockAppId);
        onClearPendingUnlock?.();
      }

      const giftMatch = rawReplyRaw.match(/\[买礼物[:：]([^\]]+)\]/);
      if (giftMatch && onCharBuyMallGift) {
        onCharBuyMallGift(giftMatch[1].trim());
      }

      const reportNoticeMatch = rawReplyRaw.match(/\[要报备[:：]([^\]]+)\]/);
      if (reportNoticeMatch) {
        const askReason = reportNoticeMatch[1].trim();
        setCheckinAsk({
          reason: askReason || '拍张照或描述一下你现在的状态吧',
        });
        onCharRequestCheckinNotice?.(askReason);
      }

      const wantsVideoCall = /\[发起视频\]/.test(rawReplyRaw);
      const wantsAudioCall = /\[发起语音\]/.test(rawReplyRaw);
      if (/\[给查手机\]/.test(rawReplyRaw)) {
        onUnlockLoadPhone?.();
      }

      const rawReply =
        rawReplyRaw
          .replace(/\[催回(?:[:：]\d+)?\]/g, '')
          .replace(/\[锁App[:：][^\]]+\]/g, '')
          .replace(/\[解锁\]/g, '')
          .replace(/\[买礼物[:：][^\]]+\]/g, '')
          .replace(/\[要报备[:：][^\]]+\]/g, '')
          .replace(/\[发起(?:视频|语音)\]/g, '')
          .replace(/\[给查手机\]/g, '')
          .trim() || rawReplyRaw;

      const splitRaw = engine.splitBubbles
        ? rawReply
            .split(/\|\|\|/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 2)
        : [rawReply];

      const rawChunks =
        engine.rpStyle === 'wechat_casual'
          ? splitRaw.map((s) => cleanDialogueReply(s)).filter(Boolean)
          : splitRaw;

      // Always tokenize inline [贴纸:...] and [照片:...] out of text bubbles into standalone bubbles
      const chunks = rawChunks
        .flatMap((seg) =>
          seg
            .split(/(\[(?:贴纸|照片)[:：][^\]]+\])/g)
            .map((part) => part.trim())
            .filter(Boolean)
        )
        .slice(0, 4);

      // Mark pending transfers, red packets, and pay_requests for this character as accepted upon reply
      const acceptedOrderIds: string[] = [];
      let runningMessages = messagesSnapshot.map((m) => {
        if (
          m.characterId === activeCharacter.id &&
          m.card &&
          (m.card.kind === 'transfer' ||
            m.card.kind === 'red_packet' ||
            m.card.kind === 'pay_request') &&
          m.card.status === 'pending'
        ) {
          if (m.card.kind === 'pay_request' && m.card.orderId) {
            acceptedOrderIds.push(m.card.orderId);
          }
          return { ...m, card: { ...m.card, status: 'accepted' as const } };
        }
        return m;
      });

      if (acceptedOrderIds.length > 0) {
        onAcceptProxyOrders?.(acceptedOrderIds);
      }

      for (let i = 0; i < chunks.length; i++) {
        if (i > 0) {
          await new Promise((r) => setTimeout(r, 340));
        }
        const chunk = chunks[i];
        const stickerMatch = chunk.match(/^\[贴纸[:：]([^\]]+)\]$/);
        const photoMatch = chunk.match(/^\[照片[:：]([^\]]+)\]$/);
        let replyMsg: ChatMessage | null = null;
        if (stickerMatch) {
          const builtin = findBuiltinSticker(stickerMatch[1]);
          replyMsg = {
            id: `msg_${Date.now()}_${i}`,
            characterId: activeCharacter.id,
            sender: 'character',
            text: `[表情包] ${builtin.label}`,
            timestamp: Date.now() + i,
            card: {
              kind: 'sticker',
              stickerId: `builtin_${builtin.key}`,
              stickerLabel: builtin.label,
              stickerBuiltinKey: builtin.key,
            },
          };
        } else if (photoMatch) {
          const photo = resolveLoadCheckinPhoto(
            photoMatch[1].trim(),
            sessionSentPhotosRef.current
          );
          sessionSentPhotosRef.current = [...sessionSentPhotosRef.current, photo.key];
          onMarkPhotoSent?.(photo.key);
          replyMsg = {
            id: `msg_${Date.now()}_${i}`,
            characterId: activeCharacter.id,
            sender: 'character',
            text: `[拍照报备] ${photo.label}`,
            timestamp: Date.now() + i,
            card: {
              kind: 'report',
              reportCategory: '照片报备',
              reportDetail: photo.defaultCaption,
              reportImage: photo.imageUrl,
              photoCaption: photo.locationTag,
              isCharPhoto: true,
            },
          };
        } else {
          const cleanedText = chunk
            .replace(/\[贴纸[:：][^\]]*\]?/g, '')
            .replace(/\[照片[:：][^\]]*\]?/g, '')
            .trim();
          if (cleanedText) {
            replyMsg = {
              id: `msg_${Date.now()}_${i}`,
              characterId: activeCharacter.id,
              sender: 'character',
              text: cleanedText,
              timestamp: Date.now() + i,
            };
          }
        }
        if (replyMsg) {
          runningMessages = [...runningMessages, replyMsg];
          onUpdateMessages(runningMessages);
          if (autoPlayVoice && !replyMsg.card && i === 0) {
            void handlePlayMsgVoice(replyMsg.id, replyMsg.text);
          }
        }
      }

      if ((wantsVideoCall || wantsAudioCall) && onCharIncomingCall) {
        const spokenChunk = chunks
          .map((c) =>
            c
              .replace(/\[(?:贴纸|照片)[:：][^\]]+\]/g, '')
              .trim()
          )
          .find(Boolean);
        const opening = spokenChunk || '接电话，我想看看你。';
        window.setTimeout(() => {
          onCharIncomingCall(wantsVideoCall ? 'video' : 'audio', opening);
        }, 700);
      }

      lastActivityAtRef.current = Date.now();
      nextProactiveDelayMsRef.current = (30 + Math.random() * 25) * 60 * 1000;
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      setErrorBanner(
        isTimeout
          ? '请求超时（25秒未响应），请检查网络或点击右侧重试'
          : err instanceof Error
          ? err.message
          : '回复请求失败，请点击重试'
      );
      setFailedSnapshot(messagesSnapshot);
    } finally {
      clearTimeout(timeoutId);
      setIsTyping(false);
    }
  };

  // Irregular >=30-minute unanswered follow-up (only if Load's last message has been unanswered >= 30+ mins)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (
        isTyping ||
        input.trim().length > 0 ||
        showPlusTray ||
        showStickerTray ||
        activeModal ||
        errorBanner ||
        proactiveCountRef.current >= 1
      ) {
        return;
      }
      const lastCharMsg = charMessages[charMessages.length - 1];
      if (!lastCharMsg || lastCharMsg.sender !== 'character') return;

      const unansweredElapsed = Date.now() - lastCharMsg.timestamp;
      if (unansweredElapsed >= nextProactiveDelayMsRef.current) {
        proactiveCountRef.current += 1;
        lastActivityAtRef.current = Date.now();
        nextProactiveDelayMsRef.current = (35 + Math.random() * 25) * 60 * 1000;
        const proactiveCue =
          '[微信久未回复契机：你发完上一条消息后已经过去三十多分钟，对方一直没有回你。请只发 1 条克制又藏着委屈或贴近当前时间天气的简短追问（8~22字，禁止动作描写，禁止倒计时）]';
        void requestCharacterReply(allMessages, proactiveCue);
      }
    }, 15000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTyping, input, showPlusTray, showStickerTray, activeModal, errorBanner, allMessages]);

  const handleSend = async (triggerReply: boolean) => {
    const trimmed = input.trim();
    if (!trimmed && !triggerReply) return;

    lastActivityAtRef.current = Date.now();
    proactiveCountRef.current = 0;

    let nextMessages = allMessages;
    if (trimmed) {
      onUserReplied?.();
      const userMsg: ChatMessage = {
        id: `msg_${Date.now()}`,
        characterId: activeCharacter.id,
        sender: 'user',
        text: trimmed,
        timestamp: Date.now(),
        quoteTo: quoteTo || undefined,
      };
      nextMessages = [...allMessages, userMsg];
      onUpdateMessages(nextMessages);
      setInput('');
      setQuoteTo(null);
      setShowStickerTray(false);
      playWechatSendChime();
    }

    if (triggerReply && !isTyping) {
      await requestCharacterReply(nextMessages);
    }
  };

  const handleSendSticker = async (sticker: {
    id: string;
    label: string;
    builtinKey?: string;
    imageData?: string;
  }) => {
    if (isTyping) return;
    lastActivityAtRef.current = Date.now();
    proactiveCountRef.current = 0;
    onUserReplied?.();
    setShowStickerTray(false);
    playWechatSendChime();

    const stkMsg: ChatMessage = {
      id: `stk_${Date.now()}`,
      characterId: activeCharacter.id,
      sender: 'user',
      text: `[表情包] ${sticker.label}`,
      timestamp: Date.now(),
      card: {
        kind: 'sticker',
        stickerId: sticker.id,
        stickerLabel: sticker.label,
        stickerImage: sticker.imageData,
        stickerBuiltinKey: sticker.builtinKey,
      },
    };
    const next = [...allMessages, stkMsg];
    onUpdateMessages(next);
    await requestCharacterReply(next);
  };

  const handleSendCard = async (
    payload: ChatCardPayload,
    triggerReply = true,
    usedFamilyCard = false
  ) => {
    setActiveModal(null);
    setShowPlusTray(false);

    if (
      (payload.kind === 'transfer' || payload.kind === 'red_packet') &&
      typeof payload.amount === 'number'
    ) {
      if (usedFamilyCard && onSpendFamilyCard) {
        onSpendFamilyCard(payload.amount);
        onRecordWalletTx?.({
          title:
            payload.kind === 'red_packet'
              ? `亲属卡发红包给 ${activeCharacter.nickname || activeCharacter.name}`
              : `亲属卡转账给 ${activeCharacter.nickname || activeCharacter.name}`,
          subtitle: payload.note || 'Load 的亲属卡',
          amount: payload.amount,
          type: 'expense',
          category: 'family_card',
        });
      } else {
        onUpdateBalance(Math.max(0, Number((walletBalance - payload.amount).toFixed(2))));
        onRecordWalletTx?.({
          title:
            payload.kind === 'red_packet'
              ? `发红包给 ${activeCharacter.nickname || activeCharacter.name}`
              : `转账给 ${activeCharacter.nickname || activeCharacter.name}`,
          subtitle: payload.note || '微信互动卡片',
          amount: payload.amount,
          type: 'expense',
          category: payload.kind === 'red_packet' ? 'red_packet' : 'transfer',
        });
      }
    }

    const summaryText =
      payload.kind === 'transfer'
        ? `转账 ¥${(payload.amount || 0).toFixed(2)}`
        : payload.kind === 'red_packet'
        ? `红包 ¥${(payload.amount || 0).toFixed(2)}`
        : payload.kind === 'report'
        ? `[${payload.reportCategory}] ${payload.reportDetail}`
        : payload.kind === 'timed_letter'
        ? `[定时信] ${payload.letterTitle}`
        : `[位置] ${payload.locationName}`;

    const cardMsg: ChatMessage = {
      id: `card_${Date.now()}`,
      characterId: activeCharacter.id,
      sender: 'user',
      text: summaryText,
      timestamp: Date.now(),
      card: payload,
    };

    onUserReplied?.();
    const next = [...allMessages, cardMsg];
    onUpdateMessages(next);

    if (triggerReply && !isTyping) {
      await requestCharacterReply(next);
    }
  };

  const handleNudge = async () => {
    setShowMenu(false);
    setShowPlusTray(false);
    const nudgeMsg: ChatMessage = {
      id: `evt_${Date.now()}`,
      characterId: activeCharacter.id,
      sender: 'system_event',
      text: `${userPersona.name} 拍了拍「${activeCharacter.nickname || activeCharacter.name}」`,
      timestamp: Date.now(),
    };
    const next = [...allMessages, nudgeMsg];
    onUpdateMessages(next);
    if (!isTyping) {
      await requestCharacterReply(next);
    }
  };

  const handleRegenerateFrom = async (msgId: string) => {
    setSelectedMsgId(null);
    if (isTyping) return;
    const globalIdx = allMessages.findIndex((m) => m.id === msgId);
    if (globalIdx < 0) return;

    const target = allMessages[globalIdx];
    const cutoff =
      target.sender === 'character'
        ? allMessages.filter((m, idx) => m.characterId !== activeCharacter.id || idx < globalIdx)
        : allMessages.filter((m, idx) => m.characterId !== activeCharacter.id || idx <= globalIdx);

    onUpdateMessages(cutoff);
    await requestCharacterReply(cutoff);
  };

  const handleDeleteMsg = (msgId: string) => {
    onUpdateMessages(allMessages.filter((m) => m.id !== msgId));
    setSelectedMsgId(null);
  };

  const handleSaveEdit = (msgId: string) => {
    const cleaned = editingText.trim();
    if (!cleaned) return;
    onUpdateMessages(
      allMessages.map((m) => (m.id === msgId ? { ...m, text: cleaned } : m))
    );
    setEditingMsgId(null);
    setEditingText('');
  };

  const handleClearCurrentChat = () => {
    const freshGreeting = pickFreshWechatOpening(charMessages.slice(-4).map((m) => m.text));
    const resetMsg: ChatMessage = {
      id: `msg_reset_${Date.now()}`,
      characterId: activeCharacter.id,
      sender: 'character',
      text: freshGreeting,
      timestamp: Date.now(),
    };
    const others = allMessages.filter((m) => m.characterId !== activeCharacter.id);
    onUpdateMessages([...others, resetMsg]);
    setShowMenu(false);
  };

  const wallpaperStyle: React.CSSProperties = chatWallpaper
    ? chatWallpaper.includes('gradient')
      ? { background: chatWallpaper }
      : {
          backgroundImage: `url(${chatWallpaper})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
    : {};

  const lastBankMsg = bankService.messages[bankService.messages.length - 1];

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative bg-[#F8F9FB]">
      {/* Top Bar */}
      <div className="backdrop-blur-md shrink-0 z-20 relative bg-white/96 border-b border-[#ECEEF2]">
        <PhoneStatusBar timeText={timeText} tone="dark" />
        <div className="h-[46px] px-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setShowMenu(false);
              setShowCharSwitcher(false);
              if (viewMode === 'thread') {
                setViewMode('list');
              } else {
                onBack();
              }
            }}
            aria-label={viewMode === 'thread' ? '返回联系人列表' : '返回桌面'}
            className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-medium rounded-xl shrink-0 text-[#6E737D] hover:text-[#464952]"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>{viewMode === 'thread' ? '返回' : '桌面'}</span>
          </button>

          {viewMode === 'list' ? (
            <div className="text-sm font-semibold text-[#4E535D] tracking-tight">微信</div>
          ) : activeContact === 'bank_service' ? (
            <div className="min-w-0 flex items-center gap-2 px-2 py-1">
              <div className="w-7 h-7 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0">
                <Headset className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0">
                <div className="text-sm font-semibold truncate leading-tight text-[#5E636D]">
                  银行客服
                </div>
                <div className="text-[11px] leading-tight text-[#8E939D]">
                  账务与亲属卡官方通道
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (characters.length > 1) setShowCharSwitcher(!showCharSwitcher);
              }}
              className="min-w-0 flex items-center gap-2 px-2 py-1 rounded-xl transition-colors hover:bg-[#F3F5F8]"
            >
              <AvatarImg
                src={activeCharacter.avatar}
                name={activeCharacter.name}
                sizeClass="w-7 h-7"
                roundedClass="rounded-lg"
              />
              <div className="text-left min-w-0">
                <div className="text-sm font-semibold truncate max-w-[140px] leading-tight text-[#5E636D]">
                  {activeCharacter.nickname || activeCharacter.name}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] leading-tight text-[#8E939D]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isOnline ? 'bg-emerald-500' : 'bg-[#C5C9D2]'
                    }`}
                  />
                  <span>
                    {isTyping ? '对方正在输入…' : scheduleOnline.online ? '在线' : '离线'}
                  </span>
                </div>
              </div>
            </button>
          )}

          <div className="flex items-center shrink-0">
            {viewMode === 'thread' && activeContact === 'character' && onStartCall && (
              <button
                type="button"
                aria-label="发起视频通话"
                title="打视频电话"
                onClick={() => onStartCall('video')}
                className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-xl text-[#7A7F89] hover:bg-[#F3F5F8]"
              >
                <Video className="w-4.5 h-4.5" />
              </button>
            )}
            {onToggleAutoPlayVoice && (
              <button
                type="button"
                aria-label="日语配音自动播报开关"
                title={autoPlayVoice ? '日语语音自动播报：开启（石田彰风）' : '日语语音自动播报：关闭'}
                onClick={onToggleAutoPlayVoice}
                className={`min-w-[36px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                  autoPlayVoice ? 'text-violet-600 bg-violet-50' : 'text-[#8E939D] hover:bg-[#F3F5F8]'
                }`}
              >
                {autoPlayVoice ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              aria-label="聊天选项"
              onClick={() => setShowMenu(!showMenu)}
              className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-xl text-[#7A7F89] hover:bg-[#F3F5F8]"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Vertical Contact List ("一列一列的，可以选择和谁聊天") */}
      {viewMode === 'list' && (
        <div
          className="flex-1 overflow-y-auto bg-white divide-y divide-[#F1F3F6] phone-scroll"
          onClick={() => setShowMenu(false)}
        >
          {characters.map((c) => {
            const cMsgs = allMessages.filter((m) => m.characterId === c.id);
            const lastMsg = cMsgs[cMsgs.length - 1];
            const onlineState = isCharacterOnlineBySchedule(fixedRoutines, c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onSelectCharacter(c.id);
                  setActiveContact('character');
                  setViewMode('thread');
                }}
                className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F8F9FB] active:bg-[#F2F4F7] transition-colors"
              >
                <div className="relative shrink-0">
                  <AvatarImg
                    src={c.avatar}
                    name={c.name}
                    sizeClass="w-12 h-12"
                    roundedClass="rounded-2xl"
                  />
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                      onlineState.online ? 'bg-emerald-500' : 'bg-[#C5C9D2]'
                    }`}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#464952] truncate">
                      {c.nickname || c.name}
                    </span>
                    <span className="text-[11px] text-[#A4A8B0] tabular-nums shrink-0">
                      {lastMsg ? formatMessageTime(lastMsg.timestamp) : dateText.split(' ')[0]}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#8E939D] truncate">
                    {lastMsg
                      ? lastMsg.sender === 'character'
                        ? cleanDialogueReply(lastMsg.text) || lastMsg.text
                        : `我: ${lastMsg.text}`
                      : c.statusText || '点击进入对话'}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Bank Customer Service Row */}
          <button
            type="button"
            onClick={() => {
              setActiveContact('bank_service');
              setViewMode('thread');
            }}
            className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F8F9FB] active:bg-[#F2F4F7] transition-colors"
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-800 text-white flex items-center justify-center shrink-0">
              <Headset className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-[#464952]">银行客服</span>
                <span className="text-[11px] text-[#A4A8B0] tabular-nums shrink-0">
                  {lastBankMsg ? formatMessageTime(lastBankMsg.timestamp) : '官方服务'}
                </span>
              </div>
              <div className="text-[12px] text-[#8E939D] truncate">
                {lastBankMsg
                  ? lastBankMsg.text.slice(0, 32)
                  : '单次充值、解绑/重绑亲属卡与电子回单'}
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Character Switcher Drawer (only when >1 character) */}
      {showCharSwitcher && characters.length > 1 && viewMode === 'thread' && (
        <div className="absolute top-[98px] left-3 right-3 z-30 bg-white border border-[#ECEEF2] rounded-2xl shadow-lg p-2 space-y-1">
          <div className="px-2.5 py-1 text-[11px] font-semibold text-[#9CA1AB] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>切换聊天对象</span>
          </div>
          {characters.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onSelectCharacter(c.id);
                setShowCharSwitcher(false);
              }}
              className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-colors ${
                c.id === activeCharacter.id ? 'bg-[#F3F5F8]' : 'hover:bg-[#F8F9FB]'
              }`}
            >
              <AvatarImg src={c.avatar} name={c.name} sizeClass="w-8 h-8" roundedClass="rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[#5E636D] truncate">{c.name}</div>
                <div className="text-[11px] text-[#9CA1AB] truncate">{c.statusText}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Contextual More Menu */}
      {showMenu && (
        <div className="absolute top-[98px] right-3 z-30 w-52 bg-white border border-[#ECEEF2] rounded-2xl shadow-lg p-1.5 text-xs">
          {loadPhoneUnlocked && onOpenLoadPhone && (
            <>
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onOpenLoadPhone();
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-emerald-600 font-semibold flex items-center gap-2"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>查看 {activeCharacter.name} 的手机</span>
              </button>
              <div className="my-1 border-t border-[#F0F2F5]" />
            </>
          )}
          {onUpdateChatWallpaper && (
            <button
              type="button"
              onClick={() => {
                setShowMenu(false);
                setShowWallpaperModal(true);
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F8F9FB] text-[#5E636D] font-medium flex items-center gap-2"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>更换聊天背景</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowMenu(false);
              setDraftPersonaName(userPersona.name);
              setDraftPersonaAvatar(userPersona.avatar);
              setDraftPersonaDesc(userPersona.description);
              setShowPersonaModal(true);
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F8F9FB] text-[#5E636D] font-medium flex items-center gap-2"
          >
            <UserCog className="w-3.5 h-3.5" />
            <span>修改我的人设</span>
          </button>
          <button
            type="button"
            onClick={handleNudge}
            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F8F9FB] text-[#6E737D] flex items-center gap-2"
          >
            <Hand className="w-3.5 h-3.5" />
            <span>拍一拍 {activeCharacter.name}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMenu(false);
              onOpenApp('character');
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F8F9FB] text-[#6E737D]"
          >
            查看/编辑对方人设卡
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMenu(false);
              onOpenApp('worldbook');
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F8F9FB] text-[#6E737D]"
          >
            查看世界书词条
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMenu(false);
              onOpenApp('memory');
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F8F9FB] text-[#6E737D]"
          >
            管理长期记忆本
          </button>
          <div className="my-1 border-t border-[#F0F2F5]" />
          <button
            type="button"
            onClick={handleClearCurrentChat}
            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-rose-50 text-rose-500"
          >
            清空并重置本段对话
          </button>
        </div>
      )}

      {/* Bank Customer Service Container (kept mounted so active 17s queries never drop) */}
      <div
        className={
          viewMode === 'thread' && activeContact === 'bank_service'
            ? 'flex-1 flex flex-col overflow-hidden relative z-10'
            : 'hidden'
        }
      >
        <BankServicePanel
          walletBalance={walletBalance}
          familyCard={familyCard}
          walletTransactions={walletTransactions}
          bankService={bankService}
          onUpdateBankService={onUpdateBankService}
          onBankRecharge={onBankRecharge}
          onBankUnbindFamilyCard={onBankUnbindFamilyCard}
          onBankRebindFamilyCard={onBankRebindFamilyCard}
        />
      </div>

      {/* Inline Lock Unlock Banner when coming from LockedAppsApp */}
      {viewMode === 'thread' && activeContact === 'character' && pendingUnlockAppId && pendingUnlockLockInfo && (
        <div className="shrink-0 z-20 px-3 py-2.5 bg-amber-50/95 border-b border-amber-200/80 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="text-xs font-semibold text-amber-900 truncate">
                正在求解锁「{pendingUnlockAppLabel || pendingUnlockAppId}」
              </span>
            </div>
            <button
              type="button"
              onClick={onClearPendingUnlock}
              className="text-[11px] text-amber-700 hover:text-amber-900 px-1.5 py-0.5 rounded"
            >
              收起
            </button>
          </div>
          <p className="text-[11.5px] text-amber-800 leading-snug">
            刁难问题：{pendingUnlockLockInfo.question || pendingUnlockLockInfo.reason}
          </p>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={isTyping || pendingUnlockLockInfo.hintsUsed >= pendingUnlockLockInfo.maxHints}
              onClick={() => {
                if (!pendingUnlockAppId) return;
                onConsumeHint?.(pendingUnlockAppId);
                void requestCharacterReply(
                  allMessages,
                  `[系统提示：用户向你请求关于锁住「${pendingUnlockAppLabel || pendingUnlockAppId}」的小提示。请只给 1 句若即若离的狡猾小提示，绝不要直接把答案全说穿。]`
                );
              }}
              className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-medium text-amber-800 hover:bg-amber-100/60 disabled:opacity-45 flex items-center gap-1"
            >
              <HelpCircle className="w-3 h-3" />
              <span>
                要小提示（剩{' '}
                {Math.max(0, pendingUnlockLockInfo.maxHints - pendingUnlockLockInfo.hintsUsed)} 次）
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Chat Stream */}
      <div
        style={wallpaperStyle}
        className={
          viewMode === 'thread' && activeContact === 'character'
            ? 'relative z-10 flex-1 overflow-y-auto px-3 py-3 space-y-3 phone-scroll'
            : 'hidden'
        }
        onClick={() => {
          setSelectedMsgId(null);
          setShowMenu(false);
          setShowCharSwitcher(false);
          setShowPlusTray(false);
        }}
      >
        {chatWallpaper && !chatWallpaper.includes('gradient') && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-white/35"
            style={{ position: 'sticky', top: 0, height: 0 }}
          />
        )}
        {charMessages.map((msg, index) => {
          const prev = charMessages[index - 1];
          const showTime = !prev || msg.timestamp - prev.timestamp > 1000 * 60 * 5;

          if (msg.sender === 'system_event') {
            return (
              <div key={msg.id} className="space-y-2">
                {showTime && (
                  <div className="text-center text-[11px] tabular-nums py-1 text-[#9CA1AB]">
                    {formatMessageTime(msg.timestamp)}
                  </div>
                )}
                <div className="text-center text-xs py-0.5 text-[#9CA1AB]">{msg.text}</div>
              </div>
            );
          }

          const isMe = msg.sender === 'user';
          const isSelected = selectedMsgId === msg.id;
          const isEditing = editingMsgId === msg.id;
          const isFresh = msg.timestamp >= mountedAtRef.current - 400;

          return (
            <div key={msg.id} className="space-y-2">
              {showTime && (
                <div className="text-center text-[11px] tabular-nums py-1 text-[#9CA1AB]">
                  {formatMessageTime(msg.timestamp)}
                </div>
              )}

              <div
                className={`flex items-start gap-2 ${isMe ? 'flex-row-reverse' : ''} ${
                  isFresh ? 'animate-bubble-pop' : ''
                }`}
              >
                <AvatarImg
                  src={isMe ? userPersona.avatar : activeCharacter.avatar}
                  name={isMe ? userPersona.name : activeCharacter.name}
                  sizeClass="w-8 h-8"
                  roundedClass="rounded-lg"
                />

                <div className={`max-w-[74%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  <div className={`flex items-end gap-1.5 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                    {msg.card ? (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMsgId(isSelected ? null : msg.id);
                        }}
                      >
                        <ChatCardRenderer
                          message={msg}
                          recipientName={activeCharacter.nickname || activeCharacter.name}
                        />
                      </div>
                    ) : isEditing ? (
                      <div
                        className="w-full min-w-[190px] bg-white border border-[#ECEEF2] rounded-xl p-2 space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <textarea
                          rows={3}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full text-xs text-[#5E636D] bg-[#F8F9FB] border border-[#ECEEF2] rounded-lg p-2 focus:outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="px-2.5 py-1 text-xs text-[#8E939D] rounded-lg hover:bg-[#F3F5F8]"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(msg.id)}
                            className="px-2.5 py-1 text-xs bg-[#464952] text-white rounded-lg flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" />
                            <span>保存</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMsgId(isSelected ? null : msg.id);
                        }}
                        className={`text-left text-[12.5px] font-medium leading-[1.45] whitespace-pre-wrap break-words transition-opacity ${
                          isMe ? userBubbleClass : charBubbleClass
                        }`}
                      >
                        {renderWeChatInlineText(isMe ? msg.text : cleanDialogueReply(msg.text) || msg.text)}
                      </button>
                    )}

                    {!isMe && !msg.card && !isEditing && (
                      <button
                        type="button"
                        aria-label="播放日语配音"
                        title="播放日语语音（石田彰风）"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handlePlayMsgVoice(msg.id, msg.text);
                        }}
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          playingVoiceMsgId === msg.id
                            ? 'bg-violet-600 text-white border-violet-600 animate-pulse'
                            : 'bg-white/90 text-[#8E939D] border-[#ECEEF2] hover:text-[#464952]'
                        }`}
                      >
                        <Volume2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {msg.quoteTo && (
                    <div className="mt-1 px-2.5 py-1 rounded-lg text-[11px] max-w-full truncate bg-[#F0F2F6] text-[#8E939D]">
                      {msg.quoteTo.senderName}：{msg.quoteTo.text}
                    </div>
                  )}

                  {isSelected && !isEditing && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-1.5 flex items-center gap-1 bg-white border border-[#ECEEF2] text-[#6E737D] rounded-xl px-1.5 py-1 text-[11px] shadow-md"
                    >
                      {!msg.card && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setQuoteTo({
                                id: msg.id,
                                senderName: isMe ? userPersona.name : activeCharacter.name,
                                text: msg.text,
                              });
                              setSelectedMsgId(null);
                            }}
                            className="px-2 py-1 hover:bg-white/15 rounded-lg flex items-center gap-1"
                          >
                            <Reply className="w-3 h-3" />
                            <span>引用</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(msg.id);
                              setEditingText(msg.text);
                              setSelectedMsgId(null);
                            }}
                            className="px-2 py-1 hover:bg-white/15 rounded-lg flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>编辑</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRegenerateFrom(msg.id)}
                        className="px-2 py-1 hover:bg-white/15 rounded-lg flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>重回</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMsg(msg.id)}
                        className="px-2 py-1 hover:bg-rose-500/30 text-rose-200 rounded-lg flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={listEndRef} />
      </div>

      {/* Error Bar with One-Tap Retry */}
      {viewMode === 'thread' && activeContact === 'character' && errorBanner && (
        <div className="px-3 py-2 bg-rose-50 border-t border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-2 shrink-0">
          <span className="truncate flex-1">{errorBanner}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {failedSnapshot && !isTyping && (
              <button
                type="button"
                onClick={() => requestCharacterReply(failedSnapshot)}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 whitespace-nowrap"
              >
                重试
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setErrorBanner('');
                setFailedSnapshot(null);
              }}
              className="text-rose-500 hover:text-rose-800 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Quote Preview Bar */}
      {viewMode === 'thread' && activeContact === 'character' && quoteTo && (
        <div className="px-3 py-1.5 bg-[#F3F5F8] border-t border-[#ECEEF2] flex items-center justify-between gap-2 text-xs text-[#6E737D] shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <CornerDownRight className="w-3.5 h-3.5 shrink-0 text-[#9CA1AB]" />
            <span className="truncate">
              回复 {quoteTo.senderName}：{quoteTo.text}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setQuoteTo(null)}
            className="p-1 text-[#9CA1AB] hover:text-[#5E636D]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Composer */}
      {viewMode === 'thread' && activeContact === 'character' && (
      <div className="relative z-20 px-2.5 py-2 shrink-0 border-t bg-white border-[#ECEEF2]">
        <div className="flex items-end gap-1.5">
          <button
            type="button"
            aria-label="更多互动功能"
            onClick={() => {
              setShowPlusTray(!showPlusTray);
              setShowStickerTray(false);
            }}
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              showPlusTray
                ? 'bg-[#464952] text-white border-[#464952]'
                : 'bg-[#F8F9FB] text-[#7A7F89] border-[#ECEEF2] hover:bg-[#F1F3F6]'
            }`}
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="微信表情与表情包"
            onClick={() => {
              setShowStickerTray(!showStickerTray);
              setShowPlusTray(false);
            }}
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              showStickerTray
                ? 'bg-[#464952] text-white border-[#464952]'
                : 'bg-[#F8F9FB] text-[#7A7F89] border-[#ECEEF2] hover:bg-[#F1F3F6]'
            }`}
          >
            <Smile className="w-4 h-4" />
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => {
              lastActivityAtRef.current = Date.now();
              proactiveCountRef.current = 0;
              setInput(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend(true);
              }
            }}
            placeholder={`说点什么给 ${activeCharacter.nickname || activeCharacter.name}…`}
            className="flex-1 min-h-[40px] max-h-[96px] px-3 py-2 border rounded-2xl text-sm resize-none focus:outline-none bg-[#F8F9FB] border-[#ECEEF2] text-[#5E636D] placeholder:text-[#B4B9C2] focus:border-[#CFD5DF]"
          />

          {input.trim() && (
            <button
              type="button"
              disabled={isTyping}
              onClick={() => handleSend(false)}
              title="仅发出这句话，继续连发下一条"
              className="h-10 px-2.5 rounded-2xl border text-xs font-medium shrink-0 whitespace-nowrap bg-[#F8F9FB] border-[#ECEEF2] text-[#6E737D] hover:bg-[#F1F3F6]"
            >
              连发
            </button>
          )}
          <button
            type="button"
            disabled={isTyping}
            onClick={() => handleSend(true)}
            className="h-10 px-3.5 rounded-2xl disabled:opacity-50 text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors bg-[#464952] hover:bg-[#383B43] text-white"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{input.trim() ? '发送' : isTyping ? '输入中' : '回复'}</span>
          </button>
        </div>

        {/* Sticker & Portable Emoji Pack Tray */}
        {showStickerTray && (
          <ChatStickerPanel
            customStickers={customStickers}
            onInsertEmojiCode={(code) => {
              lastActivityAtRef.current = Date.now();
              setInput((prev) => `${prev}${code}`);
            }}
            onSendSticker={handleSendSticker}
            onUpdateCustomStickers={onUpdateCustomStickers}
          />
        )}

        {/* + Action Tray */}
        {showPlusTray && (
          <div className="mt-2.5 pt-2.5 border-t border-[#F0F2F5] grid grid-cols-3 gap-2">
            {[
              ...(onStartCall
                ? [
                    {
                      id: 'video_call' as const,
                      label: '视频通话',
                      icon: <Video className="w-4 h-4" />,
                    },
                    {
                      id: 'audio_call' as const,
                      label: '语音通话',
                      icon: <Phone className="w-4 h-4" />,
                    },
                  ]
                : []),
              {
                id: 'report' as const,
                label: '我来报备',
                icon: <ClipboardCheck className="w-4 h-4" />,
              },
              {
                id: 'transfer' as const,
                label: '票券转账',
                icon: <ArrowLeftRight className="w-4 h-4" />,
              },
              {
                id: 'red_packet' as const,
                label: '发红包',
                icon: <Gift className="w-4 h-4" />,
              },
              {
                id: 'timed_letter' as const,
                label: '定时信',
                icon: <Clock className="w-4 h-4" />,
              },
              {
                id: 'location' as const,
                label: '共享位置',
                icon: <MapPin className="w-4 h-4" />,
              },
              {
                id: 'nudge' as const,
                label: '拍一拍',
                icon: <Hand className="w-4 h-4" />,
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'video_call') {
                    setShowPlusTray(false);
                    onStartCall?.('video');
                  } else if (item.id === 'audio_call') {
                    setShowPlusTray(false);
                    onStartCall?.('audio');
                  } else if (item.id === 'nudge') {
                    void handleNudge();
                  } else {
                    setActiveModal(item.id);
                    setShowPlusTray(false);
                  }
                }}
                className="flex flex-col items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-[#F8F9FB] hover:bg-[#F1F3F6] border border-[#ECEEF2] text-[#6E737D] transition-colors"
              >
                {item.icon}
                <span className="text-[11px] font-medium">{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Persistent User Persona Editor inside WeChat */}
      {showPersonaModal && (
        <div className="absolute inset-0 z-50 bg-black/32 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[320px] rounded-[28px] bg-white border border-[#ECEEF2] p-4 shadow-2xl space-y-3.5 animate-bubble-pop">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-[#464952]">修改我的人设（永久保存）</div>
              <button
                type="button"
                onClick={() => setShowPersonaModal(false)}
                className="p-1 text-[#9CA1AB] hover:text-[#464952]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <AvatarImg
                src={draftPersonaAvatar}
                name={draftPersonaName || '我'}
                sizeClass="w-12 h-12"
                roundedClass="rounded-2xl"
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <input
                  ref={personaFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        setDraftPersonaAvatar(reader.result);
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                />
                <button
                  type="button"
                  onClick={() => personaFileInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-xl bg-[#F5F6F8] hover:bg-[#ECEEF2] border border-[#E5E8EE] text-[11px] font-medium text-[#5E636D] inline-flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" />
                  <span>上传头像图片</span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#8E939D]">我的称呼 / 名字</label>
              <input
                type="text"
                value={draftPersonaName}
                onChange={(e) => setDraftPersonaName(e.target.value)}
                placeholder="输入你希望被称呼的名字…"
                className="w-full h-10 px-3 rounded-xl bg-[#F8F9FB] border border-[#ECEEF2] text-xs text-[#464952] focus:outline-none focus:border-[#B4BBC7]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#8E939D]">人设身份与性格补充</label>
              <textarea
                rows={4}
                value={draftPersonaDesc}
                onChange={(e) => setDraftPersonaDesc(e.target.value)}
                placeholder="描述你的身份、习惯、性格与和他的相处关系…"
                className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] border border-[#ECEEF2] text-xs text-[#464952] leading-relaxed resize-none focus:outline-none focus:border-[#B4BBC7]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPersonaModal(false)}
                className="h-10 rounded-xl bg-[#F5F6F8] hover:bg-[#ECEEF2] text-[#6E737D] text-xs font-medium"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateUserPersona({
                    name: draftPersonaName.trim() || '你',
                    avatar: draftPersonaAvatar,
                    description: draftPersonaDesc.trim(),
                  });
                  setShowPersonaModal(false);
                }}
                className="h-10 rounded-xl bg-[#464952] hover:bg-[#383B43] text-white text-xs font-semibold"
              >
                保存我的人设
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Card Modals */}
      {(activeModal === 'transfer' || activeModal === 'red_packet') && (
        <PaymentTicketModal
          mode={activeModal}
          recipientName={activeCharacter.nickname || activeCharacter.name}
          balance={walletBalance}
          familyCardBound={Boolean(familyCard?.bound)}
          familyCardRemaining={
            familyCard
              ? Math.max(0, familyCard.monthlyLimit - familyCard.monthlySpent)
              : 0
          }
          familyCardOwnerName={activeCharacter.nickname || activeCharacter.name}
          allowFamilyCard={false}
          onTopUpBalance={() => onUpdateBalance(walletBalance + 2000)}
          onClose={() => setActiveModal(null)}
          onConfirm={(payload, usedFamily) => handleSendCard(payload, true, usedFamily)}
        />
      )}

      {checkinAsk && (
        <CheckinAskModal
          recipientName={activeCharacter.nickname || activeCharacter.name}
          reason={checkinAsk.reason}
          onConfirmReport={() => {
            setCheckinAsk(null);
            setActiveModal('report');
          }}
          onDismiss={() => setCheckinAsk(null)}
        />
      )}

      {activeModal === 'report' && (
        <DailyReportModal
          recipientName={activeCharacter.nickname || activeCharacter.name}
          onClose={() => setActiveModal(null)}
          onConfirm={(payload) => handleSendCard(payload, true)}
        />
      )}

      {activeModal === 'timed_letter' && (
        <TimedLetterModal
          onClose={() => setActiveModal(null)}
          onConfirm={(payload) => handleSendCard(payload, true)}
        />
      )}

      {activeModal === 'location' && (
        <LocationShareModal
          onClose={() => setActiveModal(null)}
          onConfirm={(payload) => handleSendCard(payload, true)}
        />
      )}

      {/* Chat Wallpaper Picker Modal */}
      {showWallpaperModal && onUpdateChatWallpaper && (
        <div className="absolute inset-0 z-50 bg-black/32 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[324px] rounded-[28px] bg-white border border-[#ECEEF2] p-4 shadow-2xl space-y-3.5 animate-bubble-pop">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-[#464952]">自由更换聊天背景</div>
              <button
                type="button"
                onClick={() => setShowWallpaperModal(false)}
                className="p-1 text-[#9CA1AB] hover:text-[#464952]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {CHAT_WALLPAPER_PRESETS.map((preset) => {
                const selected = chatWallpaper === preset.value;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onUpdateChatWallpaper(preset.value);
                      setShowWallpaperModal(false);
                    }}
                    className={`rounded-2xl p-1.5 border text-center transition-all ${
                      selected
                        ? 'border-[#464952] bg-[#F3F5F8] ring-1 ring-[#464952]'
                        : 'border-[#ECEEF2] hover:border-[#CFD4DC]'
                    }`}
                  >
                    <div
                      className="w-full aspect-square rounded-xl overflow-hidden border border-black/5 mb-1"
                      style={
                        preset.value
                          ? preset.value.includes('gradient')
                            ? { background: preset.value }
                            : {
                                backgroundImage: `url(${preset.value})`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                              }
                          : { background: '#F8F9FB' }
                      }
                    />
                    <span className="text-[10.5px] font-medium text-[#5E636D] block truncate">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <input
              ref={wallpaperInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const dataUrl = await compressImageFile(file, 720, 0.85);
                if (dataUrl) {
                  onUpdateChatWallpaper(dataUrl);
                  setShowWallpaperModal(false);
                }
              }}
            />

            <button
              type="button"
              onClick={() => wallpaperInputRef.current?.click()}
              className="w-full h-10 rounded-xl bg-[#464952] hover:bg-[#383B43] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>从相册自定义上传壁纸</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
