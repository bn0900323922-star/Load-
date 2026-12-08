import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Eye,
  Download,
  FileCode2,
  Upload,
  RotateCcw,
  Check,
} from 'lucide-react';
import {
  AppState,
  CharacterCard,
  ChatMessage,
  EngineConfig,
  MemoryItem,
  RpStyle,
  ThinkingPreset,
  UserPersona,
  WorldbookEntry,
} from '../../types';
import { buildRoleplayPrompt } from '../../utils/promptBuilder';
import { toCustomApiPayload } from '../../utils/apiClient';
import { generateSingleFileHtml } from '../../utils/singleFileExporter';
import { AppHeader } from '../AppHeader';

interface EngineAppProps {
  timeText: string;
  state: AppState;
  engine: EngineConfig;
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  messages: ChatMessage[];
  onBack: () => void;
  onSaveEngine: (engine: EngineConfig) => void;
  onImportState: (next: AppState) => void;
  onResetState: () => void;
}

export const EngineApp: React.FC<EngineAppProps> = ({
  timeText,
  state,
  engine,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  messages,
  onBack,
  onSaveEngine,
  onImportState,
  onResetState,
}) => {
  const [activeTab, setActiveTab] = useState<'engine' | 'backup'>('engine');
  const [showInspector, setShowInspector] = useState(false);
  const [healthState, setHealthState] = useState<'idle' | 'checking' | 'ok' | 'error'>('idle');
  const [healthMessage, setHealthMessage] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const apiMode = engine.apiMode === 'custom' ? 'custom' : 'builtin';

  const assembled = useMemo(
    () =>
      buildRoleplayPrompt(
        activeCharacter,
        userPersona,
        worldbook,
        memories,
        messages,
        engine
      ),
    [activeCharacter, userPersona, worldbook, memories, messages, engine]
  );

  const triggerBackupNotice = (msg: string) => {
    setBackupNotice(msg);
    window.setTimeout(() => setBackupNotice(''), 2600);
  };

  const handleTestConnection = async () => {
    setHealthState('checking');
    setHealthMessage('');
    try {
      const res = await fetch('/api/health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customConfig: toCustomApiPayload(engine),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '连接失败');
      setHealthState(data.configured ? 'ok' : 'error');
      setHealthMessage(
        data.configured
          ? data.mode === 'custom'
            ? `自定义接口已连通 · 模型 ${data.model}`
            : `内置接口已就绪 · 模型 ${data.model}`
          : '服务在线，请确认环境变量或自定义密钥已配置'
      );
    } catch (err) {
      setHealthState('error');
      setHealthMessage(err instanceof Error ? err.message : '无法连接到接口服务');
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
    triggerBackupNotice('已打包生成单文件 xiaoshouji-offline.html');
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xiaoshouji-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerBackupNotice('已导出 JSON 完整存档');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as AppState;
        if (!Array.isArray(parsed.characters) || parsed.characters.length === 0) {
          throw new Error('存档格式不正确');
        }
        onImportState(parsed);
        triggerBackupNotice('存档导入成功，所有角色与记忆已恢复');
      } catch {
        triggerBackupNotice('导入失败：请确认选择的是正确的 JSON 备份文件');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F8F9FB] overflow-hidden">
      <AppHeader timeText={timeText} title="引擎与导出备份" onBack={onBack} />

      <div className="px-4 pt-2.5 pb-1 bg-white border-b border-[#ECEEF2] shrink-0">
        <div className="grid grid-cols-2 gap-1.5 bg-[#F4F5F8] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('engine')}
            className={`h-8 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'engine'
                ? 'bg-white text-[#4E535E] shadow-xs'
                : 'text-[#8E939D] hover:text-[#5E636D]'
            }`}
          >
            接口与记忆引擎
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`h-8 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'backup'
                ? 'bg-white text-[#4E535E] shadow-xs'
                : 'text-[#8E939D] hover:text-[#5E636D]'
            }`}
          >
            导出与备份
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 phone-scroll pb-6">
        {activeTab === 'engine' ? (
          <>
            {/* Connection & API Switcher */}
            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#4E535E]">接口来源模式</p>
                  <p className="text-xs text-[#9CA1AB] mt-0.5">
                    自由切换系统自带接口或填入你自己的 API
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTestConnection}
                  className="h-8 px-3 rounded-xl bg-[#464952] hover:bg-[#383B43] text-white text-xs font-medium shrink-0 transition-colors"
                >
                  {healthState === 'checking' ? '检测中…' : '测试连通'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHealthState('idle');
                    setHealthMessage('');
                    onSaveEngine({ ...engine, apiMode: 'builtin' });
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors ${
                    apiMode === 'builtin'
                      ? 'bg-[#2C2F36] text-white border-[#2C2F36]'
                      : 'bg-[#F8F9FB] text-[#6E737D] border-[#ECEEF2] hover:bg-[#F1F3F6]'
                  }`}
                >
                  系统自带接口
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHealthState('idle');
                    setHealthMessage('');
                    onSaveEngine({ ...engine, apiMode: 'custom' });
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors ${
                    apiMode === 'custom'
                      ? 'bg-[#2C2F36] text-white border-[#2C2F36]'
                      : 'bg-[#F8F9FB] text-[#6E737D] border-[#ECEEF2] hover:bg-[#F1F3F6]'
                  }`}
                >
                  自定义 API
                </button>
              </div>

              {apiMode === 'custom' ? (
                <div className="space-y-2.5 pt-1 border-t border-[#F0F2F5]">
                  <div>
                    <label className="block text-[11px] font-medium text-[#7A7F89] mb-1">
                      接口地址（OpenAI 兼容 Base URL 或留空走 Gemini 官方）
                    </label>
                    <input
                      type="text"
                      value={engine.customApiUrl || ''}
                      onChange={(e) => onSaveEngine({ ...engine, customApiUrl: e.target.value })}
                      placeholder="例如 https://api.openai.com/v1"
                      className="w-full px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E5E8EE] rounded-xl text-[#3E424B] placeholder:text-[#B4B9C2] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#7A7F89] mb-1">
                      API Key
                    </label>
                    <input
                      type="password"
                      value={engine.customApiKey || ''}
                      onChange={(e) => onSaveEngine({ ...engine, customApiKey: e.target.value })}
                      placeholder="sk-... 或 AIza..."
                      className="w-full px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E5E8EE] rounded-xl text-[#3E424B] placeholder:text-[#B4B9C2] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#7A7F89] mb-1">
                      模型名称（Model）
                    </label>
                    <input
                      type="text"
                      value={engine.customModel || ''}
                      onChange={(e) => onSaveEngine({ ...engine, customModel: e.target.value })}
                      placeholder="例如 gpt-4o-mini / deepseek-chat / gemini-2.5-flash"
                      className="w-full px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E5E8EE] rounded-xl text-[#3E424B] placeholder:text-[#B4B9C2] focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-[#9CA1AB]">
                    密钥仅保存在本地浏览器，通过服务端代理转发，兼容多数中转与 OpenAI 格式接口。
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-[#9CA1AB]">
                  当前使用系统默认内置推理通道，开箱即用，支持语音转写与实时画面识别。
                </p>
              )}

              {healthMessage && (
                <div
                  className={`text-xs flex items-center gap-1.5 px-3 py-2 rounded-xl border ${
                    healthState === 'ok'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {healthState === 'ok' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{healthMessage}</span>
                </div>
              )}
            </div>

            {/* Context & RP Assembly Controls */}
            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#8E939D] mb-1.5">
                  思考深度（入戏细腻度）
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['LOW', 'MEDIUM', 'HIGH'] as ThinkingPreset[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onSaveEngine({ ...engine, thinkingLevel: lvl })}
                      className={`py-2 text-xs font-medium rounded-xl border transition-colors ${
                        engine.thinkingLevel === lvl
                          ? 'bg-[#464952] text-white border-[#464952]'
                          : 'bg-[#F8F9FB] text-[#7A7F89] border-[#ECEEF2] hover:bg-[#F3F5F8]'
                      }`}
                    >
                      {lvl === 'LOW' ? '快速响应' : lvl === 'MEDIUM' ? '均衡入戏' : '深度推演'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8E939D] mb-1.5">
                  语C 回复风格
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'wechat_casual', label: '纯对话无动作' },
                      { id: 'hybrid_action', label: '极简神态' },
                      { id: 'literary_rp', label: '文字RP描写' },
                    ] as Array<{ id: RpStyle; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSaveEngine({ ...engine, rpStyle: opt.id })}
                      className={`py-2 px-1 text-xs font-medium rounded-xl border transition-colors ${
                        engine.rpStyle === opt.id
                          ? 'bg-[#464952] text-white border-[#464952]'
                          : 'bg-[#F8F9FB] text-[#7A7F89] border-[#ECEEF2] hover:bg-[#F3F5F8]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <p className="text-sm font-medium text-[#6E737D]">微信多气泡分段发送</p>
                  <p className="text-xs text-[#9CA1AB]">像真人一样连续发出 1~2 条短气泡</p>
                </div>
                <button
                  type="button"
                  onClick={() => onSaveEngine({ ...engine, splitBubbles: !engine.splitBubbles })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors ${
                    engine.splitBubbles
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-[#F3F5F8] text-[#8E939D] border-[#ECEEF2]'
                  }`}
                >
                  {engine.splitBubbles ? '已开启' : '已关闭'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#8E939D] mb-1">
                    携带历史消息条数
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={80}
                    value={engine.historyLimit}
                    onChange={(e) =>
                      onSaveEngine({ ...engine, historyLimit: Number(e.target.value) || 20 })
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F8F9FB] border border-[#ECEEF2] rounded-xl text-[#6E737D] tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8E939D] mb-1">
                    世界书扫描深度
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={engine.worldbookScanDepth}
                    onChange={(e) =>
                      onSaveEngine({ ...engine, worldbookScanDepth: Number(e.target.value) || 6 })
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F8F9FB] border border-[#ECEEF2] rounded-xl text-[#6E737D] tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8E939D] mb-1">
                  附加全局指令（Prompt 末尾微调）
                </label>
                <textarea
                  rows={2}
                  value={engine.customSystemTail}
                  onChange={(e) => onSaveEngine({ ...engine, customSystemTail: e.target.value })}
                  placeholder="可选：补充当前氛围或语言习惯要求…"
                  className="w-full px-3 py-2 text-sm bg-[#F8F9FB] border border-[#ECEEF2] rounded-xl text-[#6E737D] placeholder:text-[#B4B9C2] focus:outline-none"
                />
              </div>
            </div>

            {/* Live Context Prompt Inspector */}
            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#6E737D]">上下文装配预览</p>
                  <p className="text-xs text-[#9CA1AB] mt-0.5 tabular-nums">
                    命中世界书 {assembled.triggeredEntries.length} 条 · 激活记忆{' '}
                    {assembled.activeMemories.length} 条 · 约 {assembled.estimatedChars} 字
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInspector(!showInspector)}
                  className="h-9 px-3 rounded-xl border border-[#ECEEF2] text-xs font-medium text-[#7A7F89] hover:bg-[#F8F9FB] flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showInspector ? '收起' : '查看全文'}</span>
                </button>
              </div>

              {showInspector && (
                <pre className="mt-2 p-3 bg-[#F8F9FB] border border-[#ECEEF2] text-[#7A7F89] text-[11px] leading-relaxed rounded-xl overflow-x-auto whitespace-pre-wrap font-mono max-h-72 overflow-y-auto">
                  {assembled.systemInstruction}
                </pre>
              )}
            </div>
          </>
        ) : (
          <>
            {backupNotice && (
              <div className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{backupNotice}</span>
              </div>
            )}

            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3F5F8] text-[#6E737D] border border-[#ECEEF2] flex items-center justify-center shrink-0">
                  <FileCode2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#6E737D]">
                    导出单文件小手机（.html）
                  </h2>
                  <p className="text-xs text-[#9CA1AB] leading-relaxed mt-1">
                    把当前所有角色人设卡、世界书、长期记忆、聊天记录、壁纸和界面打包成单个 HTML 文件，存进手机本地即可离线打开。
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadSingleHtml}
                className="w-full h-11 rounded-xl bg-[#464952] hover:bg-[#383B43] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>下载单文件小手机 (.html)</span>
              </button>
            </div>

            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-semibold text-[#6E737D]">本地数据存档</h2>
              <p className="text-xs text-[#9CA1AB] leading-relaxed">
                所有对话、事件、记忆都会持久保留在本机浏览器和 IndexedDB 中，刷新或关闭网页均不会丢失。建议更换设备前导出 JSON 备份。
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="h-10 rounded-xl border border-[#ECEEF2] bg-[#F8F9FB] hover:bg-[#F3F5F8] text-xs font-medium text-[#6E737D] flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>导出 JSON</span>
                </button>

                <label className="h-10 rounded-xl border border-[#ECEEF2] bg-[#F8F9FB] hover:bg-[#F3F5F8] text-xs font-medium text-[#6E737D] flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>导入存档</span>
                  <input
                    type="file"
                    accept="application/json"
                    onChange={handleImportJson}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-2.5">
              <h2 className="text-sm font-semibold text-[#6E737D]">恢复初始数据</h2>
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 h-10 rounded-xl border border-[#ECEEF2] text-xs font-medium text-[#8E939D]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetState();
                      setConfirmReset(false);
                      triggerBackupNotice('已恢复初始角色与预设数据');
                    }}
                    className="flex-1 h-10 rounded-xl bg-rose-500 text-white text-xs font-medium"
                  >
                    确认清空并重置
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full h-10 rounded-xl border border-rose-200 text-rose-500 hover:bg-rose-50 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重置所有本地数据</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
