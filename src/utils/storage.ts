import { DEFAULT_STATE } from '../defaults';
import { AppState } from '../types';

const STORAGE_KEY = 'xiaoshouji_rp_state_v5';
const PREV_STORAGE_KEY = 'xiaoshouji_rp_state_v4';
const IDB_NAME = 'xiaoshouji_persistent_archive';
const IDB_STORE = 'state_snapshots';
const IDB_KEY = 'latest_state';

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

export function mergeWithDefaults(parsed: Partial<AppState> | null | undefined): AppState {
  if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;
  return {
    ...DEFAULT_STATE,
    ...parsed,
    lastView: (() => {
      const lv = parsed.lastView as string | undefined;
      if (!lv || lv === 'appearance' || lv === 'export') return DEFAULT_STATE.lastView;
      return lv as AppState['lastView'];
    })(),
    lockedApps: (() => {
      if (!parsed.lockedApps || typeof parsed.lockedApps !== 'object') {
        return DEFAULT_STATE.lockedApps;
      }
      const now = Date.now();
      const cleaned: AppState['lockedApps'] = {};
      for (const [k, rawInfo] of Object.entries(parsed.lockedApps)) {
        if (!rawInfo || typeof rawInfo !== 'object') continue;
        if (['character', 'worldbook', 'engine', 'chat', 'locks', 'appearance', 'export'].includes(k)) {
          continue;
        }
        const lockedAt = typeof rawInfo.lockedAt === 'number' ? rawInfo.lockedAt : now;
        const durationMin = Math.min(30, Math.max(5, typeof rawInfo.durationMin === 'number' ? rawInfo.durationMin : 20));
        const unlockAt =
          typeof rawInfo.unlockAt === 'number'
            ? Math.min(rawInfo.unlockAt, lockedAt + 30 * 60 * 1000)
            : lockedAt + durationMin * 60 * 1000;
        if (unlockAt <= now) continue;
        cleaned[k as keyof typeof cleaned] = {
          lockedAt,
          unlockAt,
          durationMin,
          reason: String(rawInfo.reason || '被暂时收走了权限'),
          question: typeof rawInfo.question === 'string' ? rawInfo.question : undefined,
          characterId: String(rawInfo.characterId || DEFAULT_STATE.activeCharacterId),
          lockedByName: String(rawInfo.lockedByName || 'Load'),
          maxHints: rawInfo.maxHints === 2 ? 2 : 1,
          hintsUsed: typeof rawInfo.hintsUsed === 'number' ? rawInfo.hintsUsed : 0,
          hardCoax: Boolean(rawInfo.hardCoax),
        };
      }
      return cleaned;
    })(),
    walletBalance:
      typeof parsed.walletBalance === 'number'
        ? parsed.walletBalance
        : DEFAULT_STATE.walletBalance,
    walletName: parsed.walletName || DEFAULT_STATE.walletName,
    walletCardNumber:
      typeof parsed.walletCardNumber === 'string' && /^\d{16}$/.test(parsed.walletCardNumber)
        ? parsed.walletCardNumber
        : DEFAULT_STATE.walletCardNumber,
    walletCardMasked:
      typeof parsed.walletCardMasked === 'boolean'
        ? parsed.walletCardMasked
        : DEFAULT_STATE.walletCardMasked,
    walletTransactions:
      Array.isArray(parsed.walletTransactions) && parsed.walletTransactions.length > 0
        ? parsed.walletTransactions
        : DEFAULT_STATE.walletTransactions,
    shopCart: Array.isArray(parsed.shopCart) ? parsed.shopCart : DEFAULT_STATE.shopCart,
    shopOrders: Array.isArray(parsed.shopOrders) ? parsed.shopOrders : DEFAULT_STATE.shopOrders,
    shopAddresses:
      Array.isArray(parsed.shopAddresses) && parsed.shopAddresses.length > 0
        ? parsed.shopAddresses
        : DEFAULT_STATE.shopAddresses,
    browserHistory:
      Array.isArray(parsed.browserHistory) && parsed.browserHistory.length > 0
        ? parsed.browserHistory
        : DEFAULT_STATE.browserHistory,
    forumProfile: { ...DEFAULT_STATE.forumProfile, ...(parsed.forumProfile || {}) },
    forumPosts:
      Array.isArray(parsed.forumPosts) && parsed.forumPosts.length > 0
        ? parsed.forumPosts
        : DEFAULT_STATE.forumPosts,
    companionMode:
      parsed.companionMode === 'chat' ||
      parsed.companionMode === 'study' ||
      parsed.companionMode === 'work' ||
      parsed.companionMode === 'sleep'
        ? parsed.companionMode
        : DEFAULT_STATE.companionMode,
    companionOutfit:
      parsed.companionOutfit === 'casual' ||
      parsed.companionOutfit === 'uniform' ||
      parsed.companionOutfit === 'outing'
        ? parsed.companionOutfit
        : DEFAULT_STATE.companionOutfit,
    companionDecor:
      parsed.companionDecor === 'home_kt1' ||
      parsed.companionDecor === 'street_dusk' ||
      parsed.companionDecor === 'bedroom_quiet' ||
      parsed.companionDecor === 'rooftop_corridor' ||
      parsed.companionDecor === 'window_tea' ||
      parsed.companionDecor === 'student_desk' ||
      parsed.companionDecor === 'night_kt1' ||
      parsed.companionDecor === 'minimal'
        ? parsed.companionDecor
        : DEFAULT_STATE.companionDecor,
    customStickers: Array.isArray(parsed.customStickers)
      ? parsed.customStickers
      : DEFAULT_STATE.customStickers,
    companionDefaultEmotion:
      typeof parsed.companionDefaultEmotion === 'string' &&
      VALID_EMOTIONS.has(parsed.companionDefaultEmotion)
        ? parsed.companionDefaultEmotion
        : DEFAULT_STATE.companionDefaultEmotion,
    companionRoamHidden:
      typeof parsed.companionRoamHidden === 'boolean' ? parsed.companionRoamHidden : false,
    companionRoamPos:
      parsed.companionRoamPos &&
      typeof parsed.companionRoamPos.x === 'number' &&
      typeof parsed.companionRoamPos.y === 'number'
        ? parsed.companionRoamPos
        : undefined,
    companionMessages: Array.isArray(parsed.companionMessages)
      ? parsed.companionMessages
      : DEFAULT_STATE.companionMessages,
    userPersona: { ...DEFAULT_STATE.userPersona, ...(parsed.userPersona || {}) },
    engine: { ...DEFAULT_STATE.engine, ...(parsed.engine || {}) },
    settings: (() => {
      const merged = { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) };
      if ((merged.bubbleTheme as string) === 'rainy_night') {
        merged.bubbleTheme = 'soft_lime';
      }
      if (!parsed.settings?.desktopThemeCustomized) {
        merged.desktopTheme = 'light_cream';
        if (
          !merged.desktopWallpaper ||
          merged.desktopWallpaper === '/src/assets/images/wallpaper_desktop_1796439321258.jpg' ||
          merged.desktopWallpaper === '/src/assets/images/theme_wallpaper_dark_1796446273807.jpg' ||
          merged.desktopWallpaper === '/src/assets/images/theme_wallpaper_light_1796446273674.jpg'
        ) {
          merged.desktopWallpaper = DEFAULT_STATE.settings.desktopWallpaper;
        }
        if (
          merged.lockWallpaper ===
          'linear-gradient(165deg, #17212b 0%, #243447 48%, #10161d 100%)'
        ) {
          merged.lockWallpaper = DEFAULT_STATE.settings.lockWallpaper;
        }
      }
      const defaultGrid = DEFAULT_STATE.settings.desktopGridOrder || [];
      const defaultDock = DEFAULT_STATE.settings.desktopDockOrder || [];
      const validGridSet = new Set(defaultGrid);
      const validAllSet = new Set([...defaultGrid, ...defaultDock]);
      if (Array.isArray(parsed.settings?.desktopGridOrder)) {
        const cleaned = parsed.settings.desktopGridOrder.filter(
          (id, idx, arr) => validGridSet.has(id) && arr.indexOf(id) === idx
        );
        defaultGrid.forEach((id) => {
          if (!cleaned.includes(id)) cleaned.push(id);
        });
        merged.desktopGridOrder = cleaned;
      } else {
        merged.desktopGridOrder = [...defaultGrid];
      }
      if (Array.isArray(parsed.settings?.desktopDockOrder)) {
        const cleanedDock = parsed.settings.desktopDockOrder.filter(
          (id, idx, arr) => validAllSet.has(id) && arr.indexOf(id) === idx
        );
        defaultDock.forEach((id) => {
          if (cleanedDock.length < 4 && !cleanedDock.includes(id)) cleanedDock.push(id);
        });
        merged.desktopDockOrder = cleanedDock.slice(0, 4);
      } else {
        merged.desktopDockOrder = [...defaultDock];
      }
      return merged;
    })(),
    characters:
      Array.isArray(parsed.characters) && parsed.characters.length > 0
        ? parsed.characters
        : DEFAULT_STATE.characters,
    worldbook: Array.isArray(parsed.worldbook) ? parsed.worldbook : DEFAULT_STATE.worldbook,
    memories: Array.isArray(parsed.memories) ? parsed.memories : DEFAULT_STATE.memories,
    messages: Array.isArray(parsed.messages) ? parsed.messages : DEFAULT_STATE.messages,
    diaries: Array.isArray(parsed.diaries) ? parsed.diaries : DEFAULT_STATE.diaries,
    schedules: Array.isArray(parsed.schedules) ? parsed.schedules : DEFAULT_STATE.schedules,
    fixedRoutines:
      Array.isArray(parsed.fixedRoutines) && parsed.fixedRoutines.length > 0
        ? parsed.fixedRoutines
        : DEFAULT_STATE.fixedRoutines,
    familyCard:
      parsed.familyCard && typeof parsed.familyCard === 'object'
        ? {
            ...DEFAULT_STATE.familyCard!,
            ...parsed.familyCard,
            bound:
              parsed.familyCard.unboundViaService === true
                ? Boolean(parsed.familyCard.bound)
                : true,
          }
        : DEFAULT_STATE.familyCard,
    bankService:
      parsed.bankService && typeof parsed.bankService === 'object'
        ? {
            dailyRechargeDate:
              typeof parsed.bankService.dailyRechargeDate === 'string'
                ? parsed.bankService.dailyRechargeDate
                : DEFAULT_STATE.bankService!.dailyRechargeDate,
            dailyRechargeCount:
              typeof parsed.bankService.dailyRechargeCount === 'number'
                ? parsed.bankService.dailyRechargeCount
                : 0,
            messages:
              Array.isArray(parsed.bankService.messages) && parsed.bankService.messages.length > 0
                ? parsed.bankService.messages
                : DEFAULT_STATE.bankService!.messages,
          }
        : DEFAULT_STATE.bankService,
    sentCheckinPhotoKeys: Array.isArray(parsed.sentCheckinPhotoKeys)
      ? parsed.sentCheckinPhotoKeys
      : DEFAULT_STATE.sentCheckinPhotoKeys,
  };
}

function openArchiveDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDbBackup(serialized: string): Promise<void> {
  try {
    const db = await openArchiveDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(serialized, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore backup failures
  }
}

export async function restoreFromIndexedDbBackup(): Promise<AppState | null> {
  try {
    const db = await openArchiveDb();
    if (!db) return null;
    const raw = await new Promise<string | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
    db.close();
    if (!raw) return null;
    return mergeWithDefaults(JSON.parse(raw) as Partial<AppState>);
  } catch {
    return null;
  }
}

export function hasLocalStorageSave(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY) || localStorage.getItem(PREV_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(PREV_STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    return mergeWithDefaults(JSON.parse(raw) as Partial<AppState>);
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveAppState(state: AppState): void {
  let serialized = '';
  try {
    serialized = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch (err) {
    console.error('保存本地数据失败:', err);
  }
  if (serialized) {
    void writeIndexedDbBackup(serialized);
  }
}

export function clearAppState(): AppState {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PREV_STORAGE_KEY);
  } catch {
    // ignore
  }
  return DEFAULT_STATE;
}
