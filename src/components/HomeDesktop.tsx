import React, { useRef, useState } from 'react';
import { ArrowUpDown, Check, Lock, Moon, Sun } from 'lucide-react';
import { AppLockInfo, CharacterCard, DesktopTheme, PhoneAppId } from '../types';
import { PhoneStatusBar } from './PhoneStatusBar';
import { HomeAppIconArt } from './HomeIcons';
import { VinylWidgetCard } from './VinylWidgetCard';

interface HomeDesktopProps {
  timeText: string;
  wallpaper: string;
  desktopTheme: DesktopTheme;
  gridColumns: 2 | 3;
  footerText: string;
  activeCharacter: CharacterCard;
  unreadHint?: string;
  worldbookCount: number;
  memoryCount: number;
  walletBalance: number;
  shopCount: number;
  browserCount: number;
  companionSubtitle?: string;
  lockedApps?: Partial<Record<PhoneAppId, AppLockInfo>>;
  currentPage: 0 | 1;
  onChangePage: (page: 0 | 1) => void;
  gridOrder?: PhoneAppId[];
  dockOrder?: PhoneAppId[];
  onUpdateIconOrder?: (gridOrder: PhoneAppId[], dockOrder: PhoneAppId[]) => void;
  onOpenApp: (appId: PhoneAppId) => void;
  onToggleTheme: () => void;
  onLock: () => void;
}

const DEFAULT_GRID_ORDER: PhoneAppId[] = [
  'forum',
  'wallet',
  'chat',
  'shop',
  'schedule',
  'game',
  'browser',
  'locks',
  'memory',
  'diary',
  'engine',
  'worldbook',
];

const DEFAULT_DOCK_ORDER: PhoneAppId[] = ['locks', 'engine', 'character', 'worldbook'];

function getDesktopBgStyle(wallpaper: string, theme: DesktopTheme): React.CSSProperties {
  if (!wallpaper) {
    return theme === 'light_cream'
      ? { background: 'linear-gradient(180deg, #FBFBF9 0%, #F3F2EF 100%)' }
      : { background: 'linear-gradient(165deg, #2b2b2b 0%, #444240 55%, #302f2e 100%)' };
  }
  if (wallpaper.includes('gradient')) {
    return { background: wallpaper };
  }
  return {
    backgroundImage: `url(${wallpaper})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}

interface DesktopAppMeta {
  id: PhoneAppId;
  label: string;
  subtitle: string;
  badgeCount?: number;
}

export const HomeDesktop: React.FC<HomeDesktopProps> = ({
  timeText,
  wallpaper,
  desktopTheme,
  footerText,
  activeCharacter,
  unreadHint,
  worldbookCount,
  memoryCount,
  walletBalance,
  shopCount,
  browserCount,
  companionSubtitle,
  lockedApps,
  currentPage,
  onChangePage,
  gridOrder,
  dockOrder,
  onUpdateIconOrder,
  onOpenApp,
  onToggleTheme,
  onLock,
}) => {
  const isLight = desktopTheme === 'light_cream';
  const activeLockCount = Object.values(lockedApps || {}).filter(
    (info) => info && info.unlockAt > Date.now()
  ).length;

  const [isReordering, setIsReordering] = useState(false);
  const [draggingSlot, setDraggingSlot] = useState<{
    zone: 'grid' | 'dock';
    index: number;
    appId: PhoneAppId;
    x: number;
    y: number;
  } | null>(null);

  const swipeStartRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const longPressTimerRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);
  const lastEdgeFlipAtRef = useRef(0);

  const resolvedGridOrder =
    gridOrder && gridOrder.length >= 8 ? gridOrder : DEFAULT_GRID_ORDER;
  const resolvedDockOrder =
    dockOrder && dockOrder.length === 4 ? dockOrder : DEFAULT_DOCK_ORDER;

  const appMetaMap: Record<PhoneAppId, DesktopAppMeta> = {
    forum: { id: 'forum', label: '陪伴', subtitle: companionSubtitle || '倾心陪伴' },
    schedule: { id: 'schedule', label: '日程', subtitle: '今日作息' },
    game: { id: 'game', label: '小游戏', subtitle: `${activeCharacter.name} 陪玩` },
    wallet: { id: 'wallet', label: '钱包', subtitle: `¥${walletBalance.toFixed(0)}` },
    chat: {
      id: 'chat',
      label: '微信',
      subtitle: unreadHint || '即时聊天',
      badgeCount: unreadHint ? 1 : undefined,
    },
    shop: { id: 'shop', label: '商城', subtitle: `${shopCount} 款好物` },
    character: { id: 'character', label: '人设卡', subtitle: activeCharacter.name },
    worldbook: { id: 'worldbook', label: '世界书', subtitle: `${worldbookCount} 词条` },
    memory: { id: 'memory', label: '记忆本', subtitle: `${memoryCount} 条记忆` },
    diary: { id: 'diary', label: '日记', subtitle: '随手记' },
    browser: { id: 'browser', label: '浏览器', subtitle: `${browserCount} 条足迹` },
    engine: { id: 'engine', label: '引擎备份', subtitle: '接口与存档' },
    locks: {
      id: 'locks',
      label: '锁记录',
      subtitle: activeLockCount > 0 ? `${activeLockCount} 项锁定` : '无锁定',
      badgeCount: activeLockCount > 0 ? activeLockCount : undefined,
    },
  };

  const page1Apps = resolvedGridOrder.slice(0, 8).map((id) => appMetaMap[id]).filter(Boolean);
  const page2Apps = resolvedGridOrder.slice(8).map((id) => appMetaMap[id]).filter(Boolean);
  const dockApps = resolvedDockOrder.map((id) => appMetaMap[id]).filter(Boolean);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const swapSlots = (
    fromZone: 'grid' | 'dock',
    fromIdx: number,
    toZone: 'grid' | 'dock',
    toIdx: number
  ) => {
    if (!onUpdateIconOrder) return;
    if (fromZone === toZone && fromIdx === toIdx) return;

    const nextGrid = [...resolvedGridOrder];
    const nextDock = [...resolvedDockOrder];

    if (fromZone === 'grid' && toZone === 'grid') {
      const a = nextGrid[fromIdx];
      const b = nextGrid[toIdx];
      if (!a || !b) return;
      nextGrid[fromIdx] = b;
      nextGrid[toIdx] = a;
    } else if (fromZone === 'dock' && toZone === 'dock') {
      const a = nextDock[fromIdx];
      const b = nextDock[toIdx];
      if (!a || !b) return;
      nextDock[fromIdx] = b;
      nextDock[toIdx] = a;
    } else if (fromZone === 'grid' && toZone === 'dock') {
      const a = nextGrid[fromIdx];
      const b = nextDock[toIdx];
      if (!a || !b) return;
      nextGrid[fromIdx] = b;
      nextDock[toIdx] = a;
    } else if (fromZone === 'dock' && toZone === 'grid') {
      const a = nextDock[fromIdx];
      const b = nextGrid[toIdx];
      if (!a || !b) return;
      nextDock[fromIdx] = b;
      nextGrid[toIdx] = a;
    }

    onUpdateIconOrder(nextGrid, nextDock);
  };

  const handleSlotPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    zone: 'grid' | 'dock',
    index: number,
    appId: PhoneAppId
  ) => {
    clearLongPress();
    if (isReordering) {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraggingSlot({ zone, index, appId, x: e.clientX, y: e.clientY });
      return;
    }

    const startX = e.clientX;
    const startY = e.clientY;
    longPressTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = true;
      setIsReordering(true);
      setDraggingSlot({ zone, index, appId, x: startX, y: startY });
    }, 380);
  };

  const handleSlotPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingSlot) return;
    e.stopPropagation();
    suppressNextClickRef.current = true;
    setDraggingSlot((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));

    // Flip desktop page automatically while dragging near screen edges
    const now = Date.now();
    if (now - lastEdgeFlipAtRef.current > 700) {
      const parentRect = e.currentTarget.closest('.phone-page-viewport')?.getBoundingClientRect();
      if (parentRect) {
        if (currentPage === 0 && e.clientX > parentRect.right - 26) {
          lastEdgeFlipAtRef.current = now;
          onChangePage(1);
        } else if (currentPage === 1 && e.clientX < parentRect.left + 26) {
          lastEdgeFlipAtRef.current = now;
          onChangePage(0);
        }
      }
    }

    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const targetBtn = el?.closest('[data-drop-zone]') as HTMLElement | null;
    if (targetBtn) {
      const targetZone = targetBtn.dataset.dropZone as 'grid' | 'dock';
      const targetIdx = Number(targetBtn.dataset.dropIndex);
      if (
        (targetZone === 'grid' || targetZone === 'dock') &&
        !Number.isNaN(targetIdx) &&
        (targetZone !== draggingSlot.zone || targetIdx !== draggingSlot.index)
      ) {
        swapSlots(draggingSlot.zone, draggingSlot.index, targetZone, targetIdx);
        setDraggingSlot((prev) =>
          prev ? { ...prev, zone: targetZone, index: targetIdx } : null
        );
      }
    }
  };

  const handleSlotPointerUp = () => {
    clearLongPress();
    if (draggingSlot) {
      setDraggingSlot(null);
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 80);
    }
  };

  const handleSwipeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isReordering || draggingSlot) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, active: true };
  };

  const handleSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current.active || isReordering || draggingSlot) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) {
      clearLongPress();
    }
  };

  const handleSwipeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearLongPress();
    const s = swipeStartRef.current;
    swipeStartRef.current.active = false;
    if (!s.active || isReordering || draggingSlot) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      suppressNextClickRef.current = true;
      if (dx < 0 && currentPage === 0) {
        onChangePage(1);
      } else if (dx > 0 && currentPage === 1) {
        onChangePage(0);
      }
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 120);
    }
  };

  const renderIconTile = (
    app: DesktopAppMeta,
    zone: 'grid' | 'dock',
    slotIndex: number,
    showLabel = true
  ) => {
    const lockInfo = lockedApps?.[app.id];
    const isAppLocked = Boolean(lockInfo && lockInfo.unlockAt > Date.now());
    const isDraggingThis =
      draggingSlot?.zone === zone && draggingSlot?.index === slotIndex;

    return (
      <button
        key={`${zone}-${app.id}-${slotIndex}`}
        type="button"
        data-drop-zone={zone}
        data-drop-index={slotIndex}
        onPointerDown={(e) => handleSlotPointerDown(e, zone, slotIndex, app.id)}
        onPointerMove={handleSlotPointerMove}
        onPointerUp={handleSlotPointerUp}
        onPointerCancel={handleSlotPointerUp}
        onClick={() => {
          if (suppressNextClickRef.current || isReordering) return;
          onOpenApp(app.id);
        }}
        className={`group flex flex-col items-center justify-start focus-visible:outline-2 focus-visible:outline-white/80 rounded-2xl transition-transform select-none ${
          isDraggingThis
            ? 'opacity-35 scale-95'
            : isReordering
            ? 'animate-[wiggle_0.36s_ease-in-out_infinite_alternate] cursor-grab active:cursor-grabbing'
            : 'active:scale-[0.95]'
        }`}
      >
        <div
          className={`relative w-[58px] h-[58px] rounded-[16px] transition-all duration-150 ${
            isReordering ? 'ring-2 ring-[#7D828C]/50' : 'group-hover:scale-[1.03]'
          } ${
            isLight
              ? 'bg-white border border-white/90 shadow-[0_4px_14px_rgba(30,30,40,0.06)]'
              : 'bg-white/15 border border-white/15 shadow-sm'
          }`}
        >
          <div className={`w-full h-full rounded-[15px] overflow-hidden relative ${isLight ? 'bg-[#FAF9F7]' : 'bg-[#1c1c1e]'}`}>
            <HomeAppIconArt
              appId={app.id}
              theme={desktopTheme}
              characterAvatar={activeCharacter.avatar}
            />
            {isAppLocked && (
              <div
                aria-label="已上锁"
                className="absolute inset-0 bg-white/80 backdrop-blur-[1.5px] flex items-center justify-center"
              >
                <div className="w-6 h-6 rounded-full bg-[#6E737D] text-white flex items-center justify-center shadow-sm">
                  <Lock className="w-3.5 h-3.5" />
                </div>
              </div>
            )}
          </div>

          {typeof app.badgeCount === 'number' && app.badgeCount > 0 && !isAppLocked && (
            <span
              aria-label={`${app.badgeCount}条新提醒`}
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e23b32] text-white text-[10px] font-bold flex items-center justify-center shadow-sm ring-1 ring-white/40 tabular-nums"
            >
              {app.badgeCount}
            </span>
          )}
          {isAppLocked && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 w-[18px] h-[18px] rounded-full bg-[#6E737D] text-white flex items-center justify-center shadow-sm ring-1 ring-white"
            >
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}
        </div>

        {showLabel && (
          <span
            className={`mt-1.5 text-[11.5px] font-medium leading-tight whitespace-nowrap tracking-tight ${
              isLight
                ? 'text-[#6A6E78]'
                : 'text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
            }`}
          >
            {app.label}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      style={getDesktopBgStyle(wallpaper, desktopTheme)}
      className="phone-page-viewport relative flex-1 flex flex-col overflow-hidden select-none"
    >
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none transition-colors ${
          isLight
            ? 'bg-white/62 backdrop-blur-[1px]'
            : 'bg-gradient-to-b from-black/20 via-stone-900/15 to-black/30 backdrop-blur-[1px]'
        }`}
      />

      <PhoneStatusBar
        timeText={timeText}
        tone={isLight ? 'dark' : 'light'}
        rightLabel={isLight ? '奶油ins' : '暗黑胶片'}
      />

      {/* Compact Desktop Utility Strip */}
      <div className="relative z-10 px-4 pt-0.5 pb-1.5 flex items-center justify-between gap-2">
        <span
          className={`text-[11px] font-medium truncate max-w-[140px] ${
            isLight ? 'text-[#8E939D]' : 'text-white/65'
          }`}
        >
          {activeCharacter.statusText}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {onUpdateIconOrder && (
            <button
              type="button"
              onClick={() => setIsReordering((v) => !v)}
              className={`h-7 px-2.5 rounded-full text-[11px] font-medium flex items-center gap-1 backdrop-blur-md transition-colors ${
                isReordering
                  ? 'bg-[#464952] text-white border border-[#464952]'
                  : isLight
                  ? 'bg-white/95 text-[#7A7F89] border border-[#ECEEF2] hover:bg-[#F7F8FA]'
                  : 'bg-white/15 text-white/90 border border-white/15 hover:bg-white/25'
              }`}
            >
              {isReordering ? <Check className="w-3 h-3" /> : <ArrowUpDown className="w-3 h-3" />}
              <span>{isReordering ? '完成' : '整理'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isLight ? '切换暗黑胶片风格' : '切换奶油ins风格'}
            className={`h-7 px-2.5 rounded-full text-[11px] font-medium flex items-center gap-1 backdrop-blur-md transition-colors ${
              isLight
                ? 'bg-white/95 text-[#7A7F89] border border-[#ECEEF2] hover:bg-[#F7F8FA]'
                : 'bg-white/15 text-white/90 border border-white/15 hover:bg-white/25'
            }`}
          >
            {isLight ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
            <span>{isLight ? '暗黑' : '奶油'}</span>
          </button>

          <button
            type="button"
            onClick={onLock}
            aria-label="锁屏"
            title="回到锁屏"
            className={`w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
              isLight
                ? 'bg-white/95 text-[#7A7F89] border border-[#ECEEF2] hover:bg-[#F7F8FA]'
                : 'bg-white/15 text-white/90 border border-white/15 hover:bg-white/25'
            }`}
          >
            <Lock className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main Home Content with Horizontal 2-Page Swipe */}
      <div className="relative z-10 flex-1 flex flex-col justify-between px-4 pt-2 pb-3 overflow-hidden">
        <div className="space-y-3">
          {isReordering && (
            <div className="text-center text-[11px] text-[#6E737D] bg-white/85 border border-[#ECEEF2] rounded-xl py-1 px-2">
              长按或拖动任意图标即可调换位置，支持跨第 1 / 2 页整理
            </div>
          )}

          {/* Swipeable 2-Page Container */}
          <div
            onPointerDown={handleSwipeDown}
            onPointerMove={handleSwipeMove}
            onPointerUp={handleSwipeUp}
            onPointerCancel={handleSwipeUp}
            className="overflow-hidden touch-pan-y"
          >
            <div
              className="flex w-[200%] transition-transform duration-300 ease-out"
              style={{ transform: `translateX(-${currentPage * 50}%)` }}
            >
              {/* Page 1: 8 icons */}
              <div className="w-1/2 pr-1">
                <div className="grid grid-cols-4 gap-x-3 gap-y-4">
                  {page1Apps.map((app, i) => renderIconTile(app, 'grid', i, true))}
                </div>
              </div>

              {/* Page 2: remaining icons */}
              <div className="w-1/2 pl-1">
                <div className="grid grid-cols-4 gap-x-3 gap-y-4">
                  {page2Apps.map((app, i) => renderIconTile(app, 'grid', 8 + i, true))}
                </div>
              </div>
            </div>
          </div>

          {/* Clickable Pagination Dots + Privacy Hint */}
          <div className="flex flex-col items-center gap-1.5 pt-1">
            <div className="flex items-center gap-2">
              {[0, 1].map((pageIdx) => {
                const active = currentPage === pageIdx;
                return (
                  <button
                    key={pageIdx}
                    type="button"
                    aria-label={`切换到第 ${pageIdx + 1} 页`}
                    onClick={() => onChangePage(pageIdx as 0 | 1)}
                    className={`h-2 rounded-full transition-all ${
                      active
                        ? `w-5 ${isLight ? 'bg-[#7A7F89]' : 'bg-white'}`
                        : `w-2 ${isLight ? 'bg-[#D6D9E0]' : 'bg-white/40'}`
                    }`}
                  />
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => onOpenApp('engine')}
              className={`text-[11px] px-3 py-0.5 rounded-lg transition-colors truncate max-w-full ${
                isLight ? 'text-[#9DA2AC] hover:text-[#6E737D]' : 'text-white/65 hover:text-white'
              }`}
            >
              {footerText || '只属于我们的局部世界 · 数据仅保存在本机'}
            </button>
          </div>
        </div>

        {/* Bottom Stretched Vinyl Card + Dock */}
        <div className="pt-2 space-y-2.5">
          <VinylWidgetCard
            character={activeCharacter}
            theme={desktopTheme}
            onOpenChat={() => onOpenApp('chat')}
          />

          <div
            className={`rounded-[24px] px-3.5 py-2.5 grid grid-cols-4 gap-2 backdrop-blur-xl ${
              isLight
                ? 'bg-white/88 border border-white shadow-[0_4px_16px_rgba(30,30,40,0.06)]'
                : 'bg-white/15 border border-white/15 shadow-md'
            }`}
          >
            {dockApps.map((app, i) => renderIconTile(app, 'dock', i, false))}
          </div>
        </div>
      </div>

      {/* Floating Drag Ghost Preview */}
      {draggingSlot && (
        <div
          style={{
            left: draggingSlot.x - 32,
            top: draggingSlot.y - 32,
          }}
          className="pointer-events-none fixed z-50 w-16 h-16 rounded-[18px] overflow-hidden shadow-2xl scale-110 ring-2 ring-white/90 opacity-90"
        >
          <HomeAppIconArt appId={draggingSlot.appId} theme={desktopTheme} />
        </div>
      )}
    </div>
  );
};
