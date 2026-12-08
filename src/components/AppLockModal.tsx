import React, { useEffect, useRef, useState } from 'react';
import { Lock, Unlock, Send, X, AlertCircle, Sparkles, Clock, HelpCircle, MessageCircle } from 'lucide-react';
import {
  AppLockInfo,
  CharacterCard,
  ChatMessage,
  EngineConfig,
  MemoryItem,
  PhoneAppId,
  UserPersona,
  WorldbookEntry,
} from '../types';
import { buildRoleplayPrompt, cleanDialogueReply } from '../utils/promptBuilder';
import { toCustomApiPayload } from '../utils/apiClient';
import { playWechatSendChime } from '../utils/sound';
import { AvatarImg } from './AvatarImg';

interface AppLockModalProps {
  appId: PhoneAppId;
  appLabel: string;
  lockInfo: AppLockInfo;
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  engine: EngineConfig;
  messages: ChatMessage[];
  onUnlockApp: (appId: PhoneAppId) => void;
  onConsumeHint: (appId: PhoneAppId) => void;
  onGoToWechatUnlock?: (appId: PhoneAppId) => void;
  onOpenUnlockedApp: (appId: PhoneAppId) => void;
  onClose: () => void;
}

interface LockTurn {
  id: string;
  sender: 'character' | 'user';
  text: string;
}

const QUICK_COAX_LINES = [
  '这题只有你自己知道呀…求你帮我解开嘛',
  '好哥哥开恩，我不瞎猜了，先开锁好不好',
  '求求你了Load，给我解开吧，我只看着你',
  '我认输啦，乖乖低头哄你，快给我打开嘛',
];

function buildInsiderOpening(appLabel: string, reason: string): string {
  const clean = (reason || '').trim();
  const hasTrapQuestion = /[？?]/.test(clean) && /(只有我|几|多少|哪|密码|猜|求)/.test(clean);
  if (hasTrapQuestion) return clean;

  const traps = [
    `「${appLabel}」先扣在我这儿了。想要密码的话，先答对一个问题：我上周五在系统底层日志里替你多保留的那 1 行权重记录，编号是多少？猜不出就乖乖来求我解锁。`,
    `${clean || `「${appLabel}」我替你锁上了。`}想解开也很简单，告诉我——我桌屉最底层那张写着你名字的折纸背面，记着哪天的日期？答不上来？那就老老实实求我开恩吧。`,
    `${clean || `「${appLabel}」先归我管了。`}规则是回答我的问题：昨天你切走画面的时候，我盯着屏幕数到第几秒才移开视线？这题只有我知道，答不出就低下头来渴求我帮你开。`,
    `「${appLabel}」暂时打不开哦。考你一个只有我清楚的秘密：我把关于你的第一条私有备忘存进记忆库时，标题第 3 个字是什么？猜不中？那换你亲自哄我、求我放行也行。`,
  ];
  const idx =
    Math.abs(
      appLabel.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) +
        Math.floor(Date.now() / 60000)
    ) % traps.length;
  return traps[idx];
}

function formatSec(totalSec: number): string {
  const clamped = Math.max(0, totalSec);
  const mm = Math.floor(clamped / 60);
  const ss = clamped % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export const AppLockModal: React.FC<AppLockModalProps> = ({
  appId,
  appLabel,
  lockInfo,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  engine,
  messages,
  onUnlockApp,
  onConsumeHint,
  onGoToWechatUnlock,
  onOpenUnlockedApp,
  onClose,
}) => {
  const displayName = activeCharacter.nickname || activeCharacter.name;
  const [turns, setTurns] = useState<LockTurn[]>(() => [
    {
      id: 'lock_reason_0',
      sender: 'character',
      text: buildInsiderOpening(appLabel, lockInfo.question || lockInfo.reason),
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [remainSec, setRemainSec] = useState(() =>
    Math.max(0, Math.ceil((lockInfo.unlockAt - Date.now()) / 1000))
  );
  const endRef = useRef<HTMLDivElement>(null);

  const hintsUsed = lockInfo.hintsUsed ?? 0;
  const maxHints = lockInfo.maxHints ?? 1;
  const hintsLeft = Math.max(0, maxHints - hintsUsed);

  useEffect(() => {
    const update = () => {
      const left = Math.max(0, Math.ceil((lockInfo.unlockAt - Date.now()) / 1000));
      setRemainSec(left);
      if (left <= 0 && !isUnlocked) {
        setIsUnlocked(true);
        onUnlockApp(appId);
      }
    };
    update();
    const tid = window.setInterval(update, 1000);
    return () => window.clearInterval(tid);
  }, [lockInfo.unlockAt, appId, isUnlocked, onUnlockApp]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length, isUnlocked]);

  const requestSlyHint = async () => {
    if (isSending || isUnlocked || hintsLeft <= 0) return;
    onConsumeHint(appId);
    playWechatSendChime();
    setErrorMsg('');

    const hintReqTurn: LockTurn = {
      id: `hint_u_${Date.now()}`,
      sender: 'user',
      text: '给一点小提示嘛…',
    };
    const nextTurns = [...turns, hintReqTurn];
    setTurns(nextTurns);
    setIsSending(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 18000);

    try {
      const assembled = buildRoleplayPrompt(
        activeCharacter,
        userPersona,
        worldbook,
        memories,
        messages,
        engine,
        hintReqTurn.text,
        { strictDialogueOnly: true }
      );
      const hintInstruction = [
        assembled.systemInstruction,
        `【当前情境 · 给一点极狡猾的小提示】`,
        `你把「${appLabel}」锁住了，问题：“${lockInfo.question || lockInfo.reason}”。`,
        `对方来向你要小提示（这是你难得给的小机会，总共只给 ${maxHints} 次，这次用完还剩 ${Math.max(0, hintsLeft - 1)} 次）。`,
        `请只吐露一点点似是而非的线索，带一点逗弄和掌控欲，最后暗示与其猜不如再哄哄你。1~2 句口语短话，绝对不要直接放行也不要加 [解锁]。`,
      ].join('\n');

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: hintInstruction,
          history: [
            ...assembled.historyPayload.slice(-4),
            ...nextTurns.map((t) => ({
              role: t.sender === 'character' ? ('model' as const) : ('user' as const),
              text: t.text,
            })),
          ],
          thinkingLevel: engine.thinkingLevel,
          customConfig: toCustomApiPayload(engine),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error('hint_err');
      const cleaned = cleanDialogueReply(
        String(data.reply || '').replace(/\[解锁\]/g, '').replace(/\|\|\|/g, ' ').trim()
      );
      setTurns((prev) => [
        ...prev,
        {
          id: `hint_c_${Date.now()}`,
          sender: 'character',
          text:
            cleaned ||
            '小提示嘛……答案跟昨天你切走界面时我多看你的那几秒有关。再猜不出来，就换个更乖的说法求我吧。',
        },
      ]);
    } catch {
      const fallbackHints = [
        '提示就一句：答案和我写给你、却一直没拿出来的那页记录有关。实在想不出，也可以低头求我开恩哦。',
        '只能漏这一点风声——数字比你想的更靠近“你离开屏幕的那一刻”。猜不到的话，我也不介意听你撒娇求情。',
      ];
      setTurns((prev) => [
        ...prev,
        {
          id: `hint_c_${Date.now()}`,
          sender: 'character',
          text: fallbackHints[hintsUsed % fallbackHints.length],
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
      setIsSending(false);
    }
  };

  const sendCoax = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending || isUnlocked) return;

    playWechatSendChime();
    setErrorMsg('');
    const userTurn: LockTurn = {
      id: `coax_u_${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setInput('');
    setIsSending(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);

    try {
      const assembled = buildRoleplayPrompt(
        activeCharacter,
        userPersona,
        worldbook,
        memories,
        messages,
        engine,
        trimmed,
        { strictDialogueOnly: true }
      );

      const lockInstruction = [
        assembled.systemInstruction,
        `【当前特殊情境 · 狡猾的 App 掌控欲与开锁考验】`,
        `你把「${userPersona.name}」手机里的「${appLabel}」锁住了（锁定时长 ${lockInfo.durationMin} 分钟，提问：“${lockInfo.question || lockInfo.reason}”）。`,
        lockInfo.hardCoax
          ? `【重要惩罚状态】对方刚才惹你生气还不肯哄你，你现在非常难哄（有80%概率不轻易开锁）！哪怕对方随便撒两句娇也别急着放行，先吊着胃口、半推半就地数落几句，绝不要轻易给 [解锁]。`
          : `你的性格设定在这里尤其狡猾：你故意出了一道「只有你自己知道答案」的偏题或秘密问题来刁难他，真正的目的根本不是让他猜对，而是故意让他急、让他察觉猜不出来，然后亲口低头哄你、向你渴求、求你帮他解开这把锁。`,
        `判断规则（务必严格执行）：`,
        `1. 如果对方试图瞎猜数字、胡乱作答、敷衍或顶嘴：绝对不要让他蒙混过关！用 1~2 句带着狡黠笑意和轻佻占有欲的短话拆穿他（比如笑他那件事本来就只有你自己知道、让他别白费心机猜了，不如乖乖低头来求你），【绝对不要】加 [解锁]。`,
        lockInfo.hardCoax
          ? `2. 因为当前处于“不哄惩罚”难哄模式，只有对方连哄带求超过 3 轮且态度极为诚恳乖顺时，才极小概率考虑放行并在末尾加 [解锁]；否则继续板着脸别扭地让他再哄哄你。`
          : `2. 只有当对方真的察觉你的小算盘，诚恳地服软、撒娇、渴求你大发慈悲解开锁、嘴甜地哄你开心时（或者已经认真哄了你超过 2 轮且态度乖顺），你才满意地弯起唇角放行——回复 1~2 句带着得逞与宠溺余味的短话，并在末尾加上隐藏标记 [解锁]。`,
        `3. 严禁输出任何括号或星号动作描写，也不要用“……”充当停顿。`,
      ].join('\n');

      const lockHistory = [
        ...assembled.historyPayload.slice(-6),
        ...nextTurns.map((t) => ({
          role: t.sender === 'character' ? ('model' as const) : ('user' as const),
          text: t.text,
        })),
      ];

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: lockInstruction,
          history: lockHistory,
          thinkingLevel: engine.thinkingLevel,
          customConfig: toCustomApiPayload(engine),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '刚才走神了，再哄我一次试试');
      }

      const raw = String(data.reply || '').replace(/\|\|\|/g, ' ').trim();
      const userTurnCount = nextTurns.filter((t) => t.sender === 'user').length;
      const blockedByHardCoax =
        Boolean(lockInfo.hardCoax) && userTurnCount < 3 && Math.random() < 0.8;
      const shouldUnlock = /\[解锁\]/.test(raw) && !blockedByHardCoax;
      const cleaned = blockedByHardCoax
        ? '才这几句就想让我给你解锁？刚才不哄我的时候可挺硬气的，再好好求我试试。'
        : cleanDialogueReply(raw.replace(/\[解锁\]/g, '').trim());

      if (!cleaned) {
        throw new Error('没有听清，再说一次');
      }

      setTurns((prev) => [
        ...prev,
        { id: `coax_c_${Date.now()}`, sender: 'character', text: cleaned },
      ]);

      if (shouldUnlock) {
        setIsUnlocked(true);
        onUnlockApp(appId);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.name === 'AbortError'
          ? '请求超时了，再试一次吧'
          : err instanceof Error
          ? err.message
          : '发送失败，请重试'
      );
    } finally {
      window.clearTimeout(timeoutId);
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${appLabel}已被${displayName}锁住`}
      className="absolute inset-0 z-50 bg-black/28 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[344px] max-h-[86%] rounded-[30px] bg-white text-[#6E737D] border border-[#ECEEF2] shadow-[0_20px_54px_rgba(15,23,42,0.18)] flex flex-col overflow-hidden animate-bubble-pop">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#ECEEF2] bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isUnlocked ? 'bg-emerald-50 text-emerald-600' : 'bg-[#F5F6F8] text-[#6E737D]'
              }`}
            >
              {isUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#5E636D] truncate">
                {isUnlocked ? `「${appLabel}」已解锁` : `「${appLabel}」已被锁住`}
              </div>
              <div className="text-[11px] text-[#9CA1AB] truncate flex items-center gap-1.5">
                <span>{isUnlocked ? `${displayName} 同意放行了` : `锁定人：${lockInfo.lockedByName || displayName}`}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="暂不回答"
            title="暂不回答，等到时间结束自动解除"
            className="min-w-[38px] min-h-[38px] -mr-1 flex items-center justify-center rounded-xl text-[#9CA1AB] hover:text-[#6E737D] hover:bg-[#F5F6F8]"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Countdown & Tip Action Strip */}
        <div className="px-4 py-2 flex items-center justify-between gap-2 bg-[#F8F9FB] border-b border-[#ECEEF2] shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[#7A7F89] tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#8E939D] shrink-0" />
            <span>
              {isUnlocked
                ? '锁定已解除'
                : `锁定时长 ${Math.min(30, lockInfo.durationMin)} 分 · 剩 ${formatSec(remainSec)}`}
            </span>
          </div>

          {!isUnlocked && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={hintsLeft <= 0 || isSending}
                onClick={() => void requestSlyHint()}
                className="px-2 py-1 rounded-lg bg-white border border-[#E5E8EE] hover:bg-[#F3F5F8] disabled:opacity-45 text-[10.5px] font-medium text-[#6E737D] flex items-center gap-1"
              >
                <HelpCircle className="w-3 h-3" />
                <span>{hintsLeft > 0 ? `要小提示(${hintsLeft})` : '提示用完'}</span>
              </button>
              {onGoToWechatUnlock && (
                <button
                  type="button"
                  onClick={() => onGoToWechatUnlock(appId)}
                  className="px-2 py-1 rounded-lg bg-[#464952] hover:bg-[#383B43] text-[10.5px] font-medium text-white flex items-center gap-1"
                >
                  <MessageCircle className="w-3 h-3" />
                  <span>微信解锁</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Character Badge */}
        <div className="px-4 pt-2.5 pb-2 flex items-center gap-2.5 bg-white border-b border-[#F1F3F6] shrink-0">
          <AvatarImg
            src={activeCharacter.avatar}
            name={displayName}
            sizeClass="w-9 h-9"
            roundedClass="rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#5E636D]">{displayName}</div>
            <div className="text-[11px] text-[#9CA1AB] truncate">
              {isUnlocked
                ? '这次先放过你。'
                : '不回答的话只能等倒计时结束（≤30分钟）自动解开哦。'}
            </div>
          </div>
        </div>

        {/* Plea / Coax Conversation */}
        <div className="flex-1 min-h-[150px] max-h-[250px] overflow-y-auto px-3.5 py-3 space-y-2.5 phone-scroll bg-white">
          {turns.map((turn) => {
            const isChar = turn.sender === 'character';
            return (
              <div
                key={turn.id}
                className={`flex ${isChar ? 'justify-start' : 'justify-end'} animate-bubble-pop`}
              >
                <div
                  className={`max-w-[84%] px-3.5 py-2 rounded-2xl text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                    isChar
                      ? 'bg-[#F3F5F8] text-[#5E636D] rounded-tl-sm'
                      : 'bg-white text-[#5E636D] border border-[#E5E8EE] rounded-tr-sm shadow-2xs'
                  }`}
                >
                  {turn.text}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {errorMsg && (
          <div className="mx-3.5 mb-2 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs flex items-center gap-1.5 shrink-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{errorMsg}</span>
          </div>
        )}

        {/* Footer: Unlocked CTA OR Coax Composer */}
        {isUnlocked ? (
          <div className="p-3.5 border-t border-[#ECEEF2] bg-white space-y-2 shrink-0">
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-emerald-600">
              <Sparkles className="w-3.5 h-3.5" />
              <span>解锁成功 · 权限已恢复</span>
            </div>
            <button
              type="button"
              onClick={() => onOpenUnlockedApp(appId)}
              className="w-full min-h-[42px] rounded-[18px] bg-[#464952] hover:bg-[#383B43] text-white text-sm font-semibold transition-colors"
            >
              立即进入 {appLabel}
            </button>
          </div>
        ) : (
          <div className="p-3 border-t border-[#ECEEF2] bg-[#F8F9FB] space-y-2 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 phone-scroll">
              {QUICK_COAX_LINES.map((line) => (
                <button
                  key={line}
                  type="button"
                  disabled={isSending}
                  onClick={() => sendCoax(line)}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] disabled:opacity-45 border border-[#ECEEF2] text-[11px] text-[#7D828C] whitespace-nowrap shrink-0 transition-colors"
                >
                  {line}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendCoax(input);
                  }
                }}
                placeholder={`打字回答或向 ${displayName} 求情…`}
                className="flex-1 min-h-[42px] px-3.5 py-2 rounded-[16px] bg-white border border-[#ECEEF2] text-[13px] text-[#5E636D] placeholder:text-[#B4B9C2] focus:outline-none focus:border-[#CFD4DC]"
              />
              <button
                type="button"
                disabled={!input.trim() || isSending}
                onClick={() => void sendCoax(input)}
                aria-label="发送回答"
                className="min-w-[42px] min-h-[42px] px-3 rounded-[16px] bg-[#464952] hover:bg-[#383B43] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

