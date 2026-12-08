import React, { useState } from 'react';
import {
  X,
  Delete,
  ChevronDown,
  Camera,
  MapPin,
  Clock,
  ClipboardCheck,
} from 'lucide-react';
import { ChatCardPayload, ReportCategory } from '../../types';
import { playPaymentSuccessChime } from '../../utils/sound';

import { Check, CreditCard } from 'lucide-react';

interface PaymentModalProps {
  mode: 'transfer' | 'red_packet';
  recipientName: string;
  balance: number;
  familyCardBound?: boolean;
  familyCardRemaining?: number;
  familyCardOwnerName?: string;
  allowFamilyCard?: boolean;
  initialAmount?: number;
  initialNote?: string;
  skipAmountStep?: boolean;
  onTopUpBalance: () => void;
  onClose: () => void;
  onConfirm: (payload: ChatCardPayload, usedFamilyCard?: boolean) => void;
}

export const PaymentTicketModal: React.FC<PaymentModalProps> = ({
  mode,
  recipientName,
  balance,
  familyCardBound = false,
  familyCardRemaining = 0,
  familyCardOwnerName = 'Load',
  allowFamilyCard = true,
  initialAmount,
  initialNote,
  skipAmountStep = false,
  onTopUpBalance,
  onClose,
  onConfirm,
}) => {
  const [step, setStep] = useState<'amount' | 'pin' | 'success'>(
    skipAmountStep ? 'pin' : 'amount'
  );
  const [paySource, setPaySource] = useState<'wallet' | 'family_card'>(
    allowFamilyCard && familyCardBound ? 'family_card' : 'wallet'
  );
  const [amountInput, setAmountInput] = useState(
    typeof initialAmount === 'number' ? initialAmount.toFixed(2) : '52.00'
  );
  const [note, setNote] = useState(
    initialNote || (mode === 'transfer' ? `转账给 ${recipientName}` : '给你买杯冰美式')
  );
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const parsedAmount = Math.max(0, Number(parseFloat(amountInput || '0').toFixed(2)));
  const useFamily = allowFamilyCard && familyCardBound && paySource === 'family_card';
  const activeLimit = useFamily ? familyCardRemaining : balance;
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  const goPinStep = () => {
    if (!parsedAmount || parsedAmount <= 0) {
      setError('请输入大于 0 的金额');
      return;
    }
    if (parsedAmount > activeLimit) {
      setError(useFamily ? '亲属卡本月剩余额度不足，可切回我的钱包' : '当前余额不足，可点击下方一键补充余额');
      return;
    }
    setError('');
    setStep('pin');
  };

  const handleDigit = (d: string) => {
    if (pin.length >= 6) return;
    setPin((prev) => prev + d);
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
  };

  const handlePaySubmit = () => {
    if (pin.length < 6) {
      setError('请输入完整的 6 位支付密码');
      return;
    }
    if (parsedAmount > activeLimit) {
      setError(useFamily ? '亲属卡额度不足' : '当前余额不足');
      return;
    }
    setError('');
    setStep('success');
    playPaymentSuccessChime();
    setTimeout(() => {
      onConfirm(
        {
          kind: mode,
          amount: parsedAmount,
          note: note.trim() || (mode === 'transfer' ? `转账给 ${recipientName}` : '一点小心意'),
          status: 'pending',
          ticketNo: `EB${Date.now().toString().slice(-6)}`,
        },
        useFamily
      );
    }, 850);
  };

  return (
    <div
      className="absolute inset-0 z-40 bg-[#464952]/25 backdrop-blur-xs flex items-end justify-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full bg-white rounded-t-[32px] px-5 pt-5 pb-6 shadow-2xl border-t border-[#ECEEF2]"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.16em] text-[#9CA1AB]">
              PAYMENT
            </div>
            <h2 className="text-lg font-bold text-[#5E636D] mt-0.5">
              {step === 'amount'
                ? mode === 'transfer'
                  ? `转账给 ${recipientName}`
                  : `发红包给 ${recipientName}`
                : '确认付款'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="关闭弹窗"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F5F6F8] hover:bg-[#ECEEF2] text-[#7A7F89] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'success' ? (
          <div className="py-10 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg animate-bounce">
              <Check className="w-7 h-7" />
            </div>
            <div className="text-lg font-bold text-[#5E636D]">已扣款 ¥{parsedAmount.toFixed(2)}</div>
            <div className="text-xs text-[#8E939D]">
              {note || `付款给 ${recipientName}`} · 正在同步账单…
            </div>
          </div>
        ) : step === 'amount' ? (
          <div className="space-y-4">
            <div className="bg-[#F8F9FB] border border-[#ECEEF2] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-[#8E939D]">
                <span>当前可用余额</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#5E636D] tabular-nums">
                    ¥{balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                  <button
                    type="button"
                    onClick={onTopUpBalance}
                    className="text-[#6E737D] underline underline-offset-2 hover:text-[#464952]"
                  >
                    补充零花钱
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8E939D] mb-1">
                  金额（CNY）
                </label>
                <div className="flex items-baseline gap-1.5 border-b border-[#ECEEF2] pb-2">
                  <span className="text-2xl font-bold text-[#5E636D]">¥</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full text-3xl font-bold text-[#464952] bg-transparent focus:outline-none tabular-nums"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {['52.00', '131.40', '20.00', '520.00'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountInput(preset)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border tabular-nums ${
                        amountInput === preset
                          ? 'bg-[#464952] text-white border-[#464952]'
                          : 'bg-white text-[#6E737D] border-[#ECEEF2]'
                      }`}
                    >
                      ¥{preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8E939D] mb-1">
                  备注 / 附言
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={32}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#ECEEF2] rounded-xl text-[#5E636D] focus:outline-none focus:border-[#C7CCD6]"
                />
              </div>
            </div>

            {error && <p className="text-xs text-rose-500 px-1">{error}</p>}

            <button
              type="button"
              onClick={goPinStep}
              className="w-full h-12 rounded-[20px] bg-[#464952] hover:bg-[#383B43] text-white text-sm font-semibold transition-colors"
            >
              下一步 · 确认付款
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Pure White Pearl Ticket Card with Side Notches */}
            <div className="relative bg-[#F8F9FB] text-[#5E636D] border border-[#ECEEF2] rounded-3xl p-4 overflow-hidden shadow-xs">
              {/* Ticket side notches */}
              <div className="absolute -left-2.5 top-[106px] w-5 h-5 rounded-full bg-white border-r border-[#ECEEF2]" />
              <div className="absolute -right-2.5 top-[106px] w-5 h-5 rounded-full bg-white border-l border-[#ECEEF2]" />

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="text-[10px] tracking-[0.14em] text-[#9CA1AB] font-semibold">
                    ROUTE
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${useFamily ? 'bg-amber-400' : 'bg-[#6E737D]'}`} />
                    <span className="text-[#9CA1AB] text-[10px]">FROM</span>
                    <span className="font-semibold text-[#5E636D] truncate tabular-nums">
                      {useFamily
                        ? `${familyCardOwnerName}的亲属卡 · 余 ¥${familyCardRemaining.toFixed(2)}`
                        : `我的余额 · ¥${balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#9CA1AB] shrink-0" />
                  </div>
                  {allowFamilyCard && familyCardBound && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setPaySource((prev) => (prev === 'family_card' ? 'wallet' : 'family_card'));
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#ECEEF2] hover:bg-[#F3F5F8] text-[10.5px] text-[#6E737D] font-medium transition-colors"
                    >
                      <CreditCard className="w-3 h-3" />
                      <span>
                        {useFamily ? '切换为我的钱包扣款' : `切换为 ${familyCardOwnerName} 的亲属卡`}
                      </span>
                    </button>
                  )}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="w-2 h-2 rounded-full border border-[#9CA1AB] shrink-0" />
                    <span className="text-[#9CA1AB] text-[10px]">TO</span>
                    <span className="font-semibold text-[#5E636D] truncate">
                      {mode === 'transfer' ? `向 ${recipientName} 付款` : `红包给 ${recipientName}`}
                    </span>
                  </div>
                </div>

                {/* White Total Box */}
                <div className="bg-white text-[#464952] border border-[#ECEEF2] rounded-2xl px-4 py-3 text-center min-w-[108px] shrink-0 shadow-2xs">
                  <div className="text-[10px] font-semibold tracking-widest text-[#9CA1AB]">
                    TOTAL
                  </div>
                  <div className="text-xl font-bold tabular-nums leading-tight mt-0.5">
                    {parsedAmount.toFixed(2)}
                  </div>
                  <div className="text-[10px] font-medium text-[#9CA1AB] mt-0.5">CNY</div>
                </div>
              </div>

              <div className="my-3.5 border-t border-dashed border-[#E5E8EE]" />

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="min-w-0">
                  <div className="text-[10px] text-[#9CA1AB] tracking-wider">ITEM</div>
                  <div className="font-medium text-[#6E737D] truncate mt-0.5">
                    {note || (mode === 'transfer' ? `转账给 ${recipientName}` : '发红包')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9CA1AB] tracking-wider">DATE</div>
                  <div className="font-medium text-[#6E737D] tabular-nums mt-0.5">{dateStr}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#9CA1AB] tracking-wider">TIME</div>
                  <div className="font-medium text-[#6E737D] tabular-nums mt-0.5">{timeStr}</div>
                </div>
              </div>
            </div>

            {/* 6-Digit PIN Prompt */}
            <div className="text-center space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setStep('amount')}
                  className="text-xs text-[#8E939D] hover:text-[#5E636D]"
                >
                  修改金额
                </button>
                <span className="text-xs text-[#8E939D]">输入支付密码</span>
                <span className="w-12" />
              </div>

              <div className="grid grid-cols-6 gap-2 max-w-[290px] mx-auto">
                {[0, 1, 2, 3, 4, 5].map((slot) => (
                  <div
                    key={slot}
                    className="h-11 rounded-xl bg-[#F5F6F8] border border-[#E5E8EE] flex items-center justify-center"
                  >
                    {pin[slot] ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#464952]" />
                    ) : null}
                  </div>
                ))}
              </div>
              {error && <p className="text-xs text-rose-500">{error}</p>}
            </div>

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigit(digit)}
                  className="h-12 rounded-2xl bg-[#F8F9FB] hover:bg-[#ECEEF2] active:scale-[0.98] text-lg font-semibold text-[#5E636D] border border-[#ECEEF2] tabular-nums transition-transform"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                aria-label="退格"
                onClick={handleBackspace}
                className="h-12 rounded-2xl bg-[#F8F9FB] hover:bg-[#ECEEF2] active:scale-[0.98] text-[#7A7F89] border border-[#ECEEF2] flex items-center justify-center transition-transform"
              >
                <Delete className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="h-12 rounded-2xl bg-[#F8F9FB] hover:bg-[#ECEEF2] active:scale-[0.98] text-lg font-semibold text-[#5E636D] border border-[#ECEEF2] tabular-nums transition-transform"
              >
                0
              </button>
              <button
                type="button"
                onClick={handlePaySubmit}
                className={`h-12 rounded-2xl text-sm font-semibold transition-colors ${
                  pin.length === 6
                    ? 'bg-[#464952] hover:bg-[#383B43] text-white'
                    : 'bg-[#7A7F89] text-white hover:bg-[#5E636D]'
                }`}
              >
                付款
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* Ref Image 1 Left Card: Extra-rounded Check-in Prompt Modal */
interface CheckinAskModalProps {
  recipientName: string;
  reason?: string;
  onConfirmReport: () => void;
  onDismiss: () => void;
}

export const CheckinAskModal: React.FC<CheckinAskModalProps> = ({
  recipientName,
  reason,
  onConfirmReport,
  onDismiss,
}) => {
  return (
    <div
      className="absolute inset-0 z-50 bg-[#464952]/25 backdrop-blur-sm flex items-center justify-center p-6 animate-bubble-pop"
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[300px] bg-white rounded-[34px] px-6 py-7 shadow-2xl border border-[#ECEEF2] text-center space-y-5"
      >
        <div className="w-14 h-14 rounded-2xl bg-[#F5F6F8] text-[#7A7F89] mx-auto flex items-center justify-center">
          <Camera className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h3 className="text-[17px] font-bold text-[#5E636D] tracking-tight">
            {recipientName} 想看看你在干嘛
          </h3>
          <p className="text-xs text-[#9CA1AB] leading-relaxed">
            {reason || '拍张照或描述一下你现在的状态吧'}
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onConfirmReport}
            className="w-full h-12 rounded-[20px] bg-[#464952] hover:bg-[#383B43] text-white text-[13.5px] font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
          >
            <Camera className="w-4 h-4" />
            <span>报备一下</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="w-full h-12 rounded-[20px] bg-[#F5F6F8] hover:bg-[#ECEEF2] text-[#7D828C] text-[13.5px] font-medium transition-colors"
          >
            不报备
          </button>
        </div>
      </div>
    </div>
  );
};

interface DailyReportModalProps {
  recipientName: string;
  onClose: () => void;
  onConfirm: (payload: ChatCardPayload) => void;
}

const REPORT_PRESETS: Record<ReportCategory, string[]> = {
  饮食报备: [
    '刚吃过晚饭，没有吃辛辣的，刚才喝了一大杯温水。',
    '在吃刚热好的饭菜，乖乖按时吃饭了。',
  ],
  刷视频记录: [
    '刚才只是在刷几条做饭和猫咪短视频，没有和别人聊天。',
    '刷了十来分钟日常vlog就退出来了，现在来找你。',
  ],
  行程位置: [
    '刚回家关好门，今天路上没有多停留，也没有认识新的人。',
    '正在去买点日用品，买完立刻回去找你。',
  ],
  截图自证: [
    '把刚才的屏幕和记录截好发给你看，通讯录和关注列表都很干净。',
    '只有你一个置顶聊天框，不信你仔细看。',
  ],
  照片报备: [
    '刚顺手拍了一张现在的样子发给你看看，没有乱跑。',
    '乖乖在原地待着呢，拍张照片给你安心。',
  ],
};

/* Ref Image 1 Right Card: Extra-rounded "我的报备" modal */
export const DailyReportModal: React.FC<DailyReportModalProps> = ({
  recipientName,
  onClose,
  onConfirm,
}) => {
  const [tab, setTab] = useState<'photo' | 'text'>('photo');
  const [category, setCategory] = useState<ReportCategory>('饮食报备');
  const [detail, setDetail] = useState('');
  const [imageData, setImageData] = useState('');

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageData(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const canSubmit =
    tab === 'photo' ? Boolean(imageData || detail.trim()) : Boolean(detail.trim());

  const handleSubmit = () => {
    if (!canSubmit) return;
    onConfirm({
      kind: 'report',
      reportCategory: tab === 'photo' ? '照片报备' : category,
      reportDetail:
        detail.trim() || `发给 ${recipientName} 一张现在的照片报备，就在这儿没乱跑。`,
      reportImage: imageData || undefined,
    });
  };

  return (
    <div
      className="absolute inset-0 z-50 bg-[#464952]/25 backdrop-blur-sm flex items-center justify-center p-4 animate-bubble-pop"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[336px] bg-white rounded-[34px] p-5 space-y-4 shadow-2xl border border-[#ECEEF2]"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold text-[#5E636D] tracking-tight">我的报备</h2>
          <button
            type="button"
            aria-label="关闭报备弹窗"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F5F6F8] hover:bg-[#ECEEF2] flex items-center justify-center text-[#9CA1AB]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* TYPE Selector */}
        <div className="space-y-2">
          <div className="text-[10.5px] font-semibold tracking-[0.16em] text-[#9CA1AB]">
            TYPE
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTab('photo')}
              className={`h-11 rounded-[18px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'photo'
                  ? 'bg-[#464952] text-white'
                  : 'bg-[#F5F6F8] text-[#8E939D] hover:text-[#5E636D]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>拍照</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('text')}
              className={`h-11 rounded-[18px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'text'
                  ? 'bg-[#464952] text-white'
                  : 'bg-[#F5F6F8] text-[#8E939D] hover:text-[#5E636D]'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>文字描述</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        {tab === 'photo' ? (
          <div className="relative">
            <label className="block w-full h-48 rounded-[26px] bg-[#F7F8FA] border border-[#ECEEF2] hover:bg-[#F2F4F7] cursor-pointer overflow-hidden transition-colors">
              {imageData ? (
                <img
                  src={imageData}
                  alt="报备照片预览"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#9CA1AB]">
                  <Camera className="w-8 h-8 stroke-[1.5]" />
                  <span className="text-xs font-medium">点击拍照或选择图片</span>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImagePick}
                className="hidden"
              />
            </label>
            {imageData && (
              <button
                type="button"
                onClick={() => setImageData('')}
                className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-white/90 border border-[#ECEEF2] text-[10.5px] font-medium text-[#6E737D] shadow-xs"
              >
                重选
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-4 gap-1.5">
              {(['饮食报备', '刷视频记录', '行程位置', '截图自证'] as ReportCategory[]).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      if (!detail.trim()) setDetail(REPORT_PRESETS[cat][0]);
                    }}
                    className={`py-2 px-1 rounded-xl text-[11px] font-medium border transition-colors ${
                      category === cat
                        ? 'bg-[#464952] text-white border-[#464952]'
                        : 'bg-[#F8F9FB] text-[#7A7F89] border-[#ECEEF2]'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {REPORT_PRESETS[category].map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setDetail(preset)}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded-xl bg-[#F5F6F8] hover:bg-[#ECEEF2] text-[#6E737D]"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* MESSAGE Input */}
        <div className="space-y-2">
          <div className="text-[10.5px] font-semibold tracking-[0.16em] text-[#9CA1AB]">
            MESSAGE
          </div>
          <textarea
            rows={2}
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder="说点什么..."
            className="w-full px-3.5 py-2.5 text-sm bg-[#F5F6F8] border border-transparent rounded-[18px] text-[#5E636D] placeholder:text-[#B4B9C2] focus:outline-none focus:border-[#DCE0E8] resize-none"
          />
        </div>

        {/* Submit Button */}
        <button
          type="button"
          disabled={!canSubmit}
          onClick={handleSubmit}
          className="w-full h-12 rounded-[20px] bg-[#464952] hover:bg-[#383B43] disabled:opacity-45 text-white text-[13.5px] font-semibold transition-colors"
        >
          提交报备
        </button>
      </div>
    </div>
  );
};

interface TimedLetterModalProps {
  onClose: () => void;
  onConfirm: (payload: ChatCardPayload) => void;
}

export const TimedLetterModal: React.FC<TimedLetterModalProps> = ({
  onClose,
  onConfirm,
}) => {
  const [title, setTitle] = useState('一封定时信');
  const [body, setBody] = useState('');
  const [delayMinutes, setDelayMinutes] = useState<number>(1);

  const computeUnlockAt = () => {
    if (delayMinutes === 0) return Date.now();
    if (delayMinutes === 480) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(8, 0, 0, 0);
      return tomorrow.getTime();
    }
    return Date.now() + delayMinutes * 60 * 1000;
  };

  return (
    <div
      className="absolute inset-0 z-40 bg-[#464952]/25 backdrop-blur-xs flex items-end justify-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full bg-white rounded-t-[32px] p-5 space-y-4 shadow-2xl border-t border-[#ECEEF2]"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#6E737D]" />
            <h2 className="text-base font-bold text-[#5E636D]">封存一封定时信</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F5F6F8] flex items-center justify-center text-[#8E939D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="信件标题"
          className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9FB] border border-[#ECEEF2] rounded-2xl text-[#5E636D] focus:outline-none"
        />

        <textarea
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="写下想等到解锁时间才让他/你拆开的悄悄话…"
          className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9FB] border border-[#ECEEF2] rounded-2xl text-[#5E636D] placeholder:text-[#B4B9C2] leading-relaxed focus:outline-none"
        />

        <div>
          <label className="block text-xs font-semibold text-[#9CA1AB] mb-1.5">
            解锁时间
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { mins: 0, label: '立即' },
              { mins: 1, label: '1 分钟后' },
              { mins: 30, label: '30 分钟后' },
              { mins: 480, label: '明早 08:00' },
            ].map((opt) => (
              <button
                key={opt.mins}
                type="button"
                onClick={() => setDelayMinutes(opt.mins)}
                className={`py-2 text-xs font-medium rounded-xl border ${
                  delayMinutes === opt.mins
                    ? 'bg-[#464952] text-white border-[#464952]'
                    : 'bg-[#F8F9FB] text-[#6E737D] border-[#ECEEF2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!body.trim()) return;
            onConfirm({
              kind: 'timed_letter',
              letterTitle: title.trim() || '一封定时信',
              letterBody: body.trim(),
              unlockAt: computeUnlockAt(),
              opened: false,
            });
          }}
          className="w-full h-12 rounded-[20px] bg-[#464952] hover:bg-[#383B43] text-white text-sm font-medium"
        >
          封存并寄出定时信
        </button>
      </div>
    </div>
  );
};

interface LocationModalProps {
  onClose: () => void;
  onConfirm: (payload: ChatCardPayload) => void;
}

export const LocationShareModal: React.FC<LocationModalProps> = ({
  onClose,
  onConfirm,
}) => {
  const [name, setName] = useState('我们的房间');
  const [note, setNote] = useState('就在这里，哪儿也没去');

  return (
    <div
      className="absolute inset-0 z-40 bg-[#464952]/25 backdrop-blur-xs flex items-end justify-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full bg-white rounded-t-[32px] p-5 space-y-4 shadow-2xl border-t border-[#ECEEF2]"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#6E737D]" />
            <h2 className="text-base font-bold text-[#5E636D]">共享当前位置</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F5F6F8] flex items-center justify-center text-[#8E939D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['我们的房间', '学校天台', '躲雨的走廊', '便利店门口', '回家路上'].map(
            (loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setName(loc)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                  name === loc
                    ? 'bg-[#464952] text-white border-[#464952]'
                    : 'bg-[#F8F9FB] text-[#6E737D] border-[#ECEEF2]'
                }`}
              >
                {loc}
              </button>
            )
          )}
        </div>

        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="地点名称"
          className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9FB] border border-[#ECEEF2] rounded-2xl text-[#5E636D] focus:outline-none"
        />

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="补充一句说明（可选）"
          className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9FB] border border-[#ECEEF2] rounded-2xl text-[#5E636D] placeholder:text-[#B4B9C2] focus:outline-none"
        />

        <button
          type="button"
          onClick={() => {
            if (!name.trim()) return;
            onConfirm({
              kind: 'location',
              locationName: name.trim(),
              locationNote: note.trim() || undefined,
            });
          }}
          className="w-full h-12 rounded-[20px] bg-[#464952] hover:bg-[#383B43] text-white text-sm font-medium"
        >
          发送共享位置
        </button>
      </div>
    </div>
  );
};
