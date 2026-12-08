import React, { useMemo, useState } from 'react';
import {
  Search,
  ChevronLeft,
  Globe,
  Loader2,
  Plus,
  X,
  History,
  Lock,
  ArrowUpRight,
  Compass,
  BookOpen,
  CloudRain,
  Code2,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { BrowserHistoryItem, EngineConfig } from '../../types';
import { toCustomApiPayload } from '../../utils/apiClient';
import { PhoneStatusBar } from '../PhoneStatusBar';

interface BrowserAppProps {
  timeText: string;
  history: BrowserHistoryItem[];
  engine: EngineConfig;
  onBack: () => void;
  onAddHistoryItem: (item: BrowserHistoryItem) => void;
}

function getBucketLabel(ts: number): string {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  if (ts >= todayStart) return '今天';
  if (ts >= todayStart - dayMs) return '昨天';
  if (ts >= todayStart - dayMs * 2) return '前天';
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function formatClockOnly(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const QUICK_SEARCH_PROMPTS = [
  '热牛奶加肉桂失眠配方',
  '雨夜校园图书馆熄灯时间',
  '黑白胶片冲洗避坑要点',
  '苹果切兔耳摆盘技巧',
];

export const BrowserApp: React.FC<BrowserAppProps> = ({
  timeText,
  history,
  engine,
  onBack,
  onAddHistoryItem,
}) => {
  const [openTabIds, setOpenTabIds] = useState<string[]>(() =>
    history.slice(0, 4).map((item) => item.id)
  );
  const [activeTabId, setActiveTabId] = useState<string | null>(() => history[0]?.id || null);
  const [viewMode, setViewMode] = useState<'reader' | 'tabs' | 'history'>('reader');
  const [searchInput, setSearchInput] = useState('');
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const openTabs = useMemo(
    () =>
      openTabIds
        .map((id) => history.find((item) => item.id === id))
        .filter((item): item is BrowserHistoryItem => Boolean(item)),
    [openTabIds, history]
  );

  const activeTab = useMemo(
    () => (activeTabId ? history.find((item) => item.id === activeTabId) || null : null),
    [activeTabId, history]
  );

  const groupedHistory = useMemo(() => {
    const sorted = [...history].sort((a, b) => b.visitedAt - a.visitedAt);
    const map = new Map<string, BrowserHistoryItem[]>();
    for (const item of sorted) {
      const label = getBucketLabel(item.visitedAt);
      const bucket = map.get(label) || [];
      bucket.push(item);
      map.set(label, bucket);
    }
    return Array.from(map.entries());
  }, [history]);

  const openItemAsTab = (itemId: string) => {
    setOpenTabIds((prev) => (prev.includes(itemId) ? prev : [itemId, ...prev]));
    setActiveTabId(itemId);
    setViewMode('reader');
    setErrorMsg('');
  };

  const closeTab = (itemId: string) => {
    const remaining = openTabIds.filter((id) => id !== itemId);
    setOpenTabIds(remaining);
    if (activeTabId === itemId) {
      setActiveTabId(remaining[0] || null);
    }
  };

  const visitQuery = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q || loadingSearch) return;
    setLoadingSearch(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/browser-visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          customConfig: toCustomApiPayload(engine),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '访问页面失败');
      const newItem: BrowserHistoryItem = {
        id: `bh_${Date.now()}`,
        title: data.title || `${q} - 搜索结果`,
        domain: data.domain || 'search.local',
        category: data.category || '百科',
        visitedAt: Date.now(),
        durationLabel: '1m20s',
        summary: data.summary || '',
        content: data.content || '',
      };
      onAddHistoryItem(newItem);
      setOpenTabIds((prev) => [newItem.id, ...prev]);
      setActiveTabId(newItem.id);
      setViewMode('reader');
      setSearchInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '加载网页失败，请重试');
    } finally {
      setLoadingSearch(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    visitQuery(searchInput);
  };

  const renderCategoryIcon = (category: string) => {
    if (category.includes('气象')) return <CloudRain className="w-4 h-4 text-sky-600" />;
    if (category.includes('料理')) return <Utensils className="w-4 h-4 text-amber-600" />;
    if (category.includes('技术')) return <Code2 className="w-4 h-4 text-indigo-600" />;
    if (category.includes('手工')) return <Sparkles className="w-4 h-4 text-violet-600" />;
    if (category.includes('校园')) return <Compass className="w-4 h-4 text-slate-700" />;
    return <BookOpen className="w-4 h-4 text-slate-600" />;
  };

  const stepToPrevTab = () => {
    if (openTabs.length <= 1 || !activeTabId) {
      setViewMode('tabs');
      return;
    }
    const idx = openTabIds.indexOf(activeTabId);
    const nextIdx = (idx + 1) % openTabIds.length;
    setActiveTabId(openTabIds[nextIdx]);
  };

  /* -------------------- 2-Column Mobile Tab Switcher View -------------------- */
  if (viewMode === 'tabs') {
    return (
      <div className="flex-1 flex flex-col bg-[#F8F9FB] overflow-hidden">
        <div className="bg-white border-b border-[#ECEEF2] shrink-0">
          <PhoneStatusBar timeText={timeText} tone="dark" />
          <div className="h-[50px] px-2 flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-medium text-[#8C919B] hover:text-[#6E737D] rounded-xl whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>桌面</span>
            </button>
            <h1 className="text-[15px] font-bold text-[#6E737D] whitespace-nowrap">
              标签页 ({openTabs.length})
            </h1>
            <button
              type="button"
              onClick={() => setViewMode('history')}
              className="min-w-[44px] min-h-[44px] px-2.5 flex items-center gap-1 text-xs font-semibold text-[#7A7F89] hover:text-[#6E737D] rounded-xl whitespace-nowrap shrink-0"
            >
              <History className="w-4 h-4" />
              <span>足迹</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3.5 phone-scroll">
          {openTabs.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#ECEEF2] p-8 text-center space-y-3 mt-4">
              <Globe className="w-8 h-8 text-[#B4B9C2] mx-auto" />
              <div className="text-sm font-bold text-[#6E737D]">暂无打开的标签页</div>
              <p className="text-xs text-[#9CA1AB]">
                点击下方新建标签页搜索，或从历史足迹重新打开
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTabId(null);
                  setViewMode('reader');
                }}
                className="px-4 py-2 rounded-full bg-[#464952] text-white text-xs font-semibold whitespace-nowrap"
              >
                新建标签页
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {openTabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                return (
                  <div
                    key={tab.id}
                    onClick={() => {
                      setActiveTabId(tab.id);
                      setViewMode('reader');
                    }}
                    className={`group rounded-2xl bg-white overflow-hidden cursor-pointer flex flex-col justify-between transition-all active:scale-[0.98] ${
                      isActive
                        ? 'ring-2 ring-[#6E737D] border border-[#6E737D] shadow-sm'
                        : 'border border-[#ECEEF2] shadow-2xs hover:border-[#CFD4DC]'
                    }`}
                  >
                    {/* Mini Tab Chrome Bar */}
                    <div className="px-2.5 py-2 bg-[#F8F9FB] border-b border-[#ECEEF2] flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {renderCategoryIcon(tab.category)}
                        <span className="text-[11px] font-medium text-[#7D828C] truncate font-mono">
                          {tab.domain}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`关闭标签 ${tab.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          closeTab(tab.id);
                        }}
                        className="w-6 h-6 rounded-full hover:bg-[#ECEEF2] text-[#9CA1AB] flex items-center justify-center shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Mini Page Preview */}
                    <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-bold text-[#6E737D] leading-snug line-clamp-2">
                          {tab.title}
                        </h3>
                        <p className="text-[11px] text-[#9CA1AB] leading-relaxed line-clamp-3">
                          {tab.summary}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-[#F2F4F7] text-[10px] text-[#B4B9C2] tabular-nums truncate">
                        {formatClockOnly(tab.visitedAt)} · {tab.category}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Thumb-Zone Switcher Bottom Bar */}
        <div className="h-[56px] px-3 bg-white border-t border-[#ECEEF2] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTabId(null);
              setViewMode('reader');
            }}
            className="min-h-[44px] px-3 rounded-xl hover:bg-[#F5F6F8] text-xs font-semibold text-[#7A7F89] flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>新建标签</span>
          </button>

          {openTabs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setOpenTabIds([]);
                setActiveTabId(null);
              }}
              className="min-h-[44px] px-3 rounded-xl hover:bg-rose-50 text-xs font-semibold text-rose-500 whitespace-nowrap shrink-0"
            >
              全部关闭
            </button>
          )}

          <button
            type="button"
            onClick={() => setViewMode('reader')}
            className="min-h-[44px] px-4 rounded-full bg-[#464952] text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            完成
          </button>
        </div>
      </div>
    );
  }

  /* -------------------- Timestamped History Drawer View -------------------- */
  if (viewMode === 'history') {
    return (
      <div className="flex-1 flex flex-col bg-[#F8F9FB] overflow-hidden">
        <div className="bg-white border-b border-[#ECEEF2] shrink-0">
          <PhoneStatusBar timeText={timeText} tone="dark" />
          <div className="h-[50px] px-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMode('tabs')}
              className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-medium text-[#8C919B] hover:text-[#6E737D] rounded-xl whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>标签页</span>
            </button>
            <h1 className="text-[15px] font-bold text-[#6E737D] whitespace-nowrap">
              历史足迹 ({history.length})
            </h1>
            <button
              type="button"
              onClick={() => setViewMode('reader')}
              className="min-w-[44px] min-h-[44px] px-2.5 text-xs font-semibold text-[#7A7F89] hover:text-[#6E737D] whitespace-nowrap shrink-0"
            >
              返回浏览
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4 phone-scroll pb-6">
          {groupedHistory.map(([dayLabel, items]) => (
            <section key={dayLabel} className="space-y-1.5">
              <div className="px-1 text-xs font-semibold text-[#9CA1AB]">
                {dayLabel} · {items.length} 条记录
              </div>
              <div className="bg-white border border-[#ECEEF2] rounded-2xl divide-y divide-[#F2F4F7] overflow-hidden">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openItemAsTab(item.id)}
                    className="w-full p-3.5 flex items-center gap-3 text-left hover:bg-[#F8F9FB] transition-colors"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#F5F6F8] flex items-center justify-center shrink-0">
                      {renderCategoryIcon(item.category)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-[#6E737D] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#A0A5AF] mt-0.5 tabular-nums truncate">
                        {formatClockOnly(item.visitedAt)} · {item.domain} · {item.category} · 停留{' '}
                        {item.durationLabel}
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#B4B9C2] shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  /* -------------------- Active Tab Webpage Reader / New Tab View -------------------- */
  return (
    <div className="flex-1 flex flex-col bg-[#F8F9FB] overflow-hidden">
      {/* Compact Top Browser Chrome */}
      <div className="bg-white border-b border-[#ECEEF2] shrink-0">
        <PhoneStatusBar timeText={timeText} tone="dark" />
        <div className="h-[50px] px-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-medium text-[#8C919B] hover:text-[#6E737D] rounded-xl whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>桌面</span>
          </button>

          <div className="min-w-0 flex items-center justify-center gap-1.5 text-xs text-[#8E939D] font-mono truncate">
            {activeTab ? (
              <>
                <Lock className="w-3 h-3 text-[#AEB3BC] shrink-0" />
                <span className="truncate">{activeTab.domain}</span>
              </>
            ) : (
              <span className="font-sans font-semibold text-[#6E737D]">新建标签页</span>
            )}
          </div>

          <button
            type="button"
            aria-label="打开历史足迹"
            onClick={() => setViewMode('history')}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#8C919B] hover:bg-[#F5F6F8] rounded-xl shrink-0"
          >
            <History className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Reader Viewport */}
      <div className="flex-1 overflow-y-auto px-3 py-3 phone-scroll">
        {errorMsg && (
          <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600">
            {errorMsg}
          </div>
        )}

        {activeTab ? (
          <div className="space-y-4 pb-4">
            <article className="bg-white border border-[#ECEEF2] rounded-3xl p-5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 text-xs text-[#9CA1AB] tabular-nums">
                {renderCategoryIcon(activeTab.category)}
                <span>{activeTab.category}</span>
                <span aria-hidden="true">·</span>
                <span>{formatClockOnly(activeTab.visitedAt)}</span>
                <span aria-hidden="true">·</span>
                <span>停留 {activeTab.durationLabel}</span>
              </div>

              <h2 className="text-lg font-bold text-[#6E737D] leading-snug text-balance">
                {activeTab.title}
              </h2>

              <div className="bg-[#F8F9FB] border border-[#ECEEF2] rounded-2xl p-3.5 text-xs text-[#8E939D] leading-relaxed">
                {activeTab.summary}
              </div>

              <p className="text-[14px] text-[#6E737D] leading-relaxed whitespace-pre-wrap">
                {activeTab.content}
              </p>
            </article>

            {/* Quick Switch to Other Open Tabs or History */}
            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#7A7F89]">顺手再看一页</span>
                <button
                  type="button"
                  onClick={() => setViewMode('tabs')}
                  className="text-[#8E939D] hover:text-[#6E737D] font-semibold whitespace-nowrap"
                >
                  管理全部标签 ({openTabs.length})
                </button>
              </div>
              <div className="divide-y divide-[#F2F4F7]">
                {history
                  .filter((item) => item.id !== activeTab.id)
                  .slice(0, 3)
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openItemAsTab(item.id)}
                      className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:opacity-80"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#6E737D] truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[#A0A5AF] mt-0.5 truncate">
                          {item.domain} · {formatClockOnly(item.visitedAt)}
                        </div>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#B4B9C2] shrink-0" />
                    </button>
                  ))}
              </div>
            </div>
          </div>
        ) : (
          /* New Tab Start Page */
          <div className="space-y-4 pb-4">
            <div className="bg-white border border-[#ECEEF2] rounded-3xl p-5 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 text-[#6E737D]">
                <Compass className="w-5 h-5 text-[#959AA4]" />
                <h2 className="text-base font-bold">开始新浏览</h2>
              </div>
              <p className="text-xs text-[#9CA1AB] leading-relaxed">
                在下方底部地址栏输入任何好奇的内容，或直接点选推荐检索词，将生成新网页并加入标签栈。
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                {QUICK_SEARCH_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loadingSearch}
                    onClick={() => visitQuery(q)}
                    className="p-3 rounded-2xl bg-[#F8F9FB] hover:bg-[#F1F3F6] border border-[#ECEEF2] text-left text-xs font-semibold text-[#7A7F89] transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-2">
              <div className="text-xs font-semibold text-[#8E939D]">最近常看</div>
              <div className="divide-y divide-[#F2F4F7]">
                {history.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openItemAsTab(item.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#6E737D] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#A0A5AF] truncate">
                        {item.domain} · {formatClockOnly(item.visitedAt)}
                      </div>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#B4B9C2] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Thumb-Zone Browser Toolbar */}
      <div className="bg-white border-t border-[#ECEEF2] px-2.5 py-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="切换上一个标签"
            onClick={stepToPrevTab}
            className="w-10 h-10 rounded-xl hover:bg-[#F5F6F8] text-[#8C919B] flex items-center justify-center shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <form onSubmit={handleSearchSubmit} className="flex-1 min-w-0">
            <div className="h-10 flex items-center gap-2 bg-[#F5F6F8] rounded-full px-3 border border-[#ECEEF2] focus-within:border-[#CFD4DC]">
              <Search className="w-3.5 h-3.5 text-[#AEB3BC] shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={activeTab ? `搜索或打开新网页…` : '输入关键词访问网页…'}
                className="flex-1 min-w-0 bg-transparent text-xs text-[#6E737D] placeholder:text-[#B4B9C2] focus:outline-none"
              />
              {loadingSearch ? (
                <Loader2 className="w-3.5 h-3.5 text-[#8E939D] animate-spin shrink-0" />
              ) : (
                searchInput.trim() && (
                  <button
                    type="submit"
                    className="text-[11px] font-semibold text-[#6E737D] whitespace-nowrap shrink-0"
                  >
                    前往
                  </button>
                )
              )}
            </div>
          </form>

          <button
            type="button"
            aria-label="新建标签页"
            onClick={() => setActiveTabId(null)}
            className="w-10 h-10 rounded-xl hover:bg-[#F5F6F8] text-[#8C919B] flex items-center justify-center shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label={`打开标签切换视图，当前 ${openTabs.length} 个标签`}
            onClick={() => setViewMode('tabs')}
            className="w-10 h-10 rounded-xl hover:bg-[#F5F6F8] text-[#7A7F89] flex items-center justify-center shrink-0"
          >
            <span className="w-[22px] h-[22px] rounded-[6px] border-[1.75px] border-[#8E939D] text-[11px] font-bold tabular-nums flex items-center justify-center leading-none">
              {openTabs.length}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
