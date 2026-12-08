import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Wallet,
  Unlink,
  Link2,
  FileSpreadsheet,
  ArrowLeftRight,
  Clock,
  X,
  CheckCircle2,
  Headset,
} from 'lucide-react';
import {
  BankServiceMessage,
  BankServiceState,
  FamilyCardInfo,
  WalletTransaction,
} from '../../types';
import { playDingDingChime, playWechatSendChime } from '../../utils/sound';
import { BankServiceCardRenderer } from './ChatCardRenderer';

export type RechargeTarget = 'wallet' | 'family_card' | 'self_card';

interface BankServicePanelProps {
  walletBalance: number;
  familyCard?: FamilyCardInfo;
  walletTransactions: WalletTransaction[];
  bankService: BankServiceState;
  onUpdateBankService: (next: BankServiceState) => void;
  onBankRecharge: (target: RechargeTarget, amount: number) => void;
  onBankUnbindFamilyCard: () => void;
  onBankRebindFamilyCard: () => void;
}

function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatClock(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const TARGET_LABELS: Record<RechargeTarget, string> = {
  wallet: '零钱包',
  family_card: '亲属卡',
  self_card: '自己的银行卡',
};

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const QUERY_WAIT_MS = 17_000;

export const BankServicePanel: React.FC<BankServicePanelProps> = ({
  walletBalance,
  familyCard,
  walletTransactions,
  bankService,
  onUpdateBankService,
  onBankRecharge,
  onBankUnbindFamilyCard,
  onBankRebindFamilyCard,
}) => {
  const [input, setInput] = useState('');
  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [rechargeTarget, setRechargeTarget] = useState<RechargeTarget>('wallet');
  const [rechargeAmountStr, setRechargeAmountStr] = useState('');
  const [rechargeError, setRechargeError] = useState('');
  const [billCountdownSec, setBillCountdownSec] = useState<number | null>(null);
  const [transferCountdownSec, setTransferCountdownSec] = useState<number | null>(null);
  const [largeConfirmPending, setLargeConfirmPending] = useState(false);

  const listEndRef = useRef<HTMLDivElement>(null);
  const latestBankRef = useRef(bankService);
  latestBankRef.current = bankService;
  const latestBalanceRef = useRef(walletBalance);
  latestBalanceRef.current = walletBalance;
  const latestTxRef = useRef(walletTransactions);
  latestTxRef.current = walletTransactions;

  const billTimerRef = useRef<number | null>(null);
  const transferTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const billDeadlineRef = useRef<number>(0);
  const transferDeadlineRef = useRef<number>(0);

  const todayStr = getTodayDateStr();
  const todayUsedCount =
    bankService.dailyRechargeDate === todayStr ? bankService.dailyRechargeCount : 0;
  const remainingToday = Math.max(0, 2 - todayUsedCount);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [bankService.messages.length, billCountdownSec, transferCountdownSec]);

  useEffect(() => {
    const tid = window.setInterval(() => {
      const now = Date.now();
      if (billDeadlineRef.current > now) {
        setBillCountdownSec(Math.ceil((billDeadlineRef.current - now) / 1000));
      } else {
        setBillCountdownSec(null);
      }
      if (transferDeadlineRef.current > now) {
        setTransferCountdownSec(Math.ceil((transferDeadlineRef.current - now) / 1000));
      } else {
        setTransferCountdownSec(null);
      }
    }, 250);
    countdownIntervalRef.current = tid;
    return () => {
      window.clearInterval(tid);
      if (billTimerRef.current) window.clearTimeout(billTimerRef.current);
      if (transferTimerRef.current) window.clearTimeout(transferTimerRef.current);
    };
  }, []);

  const appendMessages = (
    msgs: BankServiceMessage[],
    extra?: Partial<Pick<BankServiceState, 'dailyRechargeDate' | 'dailyRechargeCount'>>
  ) => {
    const cur = latestBankRef.current;
    const next: BankServiceState = {
      dailyRechargeDate: extra?.dailyRechargeDate ?? cur.dailyRechargeDate,
      dailyRechargeCount: extra?.dailyRechargeCount ?? cur.dailyRechargeCount,
      messages: [...cur.messages, ...msgs],
    };
    latestBankRef.current = next;
    onUpdateBankService(next);
  };

  const handleConfirmRecharge = () => {
    setRechargeError('');
    const amt = Number(rechargeAmountStr);
    if (!Number.isFinite(amt) || amt <= 0) {
      setRechargeError('请输入大于 0 的有效金额。');
      return;
    }
    if (amt > 150000) {
      setRechargeError('单次充值金额不能超过 ¥150,000.00（15万）。');
      return;
    }
    if (todayUsedCount >= 2) {
      setRechargeError('今日转账/充值次数已达上限（2次/天），请明日再试。');
      return;
    }

    const rounded = Number(amt.toFixed(2));
    const nextCount = todayUsedCount + 1;
    const remAfter = Math.max(0, 2 - nextCount);
    const nowTs = Date.now();
    const targetLabel = TARGET_LABELS[rechargeTarget];

    onBankRecharge(rechargeTarget, rounded);
    playDingDingChime();
    setShowRechargeModal(false);
    setRechargeAmountStr('');

    const invoiceNo = `INV${String(nowTs).slice(-8)}`;
    const orderNo = `BK${nowTs}`;

    const userMsg: BankServiceMessage = {
      id: `bk_u_${nowTs}`,
      sender: 'user',
      text: `申请向「${targetLabel}」充值 ¥${rounded.toFixed(2)}`,
      timestamp: nowTs,
    };

    const replyText =
      remAfter === 1
        ? `您好，您的「${targetLabel}」已成功充值 ¥${rounded.toFixed(
            2
          )}。系统提示：您今日还剩余 1 次转账机会。下方为本次电子发票与充值确认截图，请您核对入账状态。`
        : `您好，您的「${targetLabel}」已成功充值 ¥${rounded.toFixed(
            2
          )}。系统提示：您今日 2 次转账机会已使用完毕。下方为本次电子发票与充值确认截图，请您核对入账状态。`;

    const serviceMsg: BankServiceMessage = {
      id: `bk_s_${nowTs + 1}`,
      sender: 'service',
      text: replyText,
      timestamp: nowTs + 1,
      card: {
        kind: 'bank_receipt',
        amount: rounded,
        targetLabel,
        invoiceNo,
        orderNo,
        paidAt: nowTs,
        dailyRemainingCount: remAfter,
      },
    };

    appendMessages([userMsg, serviceMsg], {
      dailyRechargeDate: todayStr,
      dailyRechargeCount: nextCount,
    });
  };

  const handleUnbindAction = () => {
    if (!familyCard?.bound) return;
    playWechatSendChime();
    const nowTs = Date.now();
    onBankUnbindFamilyCard();
    appendMessages([
      {
        id: `bk_u_unbind_${nowTs}`,
        sender: 'user',
        text: '申请解绑亲属卡',
        timestamp: nowTs,
      },
      {
        id: `bk_s_unbind_${nowTs + 1}`,
        sender: 'service',
        text: '您好，亲属卡已为您解除绑定。规则提示：解绑后须冷却 2 天（48小时），冷却期满后方可通过客服通道重新绑定。',
        timestamp: nowTs + 1,
      },
    ]);
  };

  const handleRebindAction = () => {
    if (familyCard?.bound) return;
    playWechatSendChime();
    const nowTs = Date.now();
    const unboundAt = familyCard?.unboundAt || 0;
    const elapsed = nowTs - unboundAt;

    if (unboundAt > 0 && elapsed < TWO_DAYS_MS) {
      const remainMs = TWO_DAYS_MS - elapsed;
      const totalHours = Math.floor(remainMs / (60 * 60 * 1000));
      const days = Math.floor(totalHours / 24);
      const hours = totalHours % 24;
      const mins = Math.max(1, Math.ceil((remainMs % (60 * 60 * 1000)) / 60000));
      appendMessages([
        {
          id: `bk_u_rebind_${nowTs}`,
          sender: 'user',
          text: '申请重新绑定亲属卡',
          timestamp: nowTs,
        },
        {
          id: `bk_s_rebind_${nowTs + 1}`,
          sender: 'service',
          text: `您好，亲属卡解绑后需冷却 2 天才可重新绑定，当前仍处于冷却期内（剩余 ${days} 天 ${hours} 小时 ${mins} 分钟），请冷却期结束后再办理。`,
          timestamp: nowTs + 1,
        },
      ]);
      return;
    }

    onBankRebindFamilyCard();
    appendMessages([
      {
        id: `bk_u_rebind_${nowTs}`,
        sender: 'user',
        text: '申请重新绑定亲属卡',
        timestamp: nowTs,
      },
      {
        id: `bk_s_rebind_${nowTs + 1}`,
        sender: 'service',
        text: '您好，您的亲属卡已重新绑定成功，当前可正常使用额度进行消费。',
        timestamp: nowTs + 1,
      },
    ]);
  };

  const handleStartBillQuery = (customUserText?: string) => {
    if (billDeadlineRef.current > Date.now()) return;
    playWechatSendChime();
    const nowTs = Date.now();

    appendMessages([
      {
        id: `bk_u_bill_${nowTs}`,
        sender: 'user',
        text: customUserText || '账目查询',
        timestamp: nowTs,
      },
      {
        id: `bk_s_bill_wait_${nowTs + 1}`,
        sender: 'service',
        text: '您好，已受理账目查询请求，正在调取后台明细，请耐心等待 17 秒。',
        timestamp: nowTs + 1,
      },
    ]);

    billDeadlineRef.current = nowTs + QUERY_WAIT_MS;
    setBillCountdownSec(17);

    if (billTimerRef.current) window.clearTimeout(billTimerRef.current);
    billTimerRef.current = window.setTimeout(() => {
      billDeadlineRef.current = 0;
      setBillCountdownSec(null);
      const doneTs = Date.now();
      const txs = latestTxRef.current;
      const totalIncome = txs
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + t.amount, 0);
      const totalExpense = txs
        .filter((t) => t.type === 'expense')
        .reduce((acc, t) => acc + t.amount, 0);

      appendMessages([
        {
          id: `bk_s_bill_done_${doneTs}`,
          sender: 'service',
          text: '您好，您的账户账目明细已生成，请查收下方账目汇总图卡。',
          timestamp: doneTs,
          card: {
            kind: 'bank_bill',
            totalIncome: Number(totalIncome.toFixed(2)),
            totalExpense: Number(totalExpense.toFixed(2)),
            currentBalance: latestBalanceRef.current,
            recentItems: txs.slice(0, 5).map((t) => ({
              title: t.title,
              subtitle: t.subtitle,
              amount: t.amount,
              type: t.type,
              timestamp: t.timestamp,
            })),
          },
        },
      ]);
    }, QUERY_WAIT_MS);
  };

  const handleStartTransferQuery = (customUserText?: string) => {
    if (transferDeadlineRef.current > Date.now()) return;
    playWechatSendChime();
    const nowTs = Date.now();

    appendMessages([
      {
        id: `bk_u_trq_${nowTs}`,
        sender: 'user',
        text: customUserText || '转账查询',
        timestamp: nowTs,
      },
      {
        id: `bk_s_trq_wait_${nowTs + 1}`,
        sender: 'service',
        text: '您好，正在检索您近 5 天内的转账记录，请稍候 17 秒。',
        timestamp: nowTs + 1,
      },
    ]);

    transferDeadlineRef.current = nowTs + QUERY_WAIT_MS;
    setTransferCountdownSec(17);

    if (transferTimerRef.current) window.clearTimeout(transferTimerRef.current);
    transferTimerRef.current = window.setTimeout(() => {
      transferDeadlineRef.current = 0;
      setTransferCountdownSec(null);
      const doneTs = Date.now();
      const fiveDaysAgo = doneTs - 5 * 24 * 60 * 60 * 1000;

      const transferItems = latestTxRef.current.filter(
        (t) =>
          t.timestamp >= fiveDaysAgo &&
          (t.category === 'transfer' ||
            t.category === 'red_packet' ||
            t.category === 'recharge' ||
            t.category === 'family_card')
      );

      if (transferItems.length === 0) {
        appendMessages([
          {
            id: `bk_s_trq_empty_${doneTs}`,
            sender: 'service',
            text: '亲，暂时没有查询到您的专项项目哈',
            timestamp: doneTs,
          },
        ]);
        return;
      }

      const largeExpenseItems = latestTxRef.current.filter(
        (t) => t.timestamp >= fiveDaysAgo && t.type === 'expense' && t.amount > 30000
      );
      const maxLarge = largeExpenseItems.reduce((m, t) => Math.max(m, t.amount), 0);
      const hasLarge = maxLarge > 30000;

      const msgs: BankServiceMessage[] = [
        {
          id: `bk_s_trq_card_${doneTs}`,
          sender: 'service',
          text: '您好，已为您查询到近 5 天内的转账记录，请查看下方转账汇总图卡。',
          timestamp: doneTs,
          card: {
            kind: 'bank_transfer_list',
            transferItems: transferItems.slice(0, 8).map((t) => ({
              id: t.id,
              title: t.title,
              subtitle: t.subtitle,
              amount: t.amount,
              type: t.type,
              timestamp: t.timestamp,
            })),
            hasLargeExpenseOver30k: hasLarge,
            largeExpenseAmount: maxLarge,
          },
        },
      ];

      if (hasLarge) {
        setLargeConfirmPending(true);
        msgs.push({
          id: `bk_s_trq_warn_${doneTs + 2}`,
          sender: 'service',
          text: `【大额支出确认】系统监测到您近 5 天存在单笔超过 3 万元（¥${maxLarge.toFixed(
            2
          )}）的大额支出/转账，请确认最近是否有大额转账并核实是否为本人亲自操作？`,
          timestamp: doneTs + 2,
        });
      }

      appendMessages(msgs);
    }, QUERY_WAIT_MS);
  };

  const handleLargeExpenseAck = (confirmedBySelf: boolean) => {
    setLargeConfirmPending(false);
    playWechatSendChime();
    const nowTs = Date.now();
    appendMessages([
      {
        id: `bk_u_ack_${nowTs}`,
        sender: 'user',
        text: confirmedBySelf ? '确认是我本人操作的大额转账' : '非本人操作，需冻结核实',
        timestamp: nowTs,
      },
      {
        id: `bk_s_ack_${nowTs + 1}`,
        sender: 'service',
        text: confirmedBySelf
          ? '收到，已记录“本人确认大额交易”核验结果，账户状态正常。'
          : '已记录您的异常反馈并提交风控复核，如有需要请暂停对外转账并核对卡片额度。',
        timestamp: nowTs + 1,
      },
    ]);
  };

  const handleSendText = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput('');

    if (/(充值|充钱|转入)/.test(trimmed)) {
      playWechatSendChime();
      setShowRechargeModal(true);
      return;
    }
    if (/解绑/.test(trimmed)) {
      if (familyCard?.bound) {
        handleUnbindAction();
      } else {
        playWechatSendChime();
        const nowTs = Date.now();
        appendMessages([
          { id: `bk_u_${nowTs}`, sender: 'user', text: trimmed, timestamp: nowTs },
          {
            id: `bk_s_${nowTs + 1}`,
            sender: 'service',
            text: '您好，您名下亲属卡当前处于已解绑状态，无需重复解绑。',
            timestamp: nowTs + 1,
          },
        ]);
      }
      return;
    }
    if (/(重绑|重新绑定|绑定)/.test(trimmed)) {
      if (!familyCard?.bound) {
        handleRebindAction();
      } else {
        playWechatSendChime();
        const nowTs = Date.now();
        appendMessages([
          { id: `bk_u_${nowTs}`, sender: 'user', text: trimmed, timestamp: nowTs },
          {
            id: `bk_s_${nowTs + 1}`,
            sender: 'service',
            text: '您好，您的亲属卡当前已是绑定状态。',
            timestamp: nowTs + 1,
          },
        ]);
      }
      return;
    }
    if (/(转账查询|转账记录|转账|流水)/.test(trimmed)) {
      handleStartTransferQuery(trimmed);
      return;
    }
    if (/(账目|账单|明细|余额)/.test(trimmed)) {
      handleStartBillQuery(trimmed);
      return;
    }

    playWechatSendChime();
    const nowTs = Date.now();
    appendMessages([
      { id: `bk_u_${nowTs}`, sender: 'user', text: trimmed, timestamp: nowTs },
      {
        id: `bk_s_${nowTs + 1}`,
        sender: 'service',
        text: '您好，这里是银行人工/自助客服通道。请点击下方功能按钮办理：充值（单笔≤15万、每日限2次）、解绑/重新绑定亲属卡、账目查询或转账查询。',
        timestamp: nowTs + 1,
      },
    ]);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#F8F9FB]">
      {/* Message List */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 phone-scroll">
        {bankService.messages.map((msg) => {
          const isMe = msg.sender === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2 ${isMe ? 'flex-row-reverse' : ''} animate-bubble-pop`}
            >
              {isMe ? (
                <div className="w-8 h-8 rounded-lg bg-[#464952] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                  我
                </div>
              ) : (
                <div className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0">
                  <Headset className="w-4 h-4" />
                </div>
              )}

              <div className={`max-w-[78%] flex flex-col ${isMe ? 'items-end' : 'items-start'} gap-1.5`}>
                <div
                  className={`px-3 py-1.5 rounded-[18px] text-[12.5px] leading-[1.45] whitespace-pre-wrap break-words ${
                    isMe
                      ? 'bg-[#EEF6E4] text-[#5E636D] border border-[#E1ECD4]'
                      : 'bg-white text-[#5E636D] border border-[#ECEEF2] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.card && <BankServiceCardRenderer card={msg.card} />}
                <span className="text-[10px] text-[#B0B5BF] tabular-nums px-1">
                  {formatClock(msg.timestamp)}
                </span>
              </div>
            </div>
          );
        })}

        {(billCountdownSec !== null || transferCountdownSec !== null) && (
          <div className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-white border border-[#ECEEF2] text-[11px] text-[#7A7F89] w-fit mx-auto shadow-2xs">
            <Clock className="w-3.5 h-3.5 text-slate-600 animate-spin" />
            <span className="tabular-nums">
              {billCountdownSec !== null ? `账目检索中 ${billCountdownSec}s ` : ''}
              {transferCountdownSec !== null ? `转账检索中 ${transferCountdownSec}s` : ''}
            </span>
          </div>
        )}

        {largeConfirmPending && (
          <div className="flex items-center justify-start gap-2 pl-10">
            <button
              type="button"
              onClick={() => handleLargeExpenseAck(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-[11px] font-medium hover:bg-slate-700"
            >
              确认本人操作
            </button>
            <button
              type="button"
              onClick={() => handleLargeExpenseAck(false)}
              className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-600 text-[11px] font-medium hover:bg-rose-50"
            >
              非本人/有异常
            </button>
          </div>
        )}

        <div ref={listEndRef} />
      </div>

      {/* Customer Service Self-Service Action Strip */}
      <div className="px-2.5 pt-2 pb-1.5 bg-white border-t border-[#ECEEF2] flex items-center gap-1.5 overflow-x-auto phone-scroll shrink-0">
        <button
          type="button"
          onClick={() => {
            setRechargeError('');
            setShowRechargeModal(true);
          }}
          className="px-2.5 py-1.5 rounded-xl bg-[#F5F7FA] hover:bg-[#ECEFF5] border border-[#E5E8EE] text-[11px] font-medium text-[#5E636D] flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Wallet className="w-3.5 h-3.5 text-slate-600" />
          <span>充值 ({remainingToday}/2)</span>
        </button>

        {familyCard?.bound ? (
          <button
            type="button"
            onClick={handleUnbindAction}
            className="px-2.5 py-1.5 rounded-xl bg-[#F5F7FA] hover:bg-rose-50 border border-[#E5E8EE] text-[11px] font-medium text-[#5E636D] flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Unlink className="w-3.5 h-3.5 text-slate-600" />
            <span>解绑亲属卡</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleRebindAction}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-medium text-emerald-700 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>重新绑定亲属卡</span>
          </button>
        )}

        <button
          type="button"
          disabled={billCountdownSec !== null}
          onClick={() => handleStartBillQuery()}
          className="px-2.5 py-1.5 rounded-xl bg-[#F5F7FA] hover:bg-[#ECEFF5] disabled:opacity-50 border border-[#E5E8EE] text-[11px] font-medium text-[#5E636D] flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-slate-600" />
          <span>{billCountdownSec !== null ? `账目查询(${billCountdownSec}s)` : '账目查询'}</span>
        </button>

        <button
          type="button"
          disabled={transferCountdownSec !== null}
          onClick={() => handleStartTransferQuery()}
          className="px-2.5 py-1.5 rounded-xl bg-[#F5F7FA] hover:bg-[#ECEFF5] disabled:opacity-50 border border-[#E5E8EE] text-[11px] font-medium text-[#5E636D] flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-slate-600" />
          <span>
            {transferCountdownSec !== null ? `转账查询(${transferCountdownSec}s)` : '转账查询'}
          </span>
        </button>
      </div>

      {/* Bottom Text Composer */}
      <div className="px-2.5 py-2 bg-white border-t border-[#F1F3F6] flex items-center gap-2 shrink-0">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendText();
            }
          }}
          placeholder="输入业务关键词（充值 / 账目 / 转账查询 / 解绑）…"
          className="flex-1 min-w-0 h-10 px-3.5 rounded-2xl bg-[#F8F9FB] border border-[#ECEEF2] text-[13px] text-[#5E636D] placeholder:text-[#B4B9C2] focus:outline-none focus:border-[#CFD5DF]"
        />
        <button
          type="button"
          disabled={!input.trim()}
          onClick={handleSendText}
          className="h-10 px-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>发送</span>
        </button>
      </div>

      {/* Bank Recharge Modal */}
      {showRechargeModal && (
        <div className="absolute inset-0 z-40 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[310px] rounded-[26px] bg-white border border-[#ECEEF2] p-4 shadow-2xl space-y-3.5 animate-bubble-pop">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-[#464952]">银行客服 · 账户充值</div>
              <button
                type="button"
                onClick={() => setShowRechargeModal(false)}
                className="p-1 text-[#9CA1AB] hover:text-[#464952]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[#8E939D]">选择充值账户</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['wallet', 'family_card', 'self_card'] as RechargeTarget[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setRechargeTarget(t)}
                    className={`py-2 px-1 rounded-xl text-[11px] font-medium border transition-colors ${
                      rechargeTarget === t
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-[#F8F9FB] text-[#6E737D] border-[#ECEEF2]'
                    }`}
                  >
                    {t === 'self_card' ? '自己的卡' : TARGET_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#8E939D]">
                <span>自定义充值金额（元）</span>
                <span className="tabular-nums">单笔上限 15万 · 今日剩 {remainingToday} 次</span>
              </div>
              <input
                type="number"
                min="1"
                max="150000"
                step="0.01"
                value={rechargeAmountStr}
                onChange={(e) => {
                  setRechargeError('');
                  setRechargeAmountStr(e.target.value);
                }}
                placeholder="输入 1 ~ 150000"
                className="w-full h-11 px-3 rounded-xl bg-[#F8F9FB] border border-[#ECEEF2] text-sm font-semibold text-[#464952] tabular-nums focus:outline-none focus:border-slate-400"
              />
            </div>

            {rechargeError && (
              <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-600">
                {rechargeError}
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmRecharge}
              className="w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>确认充值并开具电子发票</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
