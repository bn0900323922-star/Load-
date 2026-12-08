import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Clock,
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Sparkles,
  Moon,
  BookOpen,
  Utensils,
  Coffee,
  Briefcase,
  Star,
  Loader2,
  Check,
} from 'lucide-react';
import {
  CharacterCard,
  EngineConfig,
  FixedRoutineItem,
  MemoryItem,
  ScheduleItem,
  UserPersona,
  WeatherSnapshot,
  WorldbookEntry,
} from '../../types';
import { toCustomApiPayload } from '../../utils/apiClient';
import { PhoneStatusBar } from '../PhoneStatusBar';

interface ScheduleAppProps {
  timeText: string;
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  engine: EngineConfig;
  weatherSnapshot?: WeatherSnapshot;
  schedules: ScheduleItem[];
  fixedRoutines: FixedRoutineItem[];
  onBack: () => void;
  onSaveSchedules: (next: ScheduleItem[]) => void;
  onSaveFixedRoutines: (next: FixedRoutineItem[]) => void;
}

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function parseMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function isCharacterOnlineBySchedule(
  fixedRoutines: FixedRoutineItem[],
  characterId: string,
  now: Date = new Date()
): { online: boolean; activeActivity?: string } {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const charRoutines = fixedRoutines.filter((r) => r.characterId === characterId);

  for (const r of charRoutines) {
    if (r.kind !== 'sleep') continue;
    const startMin = parseMinutes(r.startTime);
    const endMin = parseMinutes(r.endTime);
    const inSleep =
      startMin <= endMin
        ? nowMin >= startMin && nowMin < endMin
        : nowMin >= startMin || nowMin < endMin;
    if (inSleep) {
      return { online: false, activeActivity: r.title };
    }
  }
  return { online: true };
}

const WEEK_CHARS = ['日', '一', '二', '三', '四', '五', '六'];

export const ScheduleApp: React.FC<ScheduleAppProps> = ({
  timeText,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  engine,
  weatherSnapshot,
  schedules,
  fixedRoutines,
  onBack,
  onSaveSchedules,
  onSaveFixedRoutines,
}) => {
  const todayKey = toDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [activeTab, setActiveTab] = useState<'schedule' | 'routine'>('schedule');
  const [generating, setGenerating] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Add / Edit Schedule Modal state
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [schTitle, setSchTitle] = useState('');
  const [schStartTime, setSchStartTime] = useState('10:00');
  const [schDuration, setSchDuration] = useState('60');
  const [schLocation, setSchLocation] = useState('');
  const [schMonologue, setSchMonologue] = useState('');
  const [schImportance, setSchImportance] = useState<'normal' | 'important'>('normal');

  // Add / Edit Fixed Routine Modal state
  const [showRoutineModal, setShowRoutineModal] = useState(false);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [rtTitle, setRtTitle] = useState('');
  const [rtStartTime, setRtStartTime] = useState('23:30');
  const [rtEndTime, setRtEndTime] = useState('07:30');
  const [rtKind, setRtKind] = useState<'sleep' | 'activity'>('sleep');

  const selectedDateObj = useMemo(() => parseDateKey(selectedDateKey), [selectedDateKey]);

  const weekDays = useMemo(() => {
    const arr: Array<{ key: string; dayNum: number; weekLabel: string }> = [];
    for (let offset = -3; offset <= 3; offset++) {
      const d = new Date(selectedDateObj);
      d.setDate(d.getDate() + offset);
      arr.push({
        key: toDateKey(d),
        dayNum: d.getDate(),
        weekLabel: WEEK_CHARS[d.getDay()],
      });
    }
    return arr;
  }, [selectedDateObj]);

  const daySchedules = useMemo(
    () =>
      schedules
        .filter(
          (s) => s.characterId === activeCharacter.id && s.dateStr === selectedDateKey
        )
        .sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime)),
    [schedules, activeCharacter.id, selectedDateKey]
  );

  const charRoutines = useMemo(
    () =>
      fixedRoutines
        .filter((r) => r.characterId === activeCharacter.id)
        .sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime)),
    [fixedRoutines, activeCharacter.id]
  );

  const onlineState = isCharacterOnlineBySchedule(fixedRoutines, activeCharacter.id);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2400);
  };

  const shiftSelectedDay = (delta: number) => {
    const d = parseDateKey(selectedDateKey);
    d.setDate(d.getDate() + delta);
    setSelectedDateKey(toDateKey(d));
  };

  const handleClearToday = () => {
    onSaveSchedules(
      schedules.filter(
        (s) => !(s.characterId === activeCharacter.id && s.dateStr === selectedDateKey)
      )
    );
    flashToast('已清空当天日程');
  };

  const handleGenerateAiSchedule = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const routineHints = charRoutines
        .map((r) => `${r.startTime}-${r.endTime} ${r.title} (${r.kind === 'sleep' ? '睡眠离线' : '固定活动'})`)
        .join('；');
      const memoryHints = memories
        .filter((m) => m.enabled && m.characterId === activeCharacter.id)
        .slice(0, 4)
        .map((m) => m.content)
        .join('；');
      const wbHints = worldbook
        .filter((w) => w.enabled && w.characterId === activeCharacter.id)
        .slice(0, 2)
        .map((w) => w.title)
        .join('、');

      const res = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterName: activeCharacter.name,
          characterPersona: `${activeCharacter.relationship}。${activeCharacter.persona.slice(0, 240)}`,
          userName: userPersona.name,
          dateStr: selectedDateKey,
          fixedRoutines: charRoutines,
          routinesText: routineHints || '00:00-07:30 休息',
          recentContext: `${memoryHints} ${wbHints}`.trim(),
          weatherText: weatherSnapshot
            ? `${weatherSnapshot.conditionText} ${weatherSnapshot.tempC}°C`
            : '微凉晴天',
          customConfig: toCustomApiPayload(engine),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成失败');
      const items = Array.isArray(data.items) ? data.items : [];
      if (items.length === 0) throw new Error('未能生成日程条目');

      const created: ScheduleItem[] = items.map(
        (
          it: {
            startTime?: string;
            durationMin?: number;
            title?: string;
            location?: string;
            monologue?: string;
            importance?: 'normal' | 'important';
            iconKind?: 'sleep' | 'work' | 'meal' | 'leisure' | 'study';
          },
          idx: number
        ) => ({
          id: `sch_ai_${Date.now()}_${idx}`,
          characterId: activeCharacter.id,
          dateStr: selectedDateKey,
          startTime: String(it.startTime || '09:00').slice(0, 5),
          durationMin: Math.max(15, Number(it.durationMin) || 60),
          title: String(it.title || '日常安排'),
          location: it.location ? String(it.location) : undefined,
          monologue: it.monologue ? String(it.monologue) : undefined,
          importance: it.importance === 'important' ? 'important' : 'normal',
          iconKind: it.iconKind || 'work',
          source: 'ai',
        })
      );

      const others = schedules.filter(
        (s) => !(s.characterId === activeCharacter.id && s.dateStr === selectedDateKey)
      );
      onSaveSchedules([...others, ...created]);
      flashToast(`已为 ${activeCharacter.name} 生成今日日程`);
    } catch (err) {
      flashToast(err instanceof Error ? err.message : '生成失败，请重试');
    } finally {
      setGenerating(false);
    }
  };

  const openAddSchedule = () => {
    setEditingScheduleId(null);
    setSchTitle('');
    setSchStartTime('10:00');
    setSchDuration('60');
    setSchLocation('');
    setSchMonologue('');
    setSchImportance('normal');
    setShowScheduleModal(true);
  };

  const openEditSchedule = (item: ScheduleItem) => {
    setEditingScheduleId(item.id);
    setSchTitle(item.title);
    setSchStartTime(item.startTime);
    setSchDuration(String(item.durationMin));
    setSchLocation(item.location || '');
    setSchMonologue(item.monologue || '');
    setSchImportance(item.importance || 'normal');
    setShowScheduleModal(true);
  };

  const handleSaveScheduleModal = () => {
    if (!schTitle.trim()) return;
    const durationNum = Math.max(10, Math.min(720, parseInt(schDuration, 10) || 60));
    if (editingScheduleId) {
      onSaveSchedules(
        schedules.map((s) =>
          s.id === editingScheduleId
            ? {
                ...s,
                title: schTitle.trim(),
                startTime: schStartTime || '10:00',
                durationMin: durationNum,
                location: schLocation.trim() || undefined,
                monologue: schMonologue.trim() || undefined,
                importance: schImportance,
              }
            : s
        )
      );
    } else {
      const fresh: ScheduleItem = {
        id: `sch_${Date.now()}`,
        characterId: activeCharacter.id,
        dateStr: selectedDateKey,
        startTime: schStartTime || '10:00',
        durationMin: durationNum,
        title: schTitle.trim(),
        location: schLocation.trim() || undefined,
        monologue: schMonologue.trim() || undefined,
        importance: schImportance,
        iconKind: 'leisure',
        source: 'manual',
      };
      onSaveSchedules([...schedules, fresh]);
    }
    setShowScheduleModal(false);
    flashToast('日程已保存');
  };

  const openAddRoutine = () => {
    setEditingRoutineId(null);
    setRtTitle('');
    setRtStartTime('23:00');
    setRtEndTime('07:00');
    setRtKind('sleep');
    setShowRoutineModal(true);
  };

  const openEditRoutine = (r: FixedRoutineItem) => {
    setEditingRoutineId(r.id);
    setRtTitle(r.title);
    setRtStartTime(r.startTime);
    setRtEndTime(r.endTime);
    setRtKind(r.kind);
    setShowRoutineModal(true);
  };

  const handleSaveRoutineModal = () => {
    if (!rtTitle.trim()) return;
    if (editingRoutineId) {
      onSaveFixedRoutines(
        fixedRoutines.map((r) =>
          r.id === editingRoutineId
            ? {
                ...r,
                title: rtTitle.trim(),
                startTime: rtStartTime || '00:00',
                endTime: rtEndTime || '07:00',
                kind: rtKind,
              }
            : r
        )
      );
    } else {
      const fresh: FixedRoutineItem = {
        id: `rt_${Date.now()}`,
        characterId: activeCharacter.id,
        title: rtTitle.trim(),
        startTime: rtStartTime || '00:00',
        endTime: rtEndTime || '07:00',
        kind: rtKind,
      };
      onSaveFixedRoutines([...fixedRoutines, fresh]);
    }
    setShowRoutineModal(false);
    flashToast('固定作息已更新');
  };

  const renderIconGlyph = (item: ScheduleItem) => {
    if (item.iconKind === 'sleep' || item.title.includes('睡') || item.title.includes('休息')) {
      return <Moon className="w-3.5 h-3.5 text-[#8A8F99]" />;
    }
    if (item.iconKind === 'meal' || item.title.includes('餐') || item.title.includes('吃') || item.title.includes('茶')) {
      return <Utensils className="w-3.5 h-3.5 text-[#8A8F99]" />;
    }
    if (item.iconKind === 'study' || item.title.includes('书') || item.title.includes('笔记')) {
      return <BookOpen className="w-3.5 h-3.5 text-[#8A8F99]" />;
    }
    if (item.iconKind === 'leisure' || item.title.includes('散步') || item.title.includes('猫')) {
      return <Coffee className="w-3.5 h-3.5 text-[#8A8F99]" />;
    }
    return <Briefcase className="w-3.5 h-3.5 text-[#8A8F99]" />;
  };

  return (
    <div className="flex-1 flex flex-col bg-white text-[#767B85] overflow-hidden relative">
      {/* Top Pure-White Header */}
      <div className="bg-white border-b border-[#ECEEF2] shrink-0">
        <PhoneStatusBar timeText={timeText} tone="dark" />
        <div className="h-[48px] px-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="返回桌面"
              className="w-9 h-9 flex items-center justify-center text-[#787D87] hover:bg-[#F5F6F8] rounded-full transition-colors shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h1 className="text-[15px] font-semibold text-[#686D77] truncate">
              角色日程
            </h1>
            <span className="inline-flex items-center gap-1 ml-1 px-2 py-0.5 rounded-full bg-[#F6F7F9] text-[10.5px] text-[#8E939D]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  onlineState.online ? 'bg-emerald-500' : 'bg-[#C4C8D0]'
                }`}
              />
              {onlineState.online ? '在线' : '离线'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleClearToday}
              className="text-xs text-[#9EA3AD] hover:text-[#70757F] px-2 py-1 rounded-lg transition-colors"
            >
              清空今日
            </button>
            <button
              type="button"
              onClick={() => flashToast('已保存当前日程表')}
              className="h-8 px-3.5 rounded-full bg-[#F5F6F8] hover:bg-[#ECEEF2] text-[#70757F] text-xs font-medium transition-colors"
            >
              保存
            </button>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="mx-4 mt-2.5 px-3.5 py-2 rounded-2xl bg-[#F5F6F8] border border-[#E7E9EE] text-xs text-[#70757F] flex items-center gap-1.5 shrink-0 animate-bubble-pop">
          <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Date Header + Week Strip */}
      <div className="px-5 pt-3.5 pb-2.5 bg-white shrink-0 space-y-3">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[11px] tracking-[0.22em] text-[#B0B5BE]">
              {selectedDateObj.getFullYear()}
            </div>
            <div className="flex items-baseline gap-1 mt-0.5 leading-none">
              <span className="text-[30px] font-light tracking-tight text-[#6C717B] font-serif tabular-nums">
                {selectedDateObj.getMonth() + 1}.{String(selectedDateObj.getDate()).padStart(2, '0')}
              </span>
              <span className="text-sm text-[#9CA1AB]">
                /{WEEK_CHARS[selectedDateObj.getDay()]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedDateKey(todayKey)}
              className="h-7 px-3 rounded-full bg-[#F4F5F7] hover:bg-[#EAECF0] text-[11.5px] text-[#8E939D] transition-colors"
            >
              {selectedDateKey === todayKey ? timeText : 'today'}
            </button>
            <button
              type="button"
              aria-label="前一天"
              onClick={() => shiftSelectedDay(-1)}
              className="w-7 h-7 rounded-full bg-[#F4F5F7] hover:bg-[#EAECF0] text-[#8E939D] flex items-center justify-center"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="后一天"
              onClick={() => shiftSelectedDay(1)}
              className="w-7 h-7 rounded-full bg-[#F4F5F7] hover:bg-[#EAECF0] text-[#8E939D] flex items-center justify-center"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 7-Day Circle Picker */}
        <div className="grid grid-cols-7 gap-1 pt-0.5">
          {weekDays.map((d) => {
            const isSelected = d.key === selectedDateKey;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedDateKey(d.key)}
                className={`h-11 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isSelected
                    ? 'bg-[#464952] text-white shadow-xs'
                    : 'hover:bg-[#F5F6F8] text-[#8A8F99]'
                }`}
              >
                <span
                  className={`text-[10px] leading-none ${
                    isSelected ? 'text-white/75' : 'text-[#B2B7C0]'
                  }`}
                >
                  {d.weekLabel}
                </span>
                <span className="text-[12px] font-medium tabular-nums leading-none">
                  {d.dayNum}
                </span>
              </button>
            );
          })}
        </div>

        {/* Two-Tab Pill Switcher (日程 | 固定作息) */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`h-10 rounded-[18px] text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
              activeTab === 'schedule'
                ? 'bg-[#464952] text-white border-[#464952]'
                : 'bg-[#F8F9FB] text-[#8D929C] border-[#ECEEF2] hover:bg-[#F2F3F6]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>日程</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('routine')}
            className={`h-10 rounded-[18px] text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
              activeTab === 'routine'
                ? 'bg-[#464952] text-white border-[#464952]'
                : 'bg-[#F8F9FB] text-[#8D929C] border-[#ECEEF2] hover:bg-[#F2F3F6]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>固定作息</span>
          </button>
        </div>
      </div>

      {/* Scrollable Main Area */}
      <div className="flex-1 overflow-y-auto px-5 py-2.5 phone-scroll pb-6">
        {activeTab === 'schedule' ? (
          <div className="space-y-3">
            {/* Action Row: AI Generate + Add Schedule */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateAiSchedule}
                className="h-9 rounded-[16px] bg-[#F6F7F9] hover:bg-[#ECEEF2] border border-[#E9ECF1] text-xs text-[#727781] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{generating ? '生成中…' : '生成今日日程'}</span>
              </button>
              <button
                type="button"
                onClick={openAddSchedule}
                className="h-9 rounded-[16px] bg-white hover:bg-[#F7F8FA] border border-[#E6E8EE] text-xs text-[#727781] flex items-center justify-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加日程</span>
              </button>
            </div>

            {daySchedules.length === 0 ? (
              <div className="rounded-[26px] bg-[#F8F9FB] border border-[#ECEEF2] p-7 text-center space-y-2">
                <div className="text-xs text-[#8D929C]">这一天还没有安排记录</div>
                <p className="text-[11px] text-[#B0B5BE]">
                  可点上方“生成今日日程”，或手动添加 {activeCharacter.name} 的行程
                </p>
              </div>
            ) : (
              <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[5px] before:top-4 before:bottom-4 before:w-[1px] before:bg-[#ECEEF2]">
                {daySchedules.map((item) => (
                  <div key={item.id} className="relative">
                    {/* Timeline Node Dot */}
                    <span
                      className={`absolute -left-5 top-4 w-[11px] h-[11px] rounded-full border-2 border-white ${
                        item.importance === 'important' ? 'bg-[#7A7F8A]' : 'bg-[#D0D4DC]'
                      }`}
                    />

                    <div className="rounded-[24px] bg-[#F8F9FB] border border-[#ECEEF2] p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {item.importance === 'important' && (
                              <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                            )}
                            <h3 className="text-[13px] font-medium text-[#6C717B] leading-snug">
                              {item.title}
                            </h3>
                          </div>
                          {item.location && (
                            <div className="flex items-center gap-1 text-[11px] text-[#9EA3AD] mt-1">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{item.location}</span>
                            </div>
                          )}
                        </div>

                        <div className="w-7 h-7 rounded-full bg-white border border-[#ECEEF2] flex items-center justify-center shrink-0">
                          {renderIconGlyph(item)}
                        </div>
                      </div>

                      {item.monologue && (
                        <div className="rounded-[14px] bg-[#F1F2F6] px-3 py-1.5 text-[11.5px] italic text-[#8D929C]">
                          “{item.monologue}”
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-0.5">
                        <div className="text-[11px] text-[#A2A7B0] tabular-nums flex items-center gap-2">
                          <span>{item.startTime}</span>
                          <span>{item.durationMin}min</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="编辑日程"
                            onClick={() => openEditSchedule(item)}
                            className="p-1 text-[#A4A9B2] hover:text-[#6E737D] rounded-lg"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="删除日程"
                            onClick={() =>
                              onSaveSchedules(schedules.filter((s) => s.id !== item.id))
                            }
                            className="p-1 text-[#A4A9B2] hover:text-rose-400 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Fixed Routines Tab */
          <div className="space-y-2.5">
            {charRoutines.map((rt) => (
              <div
                key={rt.id}
                className="rounded-[22px] bg-[#F8F9FB] border border-[#ECEEF2] px-4 py-3.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="text-xs text-[#9EA3AD] tabular-nums shrink-0">
                    {rt.startTime} - {rt.endTime}
                  </span>
                  <span className="text-[13px] font-medium text-[#6C717B] truncate">
                    {rt.title}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 rounded-lg bg-white border border-[#E8EAEF] text-[10px] tracking-wider text-[#9DA2AC]">
                    {rt.kind === 'sleep' ? 'ZZ' : 'ACT'}
                  </span>
                  <button
                    type="button"
                    aria-label="编辑作息"
                    onClick={() => openEditRoutine(rt)}
                    className="p-1.5 text-[#A4A9B2] hover:text-[#6E737D]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="删除作息"
                    onClick={() =>
                      onSaveFixedRoutines(fixedRoutines.filter((x) => x.id !== rt.id))
                    }
                    className="p-1.5 text-[#A4A9B2] hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={openAddRoutine}
              className="w-full h-12 rounded-[22px] bg-white hover:bg-[#F8F9FB] border border-[#E6E8EE] text-xs font-medium text-[#757A84] flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>添加固定作息</span>
            </button>

            <div className="rounded-[20px] bg-[#F7F8FA] border border-[#ECEEF2] px-4 py-3 text-[11px] leading-relaxed text-[#9EA3AD] space-y-1">
              <div>
                <span className="text-[#7E838D] font-medium">优先级 — </span>
                生成日程 &gt; 固定作息 &gt; 人设自由发挥
              </div>
              <div>
                <span className="text-[#7E838D] font-medium">状态 — </span>
                固定睡眠时段微信显示灰点离线，其余活动时段显示绿点在线
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Schedule Modal (Ref Image 3 Left) */}
      {showScheduleModal && (
        <div
          className="absolute inset-0 z-40 bg-black/25 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowScheduleModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-[34px] bg-white p-5 shadow-2xl border border-[#ECEEF2] space-y-3.5 animate-bubble-pop"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="text-xs text-[#9EA3AD] hover:text-[#6E737D] px-1 py-1"
              >
                取消
              </button>
              <div className="text-center">
                <div className="text-[14px] font-semibold text-[#6C717B]">
                  {editingScheduleId ? '编辑日程' : '添加日程'}
                </div>
                <div className="text-[10.5px] text-[#B0B5BE] tabular-nums">{selectedDateKey}</div>
              </div>
              <button
                type="button"
                onClick={handleSaveScheduleModal}
                className="text-xs font-semibold text-[#646973] hover:text-[#484C54] px-1 py-1"
              >
                确定
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-[#9EA3AD] mb-1">在做什么</label>
                <input
                  type="text"
                  value={schTitle}
                  onChange={(e) => setSchTitle(e.target.value)}
                  placeholder="整理学生会资料、泡茶、看书…"
                  className="w-full h-10 px-3.5 rounded-[16px] bg-[#F5F6F8] text-xs text-[#6E737D] placeholder:text-[#B4B9C2] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#9EA3AD] mb-1">开始时间</label>
                  <input
                    type="time"
                    value={schStartTime}
                    onChange={(e) => setSchStartTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-[16px] bg-[#F5F6F8] text-xs text-[#6E737D] tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#9EA3AD] mb-1">时长(分钟)</label>
                  <input
                    type="number"
                    min={10}
                    max={720}
                    value={schDuration}
                    onChange={(e) => setSchDuration(e.target.value)}
                    className="w-full h-10 px-3 rounded-[16px] bg-[#F5F6F8] text-xs text-[#6E737D] tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#9EA3AD] mb-1">地点</label>
                <input
                  type="text"
                  value={schLocation}
                  onChange={(e) => setSchLocation(e.target.value)}
                  placeholder="选填"
                  className="w-full h-10 px-3.5 rounded-[16px] bg-[#F5F6F8] text-xs text-[#6E737D] placeholder:text-[#B4B9C2] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#9EA3AD] mb-1">内心独白</label>
                <input
                  type="text"
                  value={schMonologue}
                  onChange={(e) => setSchMonologue(e.target.value)}
                  placeholder="选填，一句角色的心声"
                  className="w-full h-10 px-3.5 rounded-[16px] bg-[#F5F6F8] text-xs text-[#6E737D] placeholder:text-[#B4B9C2] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#9EA3AD] mb-1.5">优先级</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSchImportance('normal')}
                    className={`h-8 px-4 rounded-full text-xs font-medium transition-colors ${
                      schImportance === 'normal'
                        ? 'bg-[#464952] text-white'
                        : 'bg-[#F5F6F8] text-[#8E939C]'
                    }`}
                  >
                    普通
                  </button>
                  <button
                    type="button"
                    onClick={() => setSchImportance('important')}
                    className={`h-8 px-4 rounded-full text-xs font-medium flex items-center gap-1 transition-colors ${
                      schImportance === 'important'
                        ? 'bg-[#464952] text-white'
                        : 'bg-[#F5F6F8] text-[#8E939C]'
                    }`}
                  >
                    <Star className="w-3 h-3" />
                    <span>重要</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Fixed Routine Modal (Ref Image 3 Right) */}
      {showRoutineModal && (
        <div
          className="absolute inset-0 z-40 bg-black/25 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowRoutineModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-[34px] bg-white p-5 shadow-2xl border border-[#ECEEF2] space-y-4 animate-bubble-pop"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowRoutineModal(false)}
                className="text-xs text-[#9EA3AD] hover:text-[#6E737D] px-1 py-1"
              >
                取消
              </button>
              <div className="text-[14px] font-semibold text-[#6C717B]">
                {editingRoutineId ? '编辑固定作息' : '添加固定作息'}
              </div>
              <button
                type="button"
                onClick={handleSaveRoutineModal}
                className="text-xs font-semibold text-[#646973] hover:text-[#484C54] px-1 py-1"
              >
                确定
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-[#9EA3AD] mb-1">事项名称</label>
                <input
                  type="text"
                  value={rtTitle}
                  onChange={(e) => setRtTitle(e.target.value)}
                  placeholder="睡觉、学生会、阅读、散步…"
                  className="w-full h-10 px-3.5 rounded-[16px] bg-[#F5F6F8] text-xs text-[#6E737D] placeholder:text-[#B4B9C2] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#9EA3AD] mb-1">开始</label>
                  <input
                    type="time"
                    value={rtStartTime}
                    onChange={(e) => setRtStartTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-[16px] bg-[#F5F6F8] text-xs text-[#6E737D] tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#9EA3AD] mb-1">结束</label>
                  <input
                    type="time"
                    value={rtEndTime}
                    onChange={(e) => setRtEndTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-[16px] bg-[#F5F6F8] text-xs text-[#6E737D] tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#9EA3AD] mb-1.5">类型</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRtKind('sleep')}
                    className={`h-8 px-4 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors ${
                      rtKind === 'sleep'
                        ? 'bg-[#464952] text-white'
                        : 'bg-[#F5F6F8] text-[#8E939C]'
                    }`}
                  >
                    <Moon className="w-3 h-3" />
                    <span>睡觉</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRtKind('activity')}
                    className={`h-8 px-4 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors ${
                      rtKind === 'activity'
                        ? 'bg-[#464952] text-white'
                        : 'bg-[#F5F6F8] text-[#8E939C]'
                    }`}
                  >
                    <Calendar className="w-3 h-3" />
                    <span>活动</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
