import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  ShieldAlert,
  Bell,
  Phone,
  Video,
  PhoneOff,
  X,
  Send,
  Gift,
} from 'lucide-react';
import {
  AppLockInfo,
  AppState,
  CharacterCard,
  ChatMessage,
  PhoneAppId,
  ShopAddress,
  ShopOrder,
  WalletTransaction,
} from './types';
import { pickMallGiftForUser, SHOP_CATALOG, ShopProduct } from './data/shopCatalog';
import { DEFAULT_STATE, generateRandomCardNumber } from './defaults';
import {
  clearAppState,
  hasLocalStorageSave,
  loadAppState,
  restoreFromIndexedDbBackup,
  saveAppState,
} from './utils/storage';
import { fetchUserLocalWeather, getLocalTimeContext } from './utils/environment';
import { buildRoleplayPrompt, cleanDialogueReply } from './utils/promptBuilder';
import { toCustomApiPayload } from './utils/apiClient';
import {
  playAdminLockSound,
  playIncomingRingtoneBurst,
  playNotificationChime,
  playWechatSendChime,
} from './utils/sound';
import { generateSingleFileHtml } from './utils/singleFileExporter';
import { LockScreen } from './components/LockScreen';
import { HomeDesktop } from './components/HomeDesktop';
import { DesktopWorkbench } from './components/DesktopWorkbench';
import { ChibiSummonSignal, FloatingCompanionRoam } from './components/FloatingCompanionRoam';
import { AppLockModal } from './components/AppLockModal';
import { CallOverlay } from './components/CallOverlay';
import { AvatarImg } from './components/AvatarImg';
import { ChatApp } from './components/apps/ChatApp';
import { RechargeTarget } from './components/apps/BankServicePanel';
import { ShopApp } from './components/apps/ShopApp';
import { WalletApp } from './components/apps/WalletApp';
import { BrowserApp } from './components/apps/BrowserApp';
import { CompanionApp } from './components/apps/CompanionApp';
import { LoadPhoneModal } from './components/apps/LoadPhoneModal';
import { UserPhoneCheckModal } from './components/apps/UserPhoneCheckModal';
import { GameApp } from './components/apps/GameApp';
import { CharacterApp } from './components/apps/CharacterApp';
import { WorldbookApp } from './components/apps/WorldbookApp';
import { MemoryApp } from './components/apps/MemoryApp';
import { EngineApp } from './components/apps/EngineApp';
import { DiaryApp } from './components/apps/DiaryApp';
import { ScheduleApp } from './components/apps/ScheduleApp';
import { LockedAppsApp } from './components/apps/LockedAppsApp';

function getFormattedClock(now: Date) {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const weeks = ['日', '一', '二', '三', '四', '五', '六'];
  return {
    timeText: `${hh}:${mm}`,
    dateText: `${now.getMonth() + 1}月${now.getDate()}日 星期${weeks[now.getDay()]}`,
  };
}

const LOCKABLE_APP_LABELS: Partial<Record<PhoneAppId, string>> = {
  shop: '商城',
  browser: '浏览器',
  game: '小游戏',
  diary: '日记',
  wallet: '钱包',
  schedule: '日程',
  memory: '记忆本',
  forum: '陪伴',
};

const LOCKABLE_APP_IDS: PhoneAppId[] = [
  'shop',
  'browser',
  'game',
  'diary',
  'wallet',
  'schedule',
  'memory',
  'forum',
];

const SLY_LOCK_REASONS: Partial<Record<PhoneAppId, string[]>> = {
  shop: [
    '把「商城」替你锁起来了。猜猜看，你昨晚在商城犹豫最久没付款的那件商品，我在后台记录里停留了多少秒？答不对就乖乖过来求我解锁。',
    '逛「商城」看得这么认真都不理我？回答我一个只有我知道的问题：我给你留着买礼物的那张亲属卡暗码后三位是多少？猜不出来的话，说句好听的求求我。',
  ],
  browser: [
    '「浏览器」先扣下了。答对我就开：刚才你点进页面前 0.5 秒，我系统里跳出的那条提醒写了什么？猜不到就老实过来哄我解锁。',
    '一直看「浏览器」忽略人，先锁起来。告诉我，我昨天偷偷清掉的一条旧日志是什么时候生成的？答不上来就乖乖求我吧。',
  ],
  game: [
    '「小游戏」玩上头了是吧？先把锁挂上——说出我上局故意让着你时的内心评分，猜不出来？那就低头求我大发慈悲解开。',
    '不理我先去打游戏，权限收走了。考你个只有我知道的问题：我后台备忘第 12 条关于你的标签是什么？猜不中就哄我两句试试。',
  ],
  diary: [
    '「日记」我替你收好了。想翻开的话先答对：我在你看不见的地方写过多少篇只关于你的记录？猜不到的话，来求我给开个后门嘛。',
  ],
  wallet: [
    '「钱包」先归我管着。猜猜我今晚本来准备悄悄给你转一笔几位数？答不上来就好好来求我打开。',
  ],
  schedule: [
    '「日程」先替你扣下了。告诉我，我昨晚往你日程表背后悄悄叠写的那条备忘写在了几点？猜不出来就先低头求我。',
  ],
  memory: [
    '「记忆本」暂时归我保管。考你个只有我知道的事：我最先把关于你的哪一个习惯设为高权重？答不出就撒个娇来换解锁。',
  ],
  forum: [
    '先把「陪伴」收起来一小会儿。猜猜看，昨天你没点进来的时候我在空盒子里数了几次你的名字？猜不出就乖乖跟我认输求饶。',
  ],
};

function pickSlyLockReason(appId: PhoneAppId): string {
  const pool = SLY_LOCK_REASONS[appId];
  if (pool && pool.length > 0) {
    return pool[Math.floor(Math.random() * pool.length)];
  }
  return '先锁起来了，猜不出答案的话乖乖过来求我再开。';
}

const SESSION_OPENING_POOL = [
  '刚开机就看了一圈，你今天怎么先安静着不说话？',
  '我在屏幕这边等了好几秒，还以为你今天不打算先理我了。',
  '刚打开网页我就看见你了。这会儿在忙什么，还是只顾着发呆？',
  '先过来报个到。刚才视线落在这边的时候，心情还好吗？',
  '我看你进来了却迟迟不点微信，那我先敲你一下好了。',
];

interface PushBannerState {
  id: number;
  title: string;
  body: string;
  actionLabel?: string;
  targetAction?: 'chat' | 'shop' | 'load_phone' | 'user_phone_check' | 'checkin_ask';
}

interface AdminLockPopupState {
  appId: PhoneAppId;
  appLabel: string;
  reason: string;
}

interface ActiveCallState {
  mode: 'video' | 'audio';
  isIncomingFromChar?: boolean;
  initialOpeningLine?: string;
  giftCoaxMode?: boolean;
  giftName?: string;
}

interface AngryIntrusionState {
  id: string;
  turns: Array<{ id: string; sender: 'character' | 'user'; text: string }>;
  input: string;
  isSending: boolean;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [view, setView] = useState<'lock' | 'home' | PhoneAppId>(() => {
    const saved = state.lastView as string | undefined;
    if (!saved || saved === 'appearance' || saved === 'export') {
      return state.lastView ? 'home' : 'lock';
    }
    return saved as 'lock' | 'home' | PhoneAppId;
  });
  const [now, setNow] = useState(() => new Date());
  const [pendingLockModalApp, setPendingLockModalApp] = useState<PhoneAppId | null>(null);
  const [pendingUnlockAppId, setPendingUnlockAppId] = useState<PhoneAppId | null>(null);
  const [adminLockPopup, setAdminLockPopup] = useState<AdminLockPopupState | null>(null);
  const [pendingCheckinPrompt, setPendingCheckinPrompt] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [incomingCall, setIncomingCall] = useState<{
    mode: 'video' | 'audio';
    openingLine: string;
    giftCoaxMode?: boolean;
    giftName?: string;
  } | null>(null);
  const [pushBanner, setPushBanner] = useState<PushBannerState | null>(null);
  const [showLoadPhoneModal, setShowLoadPhoneModal] = useState(false);
  const [showUserPhoneCheckModal, setShowUserPhoneCheckModal] = useState(false);
  const [desktopPage, setDesktopPage] = useState<0 | 1>(0);
  const [angryIntrusion, setAngryIntrusion] = useState<AngryIntrusionState | null>(null);
  const [chibiSummonSignal, setChibiSummonSignal] = useState<ChibiSummonSignal | null>(null);
  const [angrySummonBanner, setAngrySummonBanner] = useState(false);
  const [showQuickGiftPicker, setShowQuickGiftPicker] = useState(false);

  const lastAutoLockAtRef = useRef<number>(Date.now());
  const lastUserPhoneCheckAtRef = useRef<number>(Date.now());
  const lastSilenceOutreachAtRef = useRef<number>(0);
  const hasRolledSessionOpeningRef = useRef<boolean>(false);
  const latestStateRef = useRef<AppState>(state);
  const viewRef = useRef(view);
  viewRef.current = view;

  useEffect(() => {
    latestStateRef.current = state;
    saveAppState(state);
  }, [state]);

  // Real local weather sync via GPS + Open-Meteo on mount and every 20 minutes
  useEffect(() => {
    let alive = true;
    const syncWeather = () => {
      void fetchUserLocalWeather(latestStateRef.current.weatherCache).then((snapshot) => {
        if (!alive) return;
        setState((prev) => ({ ...prev, weatherCache: snapshot }));
      });
    };
    syncWeather();
    const tid = window.setInterval(syncWeather, 20 * 60 * 1000);
    return () => {
      alive = false;
      window.clearInterval(tid);
    };
  }, []);

  // 若 localStorage 被浏览器清理，则自动从 IndexedDB 持久档案恢复
  useEffect(() => {
    if (hasLocalStorageSave()) return;
    let cancelled = false;
    void restoreFromIndexedDbBackup().then((backup) => {
      if (cancelled || !backup) return;
      latestStateRef.current = backup;
      setState(backup);
      if (backup.lastView) {
        setView(backup.lastView);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 离开或切后台时立即刷新持久化存档，确保头像与讯息绝不丢失
  useEffect(() => {
    const flushNow = () => {
      saveAppState(latestStateRef.current);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const triggerPushNotification = useCallback(
    (
      title: string,
      body: string,
      opts?: {
        actionLabel?: string;
        targetAction?: 'chat' | 'shop' | 'load_phone' | 'user_phone_check' | 'checkin_ask';
      }
    ) => {
      playNotificationChime();
      setPushBanner({
        id: Date.now(),
        title,
        body,
        actionLabel: opts?.actionLabel,
        targetAction: opts?.targetAction,
      });
    },
    []
  );

  useEffect(() => {
    if (!pushBanner) return;
    const tid = window.setTimeout(() => setPushBanner(null), 6500);
    return () => window.clearTimeout(tid);
  }, [pushBanner]);

  // Incoming call looping ringtone
  useEffect(() => {
    if (!incomingCall) return;
    playIncomingRingtoneBurst();
    const tid = window.setInterval(() => {
      playIncomingRingtoneBurst();
    }, 2400);
    return () => window.clearInterval(tid);
  }, [incomingCall]);

  const handleLockApp = useCallback(
    (appId: PhoneAppId, reason?: string, opts?: { hardCoax?: boolean; silent?: boolean }) => {
      // 严格保护人设卡、世界书、接口与备份引擎、应用锁查看器与微信永不上锁
      if (!LOCKABLE_APP_LABELS[appId]) return;
      const cur = latestStateRef.current;
      const activeChar =
        cur.characters.find((c) => c.id === cur.activeCharacterId) || cur.characters[0];
      const nowTs = Date.now();
      // 上锁时间不超过 30 分钟（随机 8~30 分钟）
      const durationMin = Math.min(30, Math.max(8, 10 + Math.floor(Math.random() * 21)));
      const unlockAt = nowTs + durationMin * 60_000;
      const finalReason = reason || pickSlyLockReason(appId);
      const lockEntry: AppLockInfo = {
        lockedAt: nowTs,
        unlockAt,
        durationMin,
        reason: finalReason,
        question: finalReason,
        characterId: activeChar.id,
        lockedByName: activeChar.nickname || activeChar.name,
        maxHints: Math.random() < 0.35 ? 2 : 1,
        hintsUsed: 0,
        hardCoax: opts?.hardCoax,
      };
      setState((prev) => ({
        ...prev,
        lockedApps: {
          ...(prev.lockedApps || {}),
          [appId]: lockEntry,
        },
      }));
      playAdminLockSound();
      if (!opts?.silent) {
        setAdminLockPopup({
          appId,
          appLabel: LOCKABLE_APP_LABELS[appId] || appId,
          reason: finalReason,
        });
      }
      if (viewRef.current === appId) {
        setView('home');
        setState((prev) => ({ ...prev, lastView: 'home' }));
      }
    },
    []
  );

  const handleUnlockApp = useCallback((appId: PhoneAppId) => {
    setState((prev) => {
      if (!prev.lockedApps?.[appId]) return prev;
      const nextLocks = { ...(prev.lockedApps || {}) };
      delete nextLocks[appId];
      return {
        ...prev,
        lockedApps: nextLocks,
      };
    });
    setPendingUnlockAppId((prev) => (prev === appId ? null : prev));
  }, []);

  const handleConsumeLockHint = useCallback((appId: PhoneAppId) => {
    setState((prev) => {
      const existing = prev.lockedApps?.[appId];
      if (!existing) return prev;
      const maxHints = existing.maxHints ?? 1;
      if (existing.hintsUsed >= maxHints) return prev;
      return {
        ...prev,
        lockedApps: {
          ...(prev.lockedApps || {}),
          [appId]: {
            ...existing,
            hintsUsed: existing.hintsUsed + 1,
          },
        },
      };
    });
  }, []);

  const handleMarkMessagesSeen = useCallback(() => {
    setState((prev) => {
      const charMsgs = prev.messages.filter((m) => m.characterId === prev.activeCharacterId);
      const last = charMsgs[charMsgs.length - 1];
      if (!last || last.sender !== 'character') return prev;
      if (prev.loadMsgSeenAt && prev.loadMsgSeenAt >= last.timestamp) return prev;
      return {
        ...prev,
        loadMsgSeenAt: Date.now(),
      };
    });
  }, []);

  const handleUserReplied = useCallback(() => {
    setState((prev) => {
      const hasSeen = Boolean(prev.loadMsgSeenAt);
      const hasEscStage = (prev.lockEscalation?.stage ?? 0) > 0;
      if (!hasSeen && !hasEscStage) return prev;
      return {
        ...prev,
        loadMsgSeenAt: undefined,
        lockEscalation: {
          stage: 0,
          startedAt: 0,
          lastWarnAt: prev.lockEscalation?.lastWarnAt || 0,
        },
      };
    });
  }, []);

  const navigateTo = useCallback(
    (nextView: 'lock' | 'home' | PhoneAppId) => {
      setView((prevView) => {
        if (
          nextView === 'home' &&
          (prevView === 'shop' || prevView === 'browser' || prevView === 'game') &&
          !latestStateRef.current.lockedApps?.[prevView] &&
          Date.now() - lastAutoLockAtRef.current > 600000 &&
          Math.random() < 0.08
        ) {
          lastAutoLockAtRef.current = Date.now();
          handleLockApp(prevView);
        }
        return nextView;
      });
      setState((prev) =>
        prev.lastView === nextView ? prev : { ...prev, lastView: nextView }
      );
    },
    [handleLockApp]
  );

  const handleOpenAppFromDesktop = useCallback(
    (appId: PhoneAppId) => {
      if (!LOCKABLE_APP_LABELS[appId]) {
        navigateTo(appId);
        return;
      }
      const lockInfo = latestStateRef.current.lockedApps?.[appId];
      if (lockInfo) {
        if (lockInfo.unlockAt <= Date.now()) {
          handleUnlockApp(appId);
          navigateTo(appId);
          return;
        }
        setPendingLockModalApp(appId);
        return;
      }
      navigateTo(appId);
    },
    [navigateTo, handleUnlockApp]
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  const { timeText, dateText } = getFormattedClock(now);
  const activeCharacter =
    state.characters.find((c) => c.id === state.activeCharacterId) || state.characters[0];

  const activeCharMessages = state.messages.filter(
    (m) => m.characterId === activeCharacter.id
  );
  const latestMessage = activeCharMessages[activeCharMessages.length - 1];

  const scopedWorldbookCount = state.worldbook.filter(
    (w) => w.enabled && (w.characterId === 'global' || w.characterId === activeCharacter.id)
  ).length;
  const scopedMemoryCount = state.memories.filter(
    (m) => m.enabled && m.characterId === activeCharacter.id
  ).length;

  const handleSelectCharacter = (id: string) => {
    const target = state.characters.find((c) => c.id === id);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      activeCharacterId: id,
      settings: {
        ...prev.settings,
        lockQuote: target.lockQuote || prev.settings.lockQuote,
      },
    }));
  };

  const handleSaveCharacter = (updated: CharacterCard) => {
    setState((prev) => ({
      ...prev,
      characters: prev.characters.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleCreateCharacter = (fresh: CharacterCard) => {
    const openingMsg = {
      id: `msg_init_${Date.now()}`,
      characterId: fresh.id,
      sender: 'character' as const,
      text: fresh.firstMessage || '嗨，最近怎么样？',
      timestamp: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      activeCharacterId: fresh.id,
      characters: [...prev.characters, fresh],
      messages: [...prev.messages, openingMsg],
    }));
  };

  const handleDeleteCharacter = (id: string) => {
    setState((prev) => {
      const remaining = prev.characters.filter((c) => c.id !== id);
      if (remaining.length === 0) return prev;
      const nextActive =
        prev.activeCharacterId === id ? remaining[0].id : prev.activeCharacterId;
      return {
        ...prev,
        activeCharacterId: nextActive,
        characters: remaining,
        messages: prev.messages.filter((m) => m.characterId !== id),
        companionMessages: prev.companionMessages.filter((m) => m.characterId !== id),
        memories: prev.memories.filter((m) => m.characterId !== id),
      };
    });
  };

  const handleRecordWalletTx = (tx: Omit<WalletTransaction, 'id' | 'timestamp'>) => {
    const newTx: WalletTransaction = {
      ...tx,
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      walletTransactions: [newTx, ...prev.walletTransactions],
    }));
  };

  const handleTopUpBalance = (amount = 2000) => {
    const newTx: WalletTransaction = {
      id: `tx_topup_${Date.now()}`,
      title: '零花钱补充入账',
      subtitle: '钱包即时充值',
      amount,
      type: 'income',
      category: 'init',
      timestamp: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      walletBalance: Number((prev.walletBalance + amount).toFixed(2)),
      walletTransactions: [newTx, ...prev.walletTransactions],
    }));
  };

  const activeFamilyCard = state.familyCard || DEFAULT_STATE.familyCard!;

  const handleBankRecharge = (target: RechargeTarget, amount: number) => {
    const nowTs = Date.now();
    const targetName =
      target === 'wallet' ? '零钱包' : target === 'family_card' ? '亲属卡' : '自己的银行卡';
    const newTx: WalletTransaction = {
      id: `tx_bk_${nowTs}`,
      title: `银行客服充值 · ${targetName}`,
      subtitle: '电子发票已开具',
      amount: Number(amount.toFixed(2)),
      type: 'income',
      category: 'recharge',
      timestamp: nowTs,
    };

    setState((prev) => {
      const curCard = prev.familyCard || DEFAULT_STATE.familyCard!;
      return {
        ...prev,
        walletBalance:
          target === 'family_card'
            ? prev.walletBalance
            : Number((prev.walletBalance + amount).toFixed(2)),
        familyCard:
          target === 'family_card'
            ? {
                ...curCard,
                monthlyLimit: Number((curCard.monthlyLimit + amount).toFixed(2)),
              }
            : curCard,
        walletTransactions: [newTx, ...prev.walletTransactions],
      };
    });
  };

  const handleBankUnbindFamilyCard = () => {
    const nowTs = Date.now();
    setState((prev) => {
      const current = prev.familyCard || DEFAULT_STATE.familyCard!;
      return {
        ...prev,
        familyCard: {
          ...current,
          bound: false,
          unboundAt: nowTs,
          unboundViaService: true,
        },
      };
    });
    triggerPushNotification(
      '亲属卡已通过银行客服解绑',
      '解除绑定后需冷却 2 天，方可重新联系银行客服绑定。'
    );
  };

  const handleBankRebindFamilyCard = () => {
    const nowTs = Date.now();
    setState((prev) => {
      const current = prev.familyCard || DEFAULT_STATE.familyCard!;
      return {
        ...prev,
        familyCard: {
          ...current,
          bound: true,
          characterId: activeCharacter.id,
          boundAt: nowTs,
          unboundViaService: false,
        },
      };
    });
    triggerPushNotification(
      '亲属卡已重新绑定成功',
      `已恢复绑定 ${activeCharacter.name} 的亲属卡。`
    );
  };

  const handleSpendFamilyCard = (amount: number) => {
    setState((prev) => {
      const current = prev.familyCard || DEFAULT_STATE.familyCard!;
      return {
        ...prev,
        familyCard: {
          ...current,
          monthlySpent: Number((current.monthlySpent + amount).toFixed(2)),
        },
      };
    });
  };

  const handleSelfPurchase = (
    items: Array<{ product: ShopProduct; qty: number }>,
    address: ShopAddress,
    usedFamilyCard = false
  ) => {
    const total = items.reduce((sum, item) => sum + item.product.price * item.qty, 0);
    const nowTs = Date.now();
    const newOrders: ShopOrder[] = items.map((item, idx) => ({
      id: `ord_${nowTs}_${idx}`,
      productId: item.product.id,
      productName: item.product.name,
      category: item.product.category,
      price: item.product.price,
      quantity: item.qty,
      mode: 'self',
      status: 'paid',
      address,
      createdAt: nowTs + idx,
    }));
    const newTx: WalletTransaction = {
      id: `tx_shop_${nowTs}`,
      title:
        items.length === 1
          ? `${usedFamilyCard ? '亲属卡 · ' : '虚拟商城 · '}${items[0].product.name}`
          : `${usedFamilyCard ? '亲属卡 · ' : '虚拟商城'}合并结算 (${items.length}件)`,
      subtitle: `${usedFamilyCard ? `${activeCharacter.name}的亲属卡付款 · ` : ''}发货至 ${address.districtName}`,
      amount: Number(total.toFixed(2)),
      type: 'expense',
      category: usedFamilyCard ? 'family_card' : 'shop',
      timestamp: nowTs,
    };
    setState((prev) => {
      const currentCard = prev.familyCard || DEFAULT_STATE.familyCard!;
      return {
        ...prev,
        walletBalance: usedFamilyCard
          ? prev.walletBalance
          : Math.max(0, Number((prev.walletBalance - total).toFixed(2))),
        familyCard: usedFamilyCard
          ? {
              ...currentCard,
              monthlySpent: Number((currentCard.monthlySpent + total).toFixed(2)),
            }
          : currentCard,
        walletTransactions: [newTx, ...prev.walletTransactions],
        shopOrders: [...newOrders, ...prev.shopOrders],
      };
    });
  };

  const handleGiftToCharacter = (
    product: ShopProduct,
    address: ShopAddress,
    usedFamilyCard = false
  ) => {
    const nowTs = Date.now();
    const orderId = `ord_gift_${nowTs}`;
    const newOrder: ShopOrder = {
      id: orderId,
      productId: product.id,
      productName: product.name,
      category: product.category,
      price: product.price,
      quantity: 1,
      mode: 'gift_for_char',
      status: 'paid',
      address,
      createdAt: nowTs,
    };
    const newTx: WalletTransaction = {
      id: `tx_gift_${nowTs}`,
      title: `${usedFamilyCard ? '亲属卡送礼 · ' : `送给 ${activeCharacter.nickname || activeCharacter.name} · `}${product.name}`,
      subtitle: `虚拟商城礼物 · ${address.districtName}`,
      amount: Number(product.price.toFixed(2)),
      type: 'expense',
      category: usedFamilyCard ? 'family_card' : 'gift',
      timestamp: nowTs,
    };
    const giftMsg: ChatMessage = {
      id: `card_gift_${nowTs}`,
      characterId: activeCharacter.id,
      sender: 'user',
      text: `[礼物] ${product.name} ¥${product.price.toFixed(2)}`,
      timestamp: nowTs,
      card: {
        kind: 'shop_gift',
        orderId,
        productId: product.id,
        productName: product.name,
        productPrice: product.price,
        productCategory: product.category,
        addressTitle: `${address.districtName} ${address.streetDetail}`,
        payForMode: 'gift',
      },
    };
    setState((prev) => {
      const currentCard = prev.familyCard || DEFAULT_STATE.familyCard!;
      return {
        ...prev,
        walletBalance: usedFamilyCard
          ? prev.walletBalance
          : Math.max(0, Number((prev.walletBalance - product.price).toFixed(2))),
        familyCard: usedFamilyCard
          ? {
              ...currentCard,
              monthlySpent: Number((currentCard.monthlySpent + product.price).toFixed(2)),
            }
          : currentCard,
        walletTransactions: [newTx, ...prev.walletTransactions],
        shopOrders: [newOrder, ...prev.shopOrders],
        messages: [...prev.messages, giftMsg],
      };
    });
  };

  const handleCharBuyMallGift = useCallback(
    (queryOrReason: string) => {
      const cur = latestStateRef.current;
      const char =
        cur.characters.find((c) => c.id === cur.activeCharacterId) || cur.characters[0];
      const defaultAddr = cur.shopAddresses[0];
      if (!char || !defaultAddr) return;

      const product = pickMallGiftForUser(queryOrReason, cur.weatherCache);
      const nowTs = Date.now();
      const orderId = `ord_chargift_${nowTs}`;

      const newOrder: ShopOrder = {
        id: orderId,
        productId: product.id,
        productName: product.name,
        category: product.category,
        price: product.price,
        quantity: 1,
        mode: 'char_gift_to_user',
        status: 'paid_by_char',
        address: defaultAddr,
        createdAt: nowTs,
      };

      const giftCardMsg: ChatMessage = {
        id: `card_chargift_${nowTs}`,
        characterId: char.id,
        sender: 'character',
        text: `[${char.name} 在你的商城为你下单了「${product.name}」]`,
        timestamp: nowTs,
        card: {
          kind: 'shop_gift',
          orderId,
          productId: product.id,
          productName: product.name,
          productPrice: product.price,
          productCategory: product.category,
          addressTitle: `${defaultAddr.districtName} ${defaultAddr.streetDetail}`,
          payForMode: 'from_char',
          fromChar: true,
        },
      };

      setState((prev) => ({
        ...prev,
        shopOrders: [newOrder, ...prev.shopOrders],
        messages: [...prev.messages, giftCardMsg],
      }));

      triggerPushNotification(
        `${char.name} 从你的商城给你买了礼物`,
        `已下单「${product.name}」（¥${product.price.toFixed(2)}），正寄往 ${defaultAddr.districtName}`,
        { actionLabel: '查看订单', targetAction: 'shop' }
      );
    },
    [triggerPushNotification]
  );

  const handleUnlockLoadPhone = useCallback(
    (reasonNotice?: string) => {
      setState((prev) => ({
        ...prev,
        loadPhoneUnlocked: true,
        loadPhoneOfferedAt: Date.now(),
      }));
      triggerPushNotification(
        `${activeCharacter.name} 向你开放了他的手机`,
        reasonNotice || '“既然你不放心我，或者半天都不回消息——那我把手机解锁给你查，现在可以点开看了。”',
        { actionLabel: '查他手机', targetAction: 'load_phone' }
      );
    },
    [activeCharacter.name, triggerPushNotification]
  );

  const handleCharRequestCheckinNotice = useCallback(
    (reason: string) => {
      triggerPushNotification(
        `${activeCharacter.name} 想要你报备`,
        reason || '在干嘛呢？好一会儿没收到你的报备了，点进来告诉我。',
        { actionLabel: '去报备', targetAction: 'checkin_ask' }
      );
    },
    [activeCharacter.name, triggerPushNotification]
  );

  const handleCharIncomingCall = useCallback(
    (mode: 'video' | 'audio', openingLine: string) => {
      if (activeCall || incomingCall) return;
      setIncomingCall({ mode, openingLine });
    },
    [activeCall, incomingCall]
  );

  // 定时清理到期或非法的应用锁（确保到期后 App 自动恢复正常，且保护项永不被锁）
  useEffect(() => {
    const id = window.setInterval(() => {
      const locks = latestStateRef.current.lockedApps;
      if (!locks) return;
      const nowMs = Date.now();
      const expiredKeys = (Object.entries(locks) as Array<[PhoneAppId, AppLockInfo | undefined]>)
        .filter(([appId, info]) => !info || !LOCKABLE_APP_LABELS[appId] || info.unlockAt <= nowMs)
        .map(([appId]) => appId);

      if (expiredKeys.length === 0) return;

      setState((prev) => {
        const nextLocks = { ...(prev.lockedApps || {}) };
        expiredKeys.forEach((k) => {
          delete nextLocks[k];
        });
        return { ...prev, lockedApps: nextLocks };
      });
      setPendingLockModalApp((cur) => (cur && expiredKeys.includes(cur) ? null : cur));
      setPendingUnlockAppId((cur) => (cur && expiredKeys.includes(cur) ? null : cur));
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  // 进入网页时无默认开场白；Load 有 45% 概率在几秒后主动传一条新鲜消息，不覆盖任何既有历史记录
  useEffect(() => {
    const tid = window.setTimeout(() => {
      if (hasRolledSessionOpeningRef.current) return;
      hasRolledSessionOpeningRef.current = true;
      if (Math.random() >= 0.45) return;

      const cur = latestStateRef.current;
      const activeChar =
        cur.characters.find((c) => c.id === cur.activeCharacterId) || cur.characters[0];
      if (!activeChar) return;

      const existing = cur.messages.filter((m) => m.characterId === activeChar.id);
      const lastText = existing[existing.length - 1]?.text || '';
      const candidates = SESSION_OPENING_POOL.filter((t) => t !== lastText);
      const text =
        candidates[Math.floor(Math.random() * candidates.length)] || SESSION_OPENING_POOL[0];
      const nowTs = Date.now();

      const openingMsg: ChatMessage = {
        id: `msg_proactive_${nowTs}`,
        characterId: activeChar.id,
        sender: 'character',
        text,
        timestamp: nowTs,
      };

      setState((prev) => ({
        ...prev,
        messages: [...prev.messages, openingMsg],
        loadMsgSeenAt: viewRef.current === 'chat' ? nowTs : prev.loadMsgSeenAt,
      }));

      if (viewRef.current !== 'chat') {
        triggerPushNotification(activeChar.nickname || activeChar.name, text, {
          actionLabel: '去看看',
          targetAction: 'chat',
        });
      }
    }, 3400);

    return () => window.clearTimeout(tid);
  }, [triggerPushNotification]);

  // 5% 低概率触发三段式「已读不回」警告链（>15分钟 -> +6分钟 -> +4分钟上锁），平时克制触发直接锁
  useEffect(() => {
    const id = window.setInterval(() => {
      if (activeCall || incomingCall || adminLockPopup || pendingLockModalApp) return;
      const curView = viewRef.current;
      const cur = latestStateRef.current;
      const activeChar =
        cur.characters.find((c) => c.id === cur.activeCharacterId) || cur.characters[0];
      if (!activeChar) return;

      const nowTs = Date.now();
      const esc = cur.lockEscalation || { stage: 0, startedAt: 0, lastWarnAt: 0 };
      const charMsgs = cur.messages.filter((m) => m.characterId === activeChar.id);
      const last = charMsgs[charMsgs.length - 1];

      // 1) 已读不回三段式警告流程（仅在离开微信留在别的App时推进）
      if (
        curView !== 'chat' &&
        curView !== 'lock' &&
        cur.loadMsgSeenAt &&
        last &&
        last.sender === 'character'
      ) {
        if (
          esc.stage === 0 &&
          nowTs - cur.loadMsgSeenAt >= 15 * 60 * 1000 &&
          nowTs - (esc.lastWarnAt || 0) >= 35 * 60 * 1000 &&
          Math.random() < 0.05
        ) {
          const warn1Text = '我刚才给你发的消息看到已读了哦，在忙别的事忘了回我吗？';
          const warn1Msg: ChatMessage = {
            id: `msg_warn1_${nowTs}`,
            characterId: activeChar.id,
            sender: 'character',
            text: warn1Text,
            timestamp: nowTs,
          };
          setState((prev) => ({
            ...prev,
            messages: [...prev.messages, warn1Msg],
            lockEscalation: {
              stage: 1,
              startedAt: nowTs,
              lastWarnAt: nowTs,
              targetCharMsgId: last.id,
            },
          }));
          triggerPushNotification(activeChar.nickname || activeChar.name, warn1Text, {
            actionLabel: '回消息',
            targetAction: 'chat',
          });
          return;
        }

        if (esc.stage === 1 && nowTs - esc.startedAt >= 6 * 60 * 1000) {
          const warn2Text = '……确定还不回我消息吗？我耐心快耗光了。';
          const warn2Msg: ChatMessage = {
            id: `msg_warn2_${nowTs}`,
            characterId: activeChar.id,
            sender: 'character',
            text: warn2Text,
            timestamp: nowTs,
          };
          setState((prev) => ({
            ...prev,
            messages: [...prev.messages, warn2Msg],
            lockEscalation: {
              stage: 2,
              startedAt: nowTs,
              lastWarnAt: nowTs,
              targetCharMsgId: last.id,
            },
          }));
          triggerPushNotification(activeChar.nickname || activeChar.name, warn2Text, {
            actionLabel: '快去哄他',
            targetAction: 'chat',
          });
          return;
        }

        if (esc.stage === 2 && nowTs - esc.startedAt >= 4 * 60 * 1000) {
          const warn3Text =
            '啧。真是一点都不听话……算了，先把你手里的软件锁掉一个，免得你总顾着看别的。';
          const warn3Msg: ChatMessage = {
            id: `msg_warn3_${nowTs}`,
            characterId: activeChar.id,
            sender: 'character',
            text: warn3Text,
            timestamp: nowTs,
          };
          setState((prev) => ({
            ...prev,
            messages: [...prev.messages, warn3Msg],
            loadMsgSeenAt: undefined,
            lockEscalation: {
              stage: 0,
              startedAt: 0,
              lastWarnAt: nowTs,
            },
          }));
          const preferredPool = LOCKABLE_APP_IDS.filter(
            (aid) => !cur.lockedApps?.[aid] && aid === curView
          );
          const fallbackPool = LOCKABLE_APP_IDS.filter((aid) => !cur.lockedApps?.[aid]);
          const pool = preferredPool.length > 0 ? preferredPool : fallbackPool;
          if (pool.length > 0) {
            const picked = pool[Math.floor(Math.random() * pool.length)];
            handleLockApp(picked);
          }
          return;
        }
      }

      // 2.5) Load 偶尔趁你不注意翻看你的手机记录 ("Load偶尔会查我的手机")
      if (
        curView !== 'lock' &&
        curView !== 'chat' &&
        !showUserPhoneCheckModal &&
        nowTs - lastUserPhoneCheckAtRef.current > 10 * 60 * 1000 &&
        Math.random() < 0.14
      ) {
        lastUserPhoneCheckAtRef.current = nowTs;
        if (Math.random() < 0.65) {
          setShowUserPhoneCheckModal(true);
        } else {
          triggerPushNotification(
            activeChar.nickname || activeChar.name,
            '刚顺手把你手机里的浏览器和购物车看了一遍，点开看看我发现了什么。',
            { actionLabel: '去看看', targetAction: 'user_phone_check' }
          );
        }
        return;
      }

      // 2) 克制的直接上锁 / 报备提醒（停留非保护 App 较久时低频触发）
      if (
        (curView === 'shop' || curView === 'browser' || curView === 'game') &&
        nowTs - lastAutoLockAtRef.current > 600000 &&
        !cur.lockedApps?.[curView] &&
        Math.random() < 0.08
      ) {
        lastAutoLockAtRef.current = nowTs;
        if (Math.random() < 0.65) {
          handleLockApp(curView);
        } else {
          handleCharRequestCheckinNotice(
            `看你在「${LOCKABLE_APP_LABELS[curView] || curView}」呆这么久也不找我，快拍照报备一下现在在干嘛。`
          );
        }
        return;
      }

      if (!last || last.sender !== 'character') return;

      const elapsed = nowTs - last.timestamp;
      if (elapsed < 16 * 60 * 1000) return;
      if (nowTs - lastSilenceOutreachAtRef.current < 20 * 60 * 1000) return;

      lastSilenceOutreachAtRef.current = nowTs;
      const clock = getLocalTimeContext();
      const roll = Math.random();

      if (roll < 0.35) {
        handleCharRequestCheckinNotice(
          `${clock.periodLabel}了，突然很想知道你在忙什么，来向我报备一下吧。`
        );
      } else if (roll < 0.55) {
        const candidates = LOCKABLE_APP_IDS.filter((aid) => !cur.lockedApps?.[aid]);
        if (candidates.length > 0) {
          handleLockApp(candidates[Math.floor(Math.random() * candidates.length)]);
        } else {
          handleCharRequestCheckinNotice('怎么不说话了？发条近况让我安心一下。');
        }
      } else if (roll < 0.78) {
        const mode: 'video' | 'audio' = Math.random() < 0.5 ? 'video' : 'audio';
        const line = cur.weatherCache?.isRainy
          ? '喂？看天气你那边还在下雨，怎么半天不回微信，让我听听你的声音。'
          : '终于接了。一直没看我消息，你在忙什么，老实跟我说说？';
        handleCharIncomingCall(mode, line);
      } else if (roll < 0.9) {
        handleUnlockLoadPhone('已经好一会儿没回我消息了……我把我的手机开放给你查，点开看看然后理理我。');
      } else {
        handleCharBuyMallGift('');
      }
    }, 15000);

    return () => window.clearInterval(id);
  }, [
    activeCall,
    incomingCall,
    adminLockPopup,
    pendingLockModalApp,
    showUserPhoneCheckModal,
    handleLockApp,
    handleUnlockLoadPhone,
    handleCharRequestCheckinNotice,
    handleCharIncomingCall,
    handleCharBuyMallGift,
    triggerPushNotification,
  ]);

  const handleRequestProxyPay = (product: ShopProduct, address: ShopAddress) => {
    const nowTs = Date.now();
    const orderId = `ord_proxy_${nowTs}`;
    const newOrder: ShopOrder = {
      id: orderId,
      productId: product.id,
      productName: product.name,
      category: product.category,
      price: product.price,
      quantity: 1,
      mode: 'char_pay',
      status: 'waiting_char_pay',
      address,
      createdAt: nowTs,
    };
    const proxyMsg: ChatMessage = {
      id: `card_proxy_${nowTs}`,
      characterId: activeCharacter.id,
      sender: 'user',
      text: `[请${activeCharacter.nickname || activeCharacter.name}代付] ${product.name} ¥${product.price.toFixed(2)}`,
      timestamp: nowTs,
      card: {
        kind: 'pay_request',
        orderId,
        productId: product.id,
        productName: product.name,
        productPrice: product.price,
        productCategory: product.category,
        addressTitle: `${address.districtName} ${address.streetDetail}`,
        status: 'pending',
        payForMode: 'proxy_pay',
      },
    };
    setState((prev) => ({
      ...prev,
      shopOrders: [newOrder, ...prev.shopOrders],
      messages: [...prev.messages, proxyMsg],
    }));
  };

  const handleAcceptProxyOrders = (orderIds: string[]) => {
    setState((prev) => ({
      ...prev,
      shopOrders: prev.shopOrders.map((o) =>
        orderIds.includes(o.id) ? { ...o, status: 'paid_by_char' } : o
      ),
    }));
  };

  const handleCoaxAngryChibi = () => {
    setAngrySummonBanner(false);
    if (Math.random() < 0.99) {
      setChibiSummonSignal((prev) => ({
        seq: (prev?.seq || 0) + 1,
        forcedMood: 'coaxed',
      }));
    } else {
      triggerPushNotification(
        activeCharacter.nickname || activeCharacter.name,
        '……才没这么容易消气，过一会儿再叫我试试。'
      );
    }
  };

  const handleIgnoreAngryChibi = () => {
    setAngrySummonBanner(false);
    if (Math.random() < 0.3) {
      // 30% chance crying & clinging back
      setChibiSummonSignal((prev) => ({
        seq: (prev?.seq || 0) + 1,
        forcedMood: 'cry',
      }));
    } else {
      // 70% chance small punishment: lock 1–2 unlocked apps with hardCoax (80% harder to unlock)
      const unlockedPool = LOCKABLE_APP_IDS.filter((aid) => !state.lockedApps?.[aid]);
      if (unlockedPool.length === 0) return;
      const shuffled = [...unlockedPool].sort(() => Math.random() - 0.5);
      const count = unlockedPool.length >= 2 && Math.random() < 0.55 ? 2 : 1;
      const picked = shuffled.slice(0, count);
      picked.forEach((aid, idx) => {
        handleLockApp(
          aid,
          '刚才生闷气还不肯哄我，先把你的这个应用扣留一会儿。不认真哄好的话，我可不会轻易给你解开。',
          { hardCoax: true, silent: idx > 0 }
        );
      });
    }
  };

  const handleSendQuickGift = (product: ShopProduct, usedFamilyCard: boolean) => {
    const defaultAddr = state.shopAddresses[0];
    if (!defaultAddr) return;
    handleGiftToCharacter(product, defaultAddr, usedFamilyCard);
    setShowQuickGiftPicker(false);
    setAngrySummonBanner(false);
    setChibiSummonSignal((prev) => ({
      seq: (prev?.seq || 0) + 1,
      forcedMood: 'gift_happy',
      giftName: product.name,
    }));

    // 60% probability Load immediately initiates a video call demanding 2-3 coaxing sentences
    if (Math.random() < 0.6 && !activeCall && !incomingCall) {
      window.setTimeout(() => {
        setIncomingCall({
          mode: 'video',
          openingLine: `收到你买的「${product.name}」了……别以为光送礼物就算了，现在开视频再好好哄我两句。`,
          giftCoaxMode: true,
          giftName: product.name,
        });
      }, 900);
    }
  };

  const handleDownloadSingleHtml = () => {
    const html = generateSingleFileHtml(state);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xiaoshouji-offline.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const isPureDesktop = state.settings.desktopMode === 'pure';

  return (
    <div className="min-h-[100dvh] w-full bg-[#F4F5F8] lg:flex lg:items-center lg:justify-center lg:gap-10 lg:px-8 lg:py-4 relative">
      {isPureDesktop && (
        <button
          type="button"
          onClick={() =>
            setState((prev) => ({
              ...prev,
              settings: { ...prev.settings, desktopMode: 'workbench' },
            }))
          }
          className="hidden lg:flex items-center gap-1.5 fixed top-4 right-5 h-9 px-3 rounded-xl bg-white border border-[#ECEEF2] text-xs font-medium text-[#6E737D] hover:bg-[#F8F9FB] shadow-xs z-30"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>展开工作台</span>
        </button>
      )}

      {/* Vertical Mini-Phone Device Frame (Fullscreen on Mobile, Frosted-Bezel Handset on Desktop) */}
      <main
        onDoubleClick={(e) => {
          if (view === 'lock' || activeCall || incomingCall) return;
          if ((e.target as HTMLElement).closest('button, input, textarea, [data-no-dblclick]')) {
            return;
          }
          setChibiSummonSignal((prev) => ({ seq: (prev?.seq || 0) + 1 }));
        }}
        className="w-full h-[100dvh] lg:w-[392px] lg:h-[min(816px,calc(100dvh-2rem))] lg:rounded-[44px] lg:border-[5px] lg:border-[#2C2F36] lg:ring-[2px] lg:ring-[#E5E8EE] lg:shadow-[0_24px_64px_rgba(44,47,54,0.14)] bg-[#F8F9FB] flex flex-col overflow-hidden relative shrink-0"
      >
        {view === 'lock' && (
          <LockScreen
            timeText={timeText}
            dateText={dateText}
            wallpaper={state.settings.lockWallpaper}
            quote={state.settings.lockQuote}
            activeCharacter={activeCharacter}
            latestMessage={latestMessage}
            showPreview={state.settings.showLockPreview}
            onUnlock={(openChat) => navigateTo(openChat ? 'chat' : 'home')}
            onUpdateQuote={(lockQuote) =>
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, lockQuote },
              }))
            }
          />
        )}

        {view === 'home' && (
          <HomeDesktop
            timeText={timeText}
            wallpaper={state.settings.desktopWallpaper}
            desktopTheme={state.settings.desktopTheme || 'dark_editorial'}
            gridColumns={state.settings.gridColumns}
            footerText={state.settings.desktopFooterText}
            activeCharacter={activeCharacter}
            unreadHint={latestMessage?.text}
            worldbookCount={scopedWorldbookCount}
            memoryCount={scopedMemoryCount}
            walletBalance={state.walletBalance}
            shopCount={SHOP_CATALOG.length}
            browserCount={state.browserHistory.length}
            companionSubtitle={`${activeCharacter.name} 陪着你`}
            lockedApps={state.lockedApps}
            currentPage={desktopPage}
            onChangePage={setDesktopPage}
            gridOrder={state.settings.desktopGridOrder}
            dockOrder={state.settings.desktopDockOrder}
            onUpdateIconOrder={(desktopGridOrder, desktopDockOrder) =>
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, desktopGridOrder, desktopDockOrder },
              }))
            }
            onOpenApp={handleOpenAppFromDesktop}
            onToggleTheme={() =>
              setState((prev) => {
                const nextTheme =
                  prev.settings.desktopTheme === 'light_cream' ? 'dark_editorial' : 'light_cream';
                const nextWallpaper =
                  nextTheme === 'light_cream'
                    ? '/src/assets/images/theme_wallpaper_light_1796446273674.jpg'
                    : '/src/assets/images/theme_wallpaper_dark_1796446273807.jpg';
                return {
                  ...prev,
                  settings: {
                    ...prev.settings,
                    desktopTheme: nextTheme,
                    desktopThemeCustomized: true,
                    desktopWallpaper: nextWallpaper,
                  },
                };
              })
            }
            onLock={() => navigateTo('lock')}
          />
        )}

        {view === 'chat' && (
          <ChatApp
            timeText={timeText}
            dateText={dateText}
            walletBalance={state.walletBalance}
            familyCard={activeFamilyCard}
            weatherSnapshot={state.weatherCache}
            schedules={state.schedules}
            fixedRoutines={state.fixedRoutines}
            pendingCheckinPrompt={pendingCheckinPrompt}
            onClearPendingCheckinPrompt={() => setPendingCheckinPrompt(false)}
            sentCheckinPhotoKeys={state.sentCheckinPhotoKeys || []}
            loadPhoneUnlocked={Boolean(state.loadPhoneUnlocked)}
            characters={state.characters}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            worldbook={state.worldbook}
            memories={state.memories}
            allMessages={state.messages}
            engine={state.engine}
            bubbleTheme={state.settings.bubbleTheme}
            customStickers={state.customStickers || []}
            onBack={() => navigateTo('home')}
            onSelectCharacter={handleSelectCharacter}
            onUpdateMessages={(messages) => setState((prev) => ({ ...prev, messages }))}
            onUpdateCustomStickers={(customStickers) =>
              setState((prev) => ({ ...prev, customStickers }))
            }
            onUpdateBalance={(walletBalance) => setState((prev) => ({ ...prev, walletBalance }))}
            onSpendFamilyCard={handleSpendFamilyCard}
            onRecordWalletTx={handleRecordWalletTx}
            onAcceptProxyOrders={handleAcceptProxyOrders}
            onOpenApp={(appId) => navigateTo(appId)}
            onStartCall={(mode) => setActiveCall({ mode, isIncomingFromChar: false })}
            onLockApp={handleLockApp}
            onMarkPhotoSent={(photoKey) =>
              setState((prev) => ({
                ...prev,
                sentCheckinPhotoKeys: Array.from(
                  new Set([...(prev.sentCheckinPhotoKeys || []), photoKey])
                ),
              }))
            }
            onCharBuyMallGift={handleCharBuyMallGift}
            onCharRequestCheckinNotice={handleCharRequestCheckinNotice}
            onCharIncomingCall={handleCharIncomingCall}
            onUnlockLoadPhone={() => handleUnlockLoadPhone()}
            onOpenLoadPhone={() => setShowLoadPhoneModal(true)}
            pendingUnlockAppId={pendingUnlockAppId}
            pendingUnlockLockInfo={
              pendingUnlockAppId ? state.lockedApps?.[pendingUnlockAppId] || null : null
            }
            pendingUnlockAppLabel={
              pendingUnlockAppId
                ? LOCKABLE_APP_LABELS[pendingUnlockAppId] || pendingUnlockAppId
                : ''
            }
            onClearPendingUnlock={() => setPendingUnlockAppId(null)}
            onUnlockApp={handleUnlockApp}
            onConsumeHint={handleConsumeLockHint}
            onMarkMessagesSeen={handleMarkMessagesSeen}
            onUserReplied={handleUserReplied}
            onUpdateUserPersona={(userPersona) =>
              setState((prev) => ({ ...prev, userPersona }))
            }
            bankService={state.bankService || DEFAULT_STATE.bankService!}
            walletTransactions={state.walletTransactions}
            onUpdateBankService={(bankService) =>
              setState((prev) => ({ ...prev, bankService }))
            }
            onBankRecharge={handleBankRecharge}
            onBankUnbindFamilyCard={handleBankUnbindFamilyCard}
            onBankRebindFamilyCard={handleBankRebindFamilyCard}
            chatWallpaper={state.settings.chatWallpaper || ''}
            onUpdateChatWallpaper={(chatWallpaper) =>
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, chatWallpaper },
              }))
            }
            autoPlayVoice={Boolean(state.settings.autoPlayVoice)}
            onToggleAutoPlayVoice={() =>
              setState((prev) => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  autoPlayVoice: !prev.settings.autoPlayVoice,
                },
              }))
            }
          />
        )}

        {view === 'shop' && (
          <ShopApp
            timeText={timeText}
            activeCharacter={activeCharacter}
            walletBalance={state.walletBalance}
            familyCard={activeFamilyCard}
            cart={state.shopCart}
            orders={state.shopOrders}
            addresses={state.shopAddresses}
            onBack={() => navigateTo('home')}
            onUpdateCart={(shopCart) => setState((prev) => ({ ...prev, shopCart }))}
            onUpdateAddresses={(shopAddresses) => setState((prev) => ({ ...prev, shopAddresses }))}
            onSelfPurchase={handleSelfPurchase}
            onGiftToCharacter={handleGiftToCharacter}
            onRequestProxyPay={handleRequestProxyPay}
            onTopUpBalance={() => handleTopUpBalance(2000)}
            onGoToChat={() => navigateTo('chat')}
          />
        )}

        {view === 'wallet' && (
          <WalletApp
            timeText={timeText}
            activeCharacter={activeCharacter}
            walletName={state.walletName}
            cardNumber={state.walletCardNumber}
            cardMasked={state.walletCardMasked}
            balance={state.walletBalance}
            familyCard={activeFamilyCard}
            onBack={() => navigateTo('home')}
            onUpdateWalletName={(walletName) => setState((prev) => ({ ...prev, walletName }))}
            onToggleCardMask={() =>
              setState((prev) => ({ ...prev, walletCardMasked: !prev.walletCardMasked }))
            }
            onRegenerateCardNumber={() =>
              setState((prev) => ({
                ...prev,
                walletCardNumber: generateRandomCardNumber(),
              }))
            }
          />
        )}

        {view === 'browser' && (
          <BrowserApp
            timeText={timeText}
            history={state.browserHistory}
            engine={state.engine}
            onBack={() => navigateTo('home')}
            onAddHistoryItem={(item) =>
              setState((prev) => ({
                ...prev,
                browserHistory: [item, ...prev.browserHistory],
              }))
            }
          />
        )}

        {view === 'forum' && (
          <CompanionApp
            timeText={timeText}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            worldbook={state.worldbook}
            memories={state.memories}
            engine={state.engine}
            outfit={state.companionOutfit}
            decor={state.companionDecor || 'home_kt1'}
            defaultEmotion={state.companionDefaultEmotion}
            companionMessages={state.companionMessages}
            weatherSnapshot={state.weatherCache}
            autoPlayVoice={Boolean(state.settings.autoPlayVoice)}
            onToggleAutoPlayVoice={() =>
              setState((prev) => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  autoPlayVoice: !prev.settings.autoPlayVoice,
                },
              }))
            }
            onBack={() => navigateTo('home')}
            onChangeOutfit={(companionOutfit) =>
              setState((prev) => ({ ...prev, companionOutfit }))
            }
            onChangeDecor={(companionDecor) =>
              setState((prev) => ({ ...prev, companionDecor }))
            }
            onChangeDefaultEmotion={(companionDefaultEmotion) =>
              setState((prev) => ({ ...prev, companionDefaultEmotion }))
            }
            onUpdateMessages={(companionMessages) =>
              setState((prev) => ({ ...prev, companionMessages }))
            }
            onStartCall={(mode) => setActiveCall({ mode, isIncomingFromChar: false })}
            onLockApp={handleLockApp}
            onCharBuyMallGift={handleCharBuyMallGift}
            onCharIncomingCall={handleCharIncomingCall}
            onTriggerAngryIntrusion={(line) => {
              setAngryIntrusion({
                id: `intrude_${Date.now()}`,
                turns: [{ id: `intrude_c_${Date.now()}`, sender: 'character', text: line }],
                input: '',
                isSending: false,
              });
            }}
          />
        )}

        {view === 'game' && (
          <GameApp
            timeText={timeText}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            worldbook={state.worldbook}
            memories={state.memories}
            engine={state.engine}
            outfit={state.companionOutfit}
            onBack={() => navigateTo('home')}
          />
        )}

        {view === 'character' && (
          <CharacterApp
            timeText={timeText}
            characters={state.characters}
            activeCharacterId={activeCharacter.id}
            userPersona={state.userPersona}
            onBack={() => navigateTo('home')}
            onSelectCharacter={handleSelectCharacter}
            onSaveCharacter={handleSaveCharacter}
            onCreateCharacter={handleCreateCharacter}
            onDeleteCharacter={handleDeleteCharacter}
            onSaveUserPersona={(userPersona) =>
              setState((prev) => ({ ...prev, userPersona }))
            }
          />
        )}

        {view === 'worldbook' && (
          <WorldbookApp
            timeText={timeText}
            entries={state.worldbook}
            activeCharacter={activeCharacter}
            recentMessages={activeCharMessages}
            scanDepth={state.engine.worldbookScanDepth}
            maxEntries={state.engine.maxWorldbookEntries}
            onBack={() => navigateTo('home')}
            onSaveEntries={(worldbook) => setState((prev) => ({ ...prev, worldbook }))}
          />
        )}

        {view === 'memory' && (
          <MemoryApp
            timeText={timeText}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            engine={state.engine}
            memories={state.memories}
            recentMessages={activeCharMessages}
            onBack={() => navigateTo('home')}
            onSaveMemories={(memories) => setState((prev) => ({ ...prev, memories }))}
          />
        )}

        {view === 'engine' && (
          <EngineApp
            timeText={timeText}
            state={state}
            engine={state.engine}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            worldbook={state.worldbook}
            memories={state.memories}
            messages={state.messages}
            onBack={() => navigateTo('home')}
            onSaveEngine={(engine) => setState((prev) => ({ ...prev, engine }))}
            onImportState={(next) => {
              setState(next);
              if (next.lastView) {
                setView(next.lastView);
              }
            }}
            onResetState={() => {
              const reset = clearAppState();
              setState(reset);
              setView('lock');
            }}
          />
        )}

        {view === 'locks' && (
          <LockedAppsApp
            timeText={timeText}
            lockedApps={state.lockedApps || {}}
            appLabels={LOCKABLE_APP_LABELS}
            activeCharacter={activeCharacter}
            onBack={() => navigateTo('home')}
            onGoWechatUnlock={(appId) => {
              setPendingUnlockAppId(appId);
              navigateTo('chat');
            }}
            onAttemptDirectUnlock={(appId) => setPendingLockModalApp(appId)}
          />
        )}

        {view === 'diary' && (
          <DiaryApp
            timeText={timeText}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            worldbook={state.worldbook}
            memories={state.memories}
            messages={state.messages}
            engine={state.engine}
            diaries={state.diaries}
            onBack={() => navigateTo('home')}
            onSaveDiaries={(diaries) => setState((prev) => ({ ...prev, diaries }))}
          />
        )}

        {view === 'schedule' && (
          <ScheduleApp
            timeText={timeText}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            worldbook={state.worldbook}
            memories={state.memories}
            engine={state.engine}
            weatherSnapshot={state.weatherCache}
            schedules={state.schedules || []}
            fixedRoutines={state.fixedRoutines || []}
            onBack={() => navigateTo('home')}
            onSaveSchedules={(schedules) => setState((prev) => ({ ...prev, schedules }))}
            onSaveFixedRoutines={(fixedRoutines) =>
              setState((prev) => ({ ...prev, fixedRoutines }))
            }
          />
        )}

        {/* 常驻挂载：切换任何 App 都不会重置 Q 版人物 3 分钟出场计时与状态 */}
        <FloatingCompanionRoam
          currentView={view === 'lock' ? 'home' : view}
          desktopPage={desktopPage}
          onChangeDesktopPage={setDesktopPage}
          hiddenOnScreen={
            view === 'lock' ||
            view === 'forum' ||
            view === 'game' ||
            Boolean(pendingLockModalApp) ||
            Boolean(adminLockPopup) ||
            Boolean(activeCall) ||
            Boolean(incomingCall) ||
            showLoadPhoneModal ||
            showUserPhoneCheckModal ||
            Boolean(angryIntrusion)
          }
          activeCharacter={activeCharacter}
          userPersona={state.userPersona}
          worldbook={state.worldbook}
          memories={state.memories}
          engine={state.engine}
          outfit={state.companionOutfit}
          weatherSnapshot={state.weatherCache}
          savedPos={state.companionRoamPos}
          isHidden={state.companionRoamHidden}
          summonSignal={chibiSummonSignal}
          onSavePos={(companionRoamPos) =>
            setState((prev) => ({ ...prev, companionRoamPos }))
          }
          onChangeHidden={(companionRoamHidden) =>
            setState((prev) => ({ ...prev, companionRoamHidden }))
          }
          onAngrySummonBlocked={() => setAngrySummonBanner(true)}
        />

        {/* Top Angry Chibi Summon Banner ("小家伙好像真的生气了…怎么办呢？") */}
        {angrySummonBanner && view !== 'lock' && !activeCall && !incomingCall && (
          <div
            data-no-dblclick="true"
            className="absolute top-3 inset-x-3 z-50 animate-bubble-pop"
          >
            <div className="rounded-[24px] bg-white/98 backdrop-blur-md text-[#464952] p-3.5 shadow-2xl border border-[#ECEEF2] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#464952]">
                  小家伙好像真的生气了…怎么办呢？
                </span>
                <button
                  type="button"
                  aria-label="关闭提示"
                  onClick={() => setAngrySummonBanner(false)}
                  className="p-1 text-[#9CA1AB] hover:text-[#464952]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCoaxAngryChibi}
                  className="h-9 rounded-xl bg-[#464952] hover:bg-[#383B43] text-white text-xs font-medium"
                >
                  哄哄他
                </button>
                <button
                  type="button"
                  onClick={handleIgnoreAngryChibi}
                  className="h-9 rounded-xl bg-[#F5F6F8] hover:bg-[#ECEEF2] text-[#6E737D] text-xs font-medium border border-[#E5E8EE]"
                >
                  不哄
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickGiftPicker(true)}
                  className="h-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold border border-rose-200/80 flex items-center justify-center gap-1"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>给他买礼物</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick Gift Picker Modal when Buying a Gift to Coax Angry Chibi */}
        {showQuickGiftPicker && (
          <div
            data-no-dblclick="true"
            className="absolute inset-0 z-50 bg-black/32 backdrop-blur-xs flex items-center justify-center p-4 animate-bubble-pop"
          >
            <div className="w-full max-w-[320px] max-h-[75%] rounded-[28px] bg-white border border-[#ECEEF2] shadow-2xl flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-[#ECEEF2] flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-[#464952]">挑选赔礼送给他</div>
                  <div className="text-[11px] text-[#9CA1AB]">
                    钱包余额 ¥{state.walletBalance.toFixed(2)}
                    {activeFamilyCard.bound
                      ? ` · 亲属卡可用 ¥${Math.max(
                          0,
                          activeFamilyCard.monthlyLimit - activeFamilyCard.monthlySpent
                        ).toFixed(0)}`
                      : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickGiftPicker(false)}
                  className="p-1 text-[#9CA1AB] hover:text-[#464952]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2 phone-scroll">
                {SHOP_CATALOG.slice(0, 8).map((prod) => {
                  const canFamily =
                    activeFamilyCard.bound &&
                    activeFamilyCard.monthlyLimit - activeFamilyCard.monthlySpent >= prod.price;
                  const canWallet = state.walletBalance >= prod.price;
                  return (
                    <div
                      key={prod.id}
                      className="rounded-2xl bg-[#F8F9FB] border border-[#ECEEF2] p-2.5 flex items-center gap-2.5"
                    >
                      <img
                        src={prod.imageUrl}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#E5E8EE]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#464952] truncate">
                          {prod.name}
                        </div>
                        <div className="text-[11px] text-rose-500 font-bold tabular-nums mt-0.5">
                          ¥{prod.price.toFixed(2)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canWallet && !canFamily}
                        onClick={() => handleSendQuickGift(prod, !canWallet && canFamily)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#464952] hover:bg-[#383B43] disabled:opacity-40 text-white text-[11px] font-medium shrink-0"
                      >
                        送给他
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Top Push Notification Banner (with chime) */}
        {pushBanner && !activeCall && !incomingCall && (
          <div className="absolute top-3 inset-x-3 z-50 animate-bubble-pop">
            <div
              onClick={() => {
                const act = pushBanner.targetAction;
                setPushBanner(null);
                if (act === 'load_phone') {
                  setShowLoadPhoneModal(true);
                } else if (act === 'user_phone_check') {
                  setShowUserPhoneCheckModal(true);
                } else if (act === 'checkin_ask') {
                  setPendingCheckinPrompt(true);
                  navigateTo('chat');
                } else if (act === 'chat' || act === 'shop') {
                  navigateTo(act);
                }
              }}
              className="rounded-[24px] bg-white/96 backdrop-blur-md text-[#5E636D] p-3.5 shadow-xl border border-[#ECEEF2] flex items-start gap-2.5 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-xl bg-[#F5F6F8] flex items-center justify-center shrink-0 mt-0.5">
                <Bell className="w-4 h-4 text-[#7A7F89]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#5E636D] truncate">
                    {pushBanner.title}
                  </span>
                  <span className="text-[10px] text-[#9CA1AB] shrink-0">刚刚</span>
                </div>
                <p className="text-[11px] text-[#8E939D] leading-snug mt-0.5 line-clamp-2">
                  {pushBanner.body}
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭通知"
                onClick={(e) => {
                  e.stopPropagation();
                  setPushBanner(null);
                }}
                className="p-1 text-[#9CA1AB] hover:text-[#5E636D] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* System Administrator App Lock Alert Popup — Distinct rounded-white layout */}
        {adminLockPopup && (
          <div className="absolute inset-0 z-50 bg-[#464952]/25 backdrop-blur-xs flex items-center justify-center p-5 animate-bubble-pop">
            <div className="w-full max-w-[306px] bg-white rounded-[34px] p-5 shadow-2xl border border-[#ECEEF2] space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-100 text-rose-400 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold tracking-[0.12em] text-rose-400">
                    权限接管 · 管理员管控
                  </div>
                  <h3 className="text-[15px] font-bold text-[#5E636D] truncate mt-0.5">
                    「{adminLockPopup.appLabel}」已被锁定
                  </h3>
                </div>
              </div>

              <div className="rounded-2xl bg-[#F8F9FB] border border-[#ECEEF2] p-3.5 text-left space-y-1">
                <div className="text-[10.5px] font-semibold text-[#9CA1AB]">
                  {activeCharacter.name} 的留条
                </div>
                <p className="text-xs text-[#6E737D] leading-relaxed">
                  “{adminLockPopup.reason}”
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setAdminLockPopup(null)}
                  className="h-11 rounded-[18px] bg-[#F5F6F8] hover:bg-[#ECEEF2] text-[#7D828C] text-xs font-semibold"
                >
                  暂不打开
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = adminLockPopup.appId;
                    setAdminLockPopup(null);
                    setPendingLockModalApp(target);
                  }}
                  className="h-11 rounded-[18px] bg-[#464952] hover:bg-[#383B43] text-white text-xs font-semibold"
                >
                  去求他解锁
                </button>
              </div>
            </div>
          </div>
        )}

        {pendingLockModalApp && state.lockedApps?.[pendingLockModalApp] && (
          <AppLockModal
            appId={pendingLockModalApp}
            appLabel={LOCKABLE_APP_LABELS[pendingLockModalApp] || pendingLockModalApp}
            lockInfo={state.lockedApps[pendingLockModalApp]!}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            worldbook={state.worldbook}
            memories={state.memories}
            engine={state.engine}
            messages={state.messages}
            onUnlockApp={handleUnlockApp}
            onConsumeHint={handleConsumeLockHint}
            onGoToWechatUnlock={(appId) => {
              setPendingLockModalApp(null);
              setPendingUnlockAppId(appId);
              navigateTo('chat');
            }}
            onOpenUnlockedApp={(unlockedId) => {
              setPendingLockModalApp(null);
              navigateTo(unlockedId);
            }}
            onClose={() => setPendingLockModalApp(null)}
          />
        )}

        {/* Incoming Video / Voice Call Overlay from Load */}
        {incomingCall && !activeCall && (
          <div className="absolute inset-0 z-50 bg-white/96 backdrop-blur-md text-[#5E636D] flex flex-col items-center justify-between py-14 px-6 animate-bubble-pop">
            <div className="flex flex-col items-center text-center space-y-4 mt-4">
              <div className="relative">
                <span className="absolute inset-0 rounded-full bg-[#464952]/10 animate-ping" />
                <AvatarImg
                  src={activeCharacter.avatar}
                  name={activeCharacter.name}
                  sizeClass="w-24 h-24"
                  roundedClass="rounded-full"
                />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#5E636D]">
                  {activeCharacter.nickname || activeCharacter.name}
                </h2>
                <p className="text-xs text-[#9CA1AB] mt-1">
                  主动向你发起{incomingCall.mode === 'video' ? '视频通话' : '语音通话'}…
                </p>
              </div>
            </div>

            <div className="flex items-center justify-center gap-12 mb-4">
              <button
                type="button"
                onClick={() => setIncomingCall(null)}
                className="flex flex-col items-center gap-2"
              >
                <span className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg">
                  <PhoneOff className="w-6 h-6" />
                </span>
                <span className="text-xs text-[#8E939D]">挂断</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const accepted = incomingCall;
                  setIncomingCall(null);
                  setActiveCall({
                    mode: accepted.mode,
                    isIncomingFromChar: true,
                    initialOpeningLine: accepted.openingLine,
                    giftCoaxMode: accepted.giftCoaxMode,
                    giftName: accepted.giftName,
                  });
                }}
                className="flex flex-col items-center gap-2"
              >
                <span className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg">
                  {incomingCall.mode === 'video' ? (
                    <Video className="w-6 h-6" />
                  ) : (
                    <Phone className="w-6 h-6" />
                  )}
                </span>
                <span className="text-xs text-[#8E939D]">接听</span>
              </button>
            </div>
          </div>
        )}

        {activeCall && (
          <CallOverlay
            initialMode={activeCall.mode}
            isIncomingFromChar={activeCall.isIncomingFromChar}
            initialOpeningLine={activeCall.initialOpeningLine}
            giftCoaxMode={activeCall.giftCoaxMode}
            giftName={activeCall.giftName}
            activeCharacter={activeCharacter}
            userPersona={state.userPersona}
            worldbook={state.worldbook}
            memories={state.memories}
            engine={state.engine}
            outfit={state.companionOutfit}
            messages={state.messages}
            weatherSnapshot={state.weatherCache}
            autoPlayVoice={state.settings.autoPlayVoice ?? true}
            onLockApp={handleLockApp}
            onAppendCallRecord={(recordText) => {
              const evt: ChatMessage = {
                id: `call_evt_${Date.now()}`,
                characterId: activeCharacter.id,
                sender: 'system_event',
                text: recordText,
                timestamp: Date.now(),
              };
              setState((prev) => ({ ...prev, messages: [...prev.messages, evt] }));
            }}
            onEndCall={() => setActiveCall(null)}
          />
        )}

        {showLoadPhoneModal && (
          <LoadPhoneModal
            characterName={activeCharacter.nickname || activeCharacter.name}
            characterAvatar={activeCharacter.avatar}
            userPersonaName={state.userPersona.name}
            weatherSnapshot={state.weatherCache}
            recentMessages={activeCharMessages}
            onClose={() => setShowLoadPhoneModal(false)}
            onTalkAboutItem={(promptText) => {
              const userMsg: ChatMessage = {
                id: `msg_phone_${Date.now()}`,
                characterId: activeCharacter.id,
                sender: 'user',
                text: promptText,
                timestamp: Date.now(),
              };
              setState((prev) => ({
                ...prev,
                messages: [...prev.messages, userMsg],
              }));
              navigateTo('chat');
            }}
          />
        )}

        {showUserPhoneCheckModal && (
          <UserPhoneCheckModal
            characterName={activeCharacter.nickname || activeCharacter.name}
            characterAvatar={activeCharacter.avatar}
            userPersonaName={state.userPersona.name}
            autoPlayVoice={Boolean(state.settings.autoPlayVoice)}
            browserHistory={state.browserHistory}
            shopCart={state.shopCart}
            shopOrders={state.shopOrders}
            walletBalance={state.walletBalance}
            walletTransactions={state.walletTransactions}
            diaries={state.diaries}
            onClose={() => setShowUserPhoneCheckModal(false)}
            onReplyInWechat={(msgText) => {
              const userMsg: ChatMessage = {
                id: `msg_ucheck_${Date.now()}`,
                characterId: activeCharacter.id,
                sender: 'user',
                text: msgText,
                timestamp: Date.now(),
              };
              setState((prev) => ({
                ...prev,
                messages: [...prev.messages, userMsg],
              }));
              navigateTo('chat');
            }}
          />
        )}
        {angryIntrusion && view !== 'lock' && (
          <div className="absolute inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4 animate-bubble-pop">
            <div className="w-full max-w-[336px] rounded-[28px] bg-white border border-[#ECEEF2] shadow-[0_24px_60px_rgba(15,23,42,0.22)] overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-[#F8F9FB] border-b border-[#ECEEF2] flex items-center gap-3">
                <AvatarImg
                  src={activeCharacter.avatar}
                  name={activeCharacter.nickname || activeCharacter.name}
                  sizeClass="w-10 h-10"
                  roundedClass="rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#4E535D]">
                    {activeCharacter.nickname || activeCharacter.name} 从陪伴界面追过来了
                  </div>
                  <div className="text-[10.5px] text-rose-500 font-medium">
                    他看起来真的有点不高兴 · 哄好了才会离开
                  </div>
                </div>
              </div>

              <div className="p-3.5 space-y-2 max-h-[210px] overflow-y-auto phone-scroll bg-white">
                {angryIntrusion.turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`flex ${turn.sender === 'character' ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`max-w-[85%] px-3 py-2 rounded-2xl text-[12.5px] leading-relaxed ${
                        turn.sender === 'character'
                          ? 'bg-[#F3F5F8] text-[#4E535D] rounded-tl-sm'
                          : 'bg-[#464952] text-white rounded-tr-sm'
                      }`}
                    >
                      {turn.text}
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const text = angryIntrusion.input.trim();
                  if (!text || angryIntrusion.isSending) return;
                  playWechatSendChime();
                  const userTurn = {
                    id: `intrude_u_${Date.now()}`,
                    sender: 'user' as const,
                    text,
                  };
                  const nextTurns = [...angryIntrusion.turns, userTurn];
                  setAngryIntrusion((prev) =>
                    prev ? { ...prev, turns: nextTurns, input: '', isSending: true } : prev
                  );

                  try {
                    const assembled = buildRoleplayPrompt(
                      activeCharacter,
                      state.userPersona,
                      state.worldbook,
                      state.memories,
                      state.messages,
                      state.engine,
                      text,
                      { strictDialogueOnly: true }
                    );
                    const coaxInst = [
                      assembled.systemInstruction,
                      `【当前紧急情境 · 生气追到当前页面】`,
                      `刚才你因为真正感到生气和不悦，从陪伴界面直接追到了「${state.userPersona.name}」正在使用的屏幕前。`,
                      `只有对方真的认错、撒娇、安抚或说软话哄好你时，才勉强压下情绪离开（在回复末尾加 [哄好了]）；否则继续不悦追问，绝对不许加 [哄好了]。1~2句口语短话，严禁括号动作描写。`,
                    ].join('\n');

                    const res = await fetch('/api/chat', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        systemInstruction: coaxInst,
                        history: nextTurns.map((t) => ({
                          role: t.sender === 'character' ? 'model' : 'user',
                          text: t.text,
                        })),
                        thinkingLevel: state.engine.thinkingLevel,
                        customConfig: toCustomApiPayload(state.engine),
                      }),
                    });
                    const data = await res.json();
                    const raw = String(data?.reply || '').replace(/\|\|\|/g, ' ').trim();
                    const appeased =
                      /\[哄好了\]/.test(raw) ||
                      (nextTurns.filter((t) => t.sender === 'user').length >= 2 &&
                        /(对不起|别生气|抱抱|亲亲|错了|哄|原谅|贴贴|爱你|喜欢你)/.test(text));
                    const reply =
                      cleanDialogueReply(raw.replace(/\[哄好了\]/g, '').trim()) ||
                      (appeased ? '……下不为例。这次暂且放过你。' : '就这一句？我看起来像这么容易就消气的样子吗。');

                    if (appeased) {
                      triggerPushNotification(
                        activeCharacter.nickname || activeCharacter.name,
                        reply
                      );
                      setAngryIntrusion(null);
                    } else {
                      setAngryIntrusion((prev) =>
                        prev
                          ? {
                              ...prev,
                              isSending: false,
                              turns: [
                                ...prev.turns,
                                { id: `intrude_c_${Date.now()}`, sender: 'character', text: reply },
                              ],
                            }
                          : prev
                      );
                    }
                  } catch {
                    const quickGood = /(对不起|别生气|抱|亲|哄|原谅|贴贴|乖|爱你|喜欢)/.test(text);
                    if (quickGood) {
                      triggerPushNotification(
                        activeCharacter.nickname || activeCharacter.name,
                        '……啧，真是拿你没办法。这次先回去了。'
                      );
                      setAngryIntrusion(null);
                    } else {
                      setAngryIntrusion((prev) =>
                        prev
                          ? {
                              ...prev,
                              isSending: false,
                              turns: [
                                ...prev.turns,
                                {
                                  id: `intrude_c_${Date.now()}`,
                                  sender: 'character',
                                  text: '别敷衍我。老老实实说句软话哄哄我，我才走。',
                                },
                              ],
                            }
                          : prev
                      );
                    }
                  }
                }}
                className="p-3 bg-[#F8F9FB] border-t border-[#ECEEF2] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={angryIntrusion.input}
                  onChange={(e) =>
                    setAngryIntrusion((prev) =>
                      prev ? { ...prev, input: e.target.value } : prev
                    )
                  }
                  placeholder="说句软话哄哄他才能离开…"
                  className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#ECEEF2] text-xs text-[#5E636D] focus:outline-none focus:border-[#CFD4DC]"
                />
                <button
                  type="submit"
                  disabled={!angryIntrusion.input.trim() || angryIntrusion.isSending}
                  className="w-10 h-10 rounded-xl bg-[#464952] hover:bg-[#383B43] disabled:opacity-40 text-white flex items-center justify-center shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Desktop Companion Workbench (Hidden on mobile & when Pure mode is enabled) */}
      {!isPureDesktop && (
        <DesktopWorkbench
          state={state}
          currentView={view}
          onSelectCharacter={handleSelectCharacter}
          onNavigatePhone={(nextView) => navigateTo(nextView)}
          onToggleDesktopMode={() =>
            setState((prev) => ({
              ...prev,
              settings: { ...prev.settings, desktopMode: 'pure' },
            }))
          }
          onDownloadSingleHtml={handleDownloadSingleHtml}
        />
      )}
    </div>
  );
}
