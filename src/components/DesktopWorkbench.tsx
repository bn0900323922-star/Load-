import React, { useMemo } from 'react';
import { BookOpen, Brain, Calendar, Download, HeartHandshake, IdCard, Maximize2, MessageCircle, Minimize2 } from 'lucide-react';
import { AppState, PhoneAppId } from '../types';
import { buildRoleplayPrompt } from '../utils/promptBuilder';
import { AvatarImg } from './AvatarImg';

interface DesktopWorkbenchProps {
  state: AppState;
  currentView: 'lock' | 'home' | PhoneAppId;
  onSelectCharacter: (id: string) => void;
  onNavigatePhone: (view: 'lock' | 'home' | PhoneAppId) => void;
  onToggleDesktopMode: () => void;
  onDownloadSingleHtml: () => void;
}

export const DesktopWorkbench: React.FC<DesktopWorkbenchProps> = ({
  state,
  currentView,
  onSelectCharacter,
  onNavigatePhone,
  onToggleDesktopMode,
  onDownloadSingleHtml,
}) => {
  const activeCharacter =
    state.characters.find((c) => c.id === state.activeCharacterId) || state.characters[0];

  const promptSnapshot = useMemo(
    () =>
      buildRoleplayPrompt(
        activeCharacter,
        state.userPersona,
        state.worldbook,
        state.memories,
        state.messages,
        state.engine
      ),
    [activeCharacter, state]
  );

  const charMessageCount = state.messages.filter(
    (m) => m.characterId === activeCharacter.id
  ).length;

  return (
    <aside className="hidden lg:flex flex-col w-[440px] xl:w-[480px] shrink-0 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-stone-900">
            角色记忆与上下文台
          </h2>
          <p className="text-sm text-stone-500 mt-1">
            所有数据实时存入本机浏览器，无需账号或服务器
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleDesktopMode}
          className="h-9 px-3 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-xs font-medium text-stone-700 flex items-center gap-1.5 shrink-0 whitespace-nowrap"
        >
          {state.settings.desktopMode === 'pure' ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span>显示工作台</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span>仅看小手机</span>
            </>
          )}
        </button>
      </div>

      {/* Character Quick Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-stone-500">当前在线角色</span>
          <span className="text-xs text-stone-500 tabular-nums">
            共 {charMessageCount} 条记录
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {state.characters.map((c) => {
            const active = c.id === activeCharacter.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCharacter(c.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                  active
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                <AvatarImg src={c.avatar} name={c.name} sizeClass="w-6 h-6" roundedClass="rounded-md" />
                <span>{c.name}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-stone-100 grid grid-cols-6 gap-1.5">
          <button
            type="button"
            onClick={() => onNavigatePhone('chat')}
            className={`py-2 px-1 rounded-xl text-[11px] font-medium flex flex-col items-center gap-1 border transition-colors ${
              currentView === 'chat'
                ? 'border-stone-900 bg-stone-50 text-stone-900'
                : 'border-stone-200 text-stone-600 hover:bg-stone-50'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span>微信</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePhone('schedule')}
            className={`py-2 px-1 rounded-xl text-[11px] font-medium flex flex-col items-center gap-1 border transition-colors ${
              currentView === 'schedule'
                ? 'border-stone-900 bg-stone-50 text-stone-900'
                : 'border-stone-200 text-stone-600 hover:bg-stone-50'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>日程</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePhone('forum')}
            className={`py-2 px-1 rounded-xl text-[11px] font-medium flex flex-col items-center gap-1 border transition-colors ${
              currentView === 'forum'
                ? 'border-stone-900 bg-stone-50 text-stone-900'
                : 'border-stone-200 text-stone-600 hover:bg-stone-50'
            }`}
          >
            <HeartHandshake className="w-4 h-4" />
            <span>2D陪伴</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePhone('character')}
            className={`py-2 px-1 rounded-xl text-[11px] font-medium flex flex-col items-center gap-1 border transition-colors ${
              currentView === 'character'
                ? 'border-stone-900 bg-stone-50 text-stone-900'
                : 'border-stone-200 text-stone-600 hover:bg-stone-50'
            }`}
          >
            <IdCard className="w-4 h-4" />
            <span>人设卡</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePhone('worldbook')}
            className={`py-2 px-1 rounded-xl text-[11px] font-medium flex flex-col items-center gap-1 border transition-colors ${
              currentView === 'worldbook'
                ? 'border-stone-900 bg-stone-50 text-stone-900'
                : 'border-stone-200 text-stone-600 hover:bg-stone-50'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>世界书</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigatePhone('memory')}
            className={`py-2 px-1 rounded-xl text-[11px] font-medium flex flex-col items-center gap-1 border transition-colors ${
              currentView === 'memory'
                ? 'border-stone-900 bg-stone-50 text-stone-900'
                : 'border-stone-200 text-stone-600 hover:bg-stone-50'
            }`}
          >
            <Brain className="w-4 h-4" />
            <span>记忆本</span>
          </button>
        </div>
      </div>

      {/* Live Memory & Worldbook Hit Monitor */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900">下一次回复将携带的记忆</h3>
          <span className="text-xs text-stone-500 tabular-nums">
            约 {promptSnapshot.estimatedChars} 字上下文
          </span>
        </div>

        <div className="space-y-2">
          <div className="text-xs text-stone-500">
            世界书触发 ({promptSnapshot.triggeredEntries.length})
          </div>
          {promptSnapshot.triggeredEntries.length === 0 ? (
            <p className="text-xs text-stone-400">当前对话未触发关键词词条</p>
          ) : (
            <div className="space-y-1.5">
              {promptSnapshot.triggeredEntries.map((item) => (
                <div
                  key={item.entry.id}
                  className="text-xs bg-stone-50 border border-stone-200/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-stone-800 truncate">{item.entry.title}</span>
                  <span className="text-[11px] text-emerald-700 shrink-0">
                    {item.matchedKeywords.join('·')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2 pt-2 border-t border-stone-100">
          <div className="text-xs text-stone-500">
            长期记忆本 ({promptSnapshot.activeMemories.length})
          </div>
          {promptSnapshot.activeMemories.length === 0 ? (
            <p className="text-xs text-stone-400">暂无生效的长期记忆</p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto phone-scroll">
              {promptSnapshot.activeMemories.map((m) => (
                <div
                  key={m.id}
                  className="text-xs bg-stone-50 border border-stone-200/80 rounded-xl px-3 py-2"
                >
                  <div className="font-medium text-stone-800">{m.title}</div>
                  <div className="text-stone-600 mt-0.5 line-clamp-2">{m.content}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Standalone Single-File Download */}
      <button
        type="button"
        onClick={onDownloadSingleHtml}
        className="w-full h-11 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
      >
        <Download className="w-4 h-4" />
        <span>打包导出为单文件小手机 (.html)</span>
      </button>
    </aside>
  );
};
