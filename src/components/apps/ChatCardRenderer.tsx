import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Lock,
  Unlock,
  ClipboardCheck,
  ShoppingBag,
  HandCoins,
  Camera,
  X,
  ReceiptText,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { BankServiceCardPayload, ChatMessage } from '../../types';
import { StickerArtwork } from '../../data/wechatStickers';

interface ChatCardRendererProps {
  message: ChatMessage;
  recipientName: string;
  onOpenTimedLetter?: (msgId: string) => void;
}

export const ChatCardRenderer: React.FC<ChatCardRendererProps> = ({
  message,
  recipientName,
  onOpenTimedLetter,
}) => {
  const [expandedLetter, setExpandedLetter] = useState(false);
  const [previewPhotoOpen, setPreviewPhotoOpen] = useState(false);
  const card = message.card;
  if (!card) return null;

  if (card.kind === 'transfer') {
    const accepted = card.status === 'accepted';
    return (
      <div className="w-[238px] rounded-2xl overflow-hidden bg-white text-[#6E737D] border border-[#E5E8EE] shadow-2xs">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#F3F5F8] flex items-center justify-center shrink-0">
            <ArrowLeftRight className="w-4 h-4 text-[#7A7F89]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-lg font-bold text-[#5E636D] tabular-nums leading-tight">
              ¥{(card.amount || 0).toFixed(2)}
            </div>
            <div className="text-xs text-[#8E939D] truncate mt-0.5">
              {card.note || `转账给 ${recipientName}`}
            </div>
          </div>
        </div>
        <div className="px-4 py-2 bg-[#F8F9FB] border-t border-[#ECEEF2] text-[11px] text-[#9CA1AB]">
          {accepted ? `${recipientName} 已收下` : `等 ${recipientName} 收下`}
        </div>
      </div>
    );
  }

  if (card.kind === 'red_packet') {
    const accepted = card.status === 'accepted';
    return (
      <div className="w-[232px] rounded-2xl overflow-hidden bg-white text-[#6E737D] border border-[#E5E8EE] shadow-2xs">
        <div className="h-3 bg-[#F8F9FB] border-b border-[#ECEEF2]" />
        <div className="px-4 py-4 text-center space-y-1">
          <div className="text-[11px] text-[#9CA1AB] font-medium">红包</div>
          <div className="text-xl font-bold tabular-nums text-[#5E636D]">
            ¥{(card.amount || 0).toFixed(2)}
          </div>
          {card.note && (
            <div className="text-xs text-[#8E939D] truncate">{card.note}</div>
          )}
          <div className="pt-1.5 text-[11px] text-[#9CA1AB]">
            {accepted ? `${recipientName} 已收下` : `等 ${recipientName} 收下`}
          </div>
        </div>
      </div>
    );
  }

  if (card.kind === 'location') {
    return (
      <div className="w-[238px] rounded-2xl overflow-hidden bg-white text-[#6E737D] border border-[#E5E8EE] shadow-2xs">
        {/* Minimalist monochrome street grid */}
        <div className="relative h-24 bg-[#F8F9FB] overflow-hidden">
          <svg viewBox="0 0 240 96" className="w-full h-full" aria-hidden="true">
            <line x1="0" y1="22" x2="240" y2="62" stroke="#E5E8EE" strokeWidth="7" />
            <line x1="40" y1="0" x2="178" y2="96" stroke="#E5E8EE" strokeWidth="6" />
            <line x1="125" y1="0" x2="108" y2="96" stroke="#E5E8EE" strokeWidth="8" />
            <line x1="0" y1="74" x2="240" y2="28" stroke="#ECEEF2" strokeWidth="5" />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-7 h-7 rounded-full bg-[#6E737D]/15 flex items-center justify-center">
              <div className="w-2.5 h-2.5 rounded-full bg-[#6E737D]" />
            </div>
          </div>
        </div>
        <div className="px-3.5 py-2.5 border-t border-[#ECEEF2]">
          <div className="text-xs font-semibold text-[#6E737D] truncate">
            {card.locationName}
          </div>
          <div className="text-[11px] text-[#9CA1AB] mt-0.5 truncate">
            {card.locationNote || '共享了位置'}
          </div>
        </div>
      </div>
    );
  }

  if (card.kind === 'timed_letter') {
    const unlockAt = card.unlockAt || message.timestamp;
    const isUnlocked = Date.now() >= unlockAt;
    const dt = new Date(unlockAt);
    const unlockText = `${dt.getMonth() + 1}月${dt.getDate()}日 ${String(
      dt.getHours()
    ).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')} 才能打开`;

    return (
      <div className="w-[244px] rounded-2xl bg-white text-[#6E737D] border border-[#E5E8EE] p-3.5 shadow-2xs space-y-2">
        <button
          type="button"
          onClick={() => {
            if (!isUnlocked) return;
            setExpandedLetter(!expandedLetter);
            onOpenTimedLetter?.(message.id);
          }}
          className="w-full flex items-center gap-3 text-left"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F3F5F8] text-[#7A7F89] flex items-center justify-center shrink-0">
            {isUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#6E737D] truncate">
              {card.letterTitle || '一封定时信'}
            </div>
            <div className="text-[11px] text-[#9CA1AB] mt-0.5 tabular-nums">
              {isUnlocked ? '已到时间，点击展开信件' : unlockText}
            </div>
          </div>
        </button>
        {isUnlocked && expandedLetter && (
          <div className="pt-2 border-t border-[#F0F2F5] text-xs text-[#7A7F89] leading-relaxed whitespace-pre-wrap">
            {card.letterBody}
          </div>
        )}
      </div>
    );
  }

  if (card.kind === 'report') {
    if (card.isCharPhoto && card.reportImage) {
      return (
        <>
          <div className="w-[214px] rounded-2xl overflow-hidden bg-white border border-stone-200/90 shadow-xs">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPreviewPhotoOpen(true);
              }}
              className="block w-full relative group focus:outline-none"
            >
              <img
                src={card.reportImage}
                alt={card.photoCaption || 'Load 的拍照报备'}
                referrerPolicy="no-referrer"
                className="w-full aspect-[3/4] object-cover"
              />
              <span className="absolute bottom-2 left-2 right-2 px-2 py-1 rounded-lg bg-black/45 backdrop-blur-xs text-[10.5px] text-white/95 flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 truncate">
                  <Camera className="w-3 h-3 shrink-0" />
                  <span className="truncate">{card.photoCaption || '实时报备'}</span>
                </span>
                <span className="text-[10px] text-white/75 shrink-0">点看大图</span>
              </span>
            </button>
            {card.reportDetail && (
              <div className="px-3 py-2 text-[12px] font-medium text-stone-700 leading-snug bg-white">
                {card.reportDetail}
              </div>
            )}
          </div>

          {previewPhotoOpen && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                setPreviewPhotoOpen(false);
              }}
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-[340px] w-full rounded-2xl overflow-hidden bg-stone-950 shadow-2xl border border-white/15"
              >
                <button
                  type="button"
                  aria-label="关闭大图"
                  onClick={() => setPreviewPhotoOpen(false)}
                  className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80"
                >
                  <X className="w-4 h-4" />
                </button>
                <img
                  src={card.reportImage}
                  alt={card.photoCaption || 'Load 报备照片'}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[65vh] object-contain bg-black"
                />
                {(card.photoCaption || card.reportDetail) && (
                  <div className="px-4 py-3 text-xs text-stone-200 bg-stone-900/95 space-y-1">
                    {card.photoCaption && (
                      <div className="text-[11px] text-stone-400">{card.photoCaption}</div>
                    )}
                    {card.reportDetail && <div>{card.reportDetail}</div>}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      );
    }

    return (
      <div className="w-[244px] rounded-2xl bg-white text-stone-900 border border-stone-200 p-3.5 shadow-xs space-y-2">
        <div className="flex items-center justify-between text-[11px] text-stone-500">
          <span className="inline-flex items-center gap-1 font-semibold text-stone-800">
            <ClipboardCheck className="w-3.5 h-3.5" />
            {card.reportCategory || '日常报备'}
          </span>
          <span>报备回执</span>
        </div>
        <p className="text-xs text-stone-800 leading-relaxed whitespace-pre-wrap">
          {card.reportDetail}
        </p>
        {card.reportImage && (
          <img
            src={card.reportImage}
            alt="日常报备附图"
            referrerPolicy="no-referrer"
            className="w-full h-32 object-cover rounded-xl border border-stone-100"
          />
        )}
      </div>
    );
  }

  if (card.kind === 'shop_gift') {
    const isFromChar = Boolean(card.fromChar || card.payForMode === 'from_char');
    return (
      <div className="w-[244px] rounded-2xl overflow-hidden bg-white text-[#6E737D] border border-[#E5E8EE] shadow-2xs">
        <div
          className={`px-3.5 py-2.5 border-b flex items-center justify-between text-[11px] ${
            isFromChar
              ? 'bg-emerald-50/70 border-emerald-100'
              : 'bg-rose-50/60 border-rose-100'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              isFromChar ? 'text-emerald-600' : 'text-rose-500'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            {isFromChar ? `${recipientName} 从你的商城下单送你` : `送给 ${recipientName} 的礼物`}
          </span>
          <span className={`font-semibold ${isFromChar ? 'text-emerald-600' : 'text-rose-400'}`}>
            {isFromChar ? '他已付款' : '已扣款'}
          </span>
        </div>
        <div className="p-3.5 space-y-1.5">
          <div className="text-xs font-bold text-[#6E737D] leading-snug">
            {card.productName}
          </div>
          <div className="flex items-center justify-between text-xs pt-0.5">
            <span className="text-[11px] text-[#9CA1AB]">{card.productCategory || '虚拟商城'}</span>
            <span
              className={`font-bold tabular-nums ${
                isFromChar ? 'text-emerald-600' : 'text-rose-500'
              }`}
            >
              ¥{(card.productPrice || 0).toFixed(2)}
            </span>
          </div>
          {card.addressTitle && (
            <div className="text-[11px] text-[#8E939D] truncate pt-1 border-t border-[#F0F2F5]">
              寄往：{card.addressTitle}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (card.kind === 'pay_request') {
    const accepted = card.status === 'accepted';
    return (
      <div className="w-[244px] rounded-2xl overflow-hidden bg-white text-[#6E737D] border border-[#E5E8EE] shadow-2xs">
        <div className="px-3.5 py-2.5 bg-[#F8F9FB] border-b border-[#ECEEF2] flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
            <HandCoins className="w-3.5 h-3.5" />
            请 {recipientName} 代付
          </span>
          <span className={accepted ? 'text-emerald-600 font-semibold' : 'text-[#9CA1AB]'}>
            {accepted ? '已代付' : '等待买单'}
          </span>
        </div>
        <div className="p-3.5 space-y-1.5">
          <div className="text-xs font-semibold text-[#6E737D] leading-snug">
            {card.productName}
          </div>
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[11px] text-[#9CA1AB]">{card.productCategory || '虚拟商城'}</span>
            <span className="text-base font-bold text-[#5E636D] tabular-nums">
              ¥{(card.productPrice || 0).toFixed(2)}
            </span>
          </div>
          {card.addressTitle && (
            <div className="text-[11px] text-[#9CA1AB] truncate pt-1 border-t border-[#F0F2F5]">
              收货点：{card.addressTitle}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (card.kind === 'sticker') {
    if (card.stickerImage) {
      return (
        <div className="inline-flex flex-col items-center">
          <img
            src={card.stickerImage}
            alt={card.stickerLabel || '微信表情包'}
            className="max-w-[124px] max-h-[124px] object-contain rounded-xl shadow-2xs"
          />
        </div>
      );
    }
    return (
      <StickerArtwork
        builtinKey={card.stickerBuiltinKey || 'watching'}
        label={card.stickerLabel}
      />
    );
  }

  return null;
};

export const BankServiceCardRenderer: React.FC<{ card: BankServiceCardPayload }> = ({ card }) => {
  const [confirmClicked, setConfirmClicked] = useState(false);

  if (card.kind === 'bank_receipt') {
    const dt = new Date(card.paidAt || Date.now());
    const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(
      dt.getMinutes()
    ).padStart(2, '0')}:${String(dt.getSeconds()).padStart(2, '0')}`;

    return (
      <div className="w-[248px] rounded-2xl overflow-hidden bg-white border border-[#DCE3EE] shadow-xs text-[#464952]">
        <div className="px-3.5 py-2.5 bg-slate-800 text-white flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ReceiptText className="w-3.5 h-3.5 text-emerald-300" />
            <span>电子发票 · 充值确认截图</span>
          </span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[9.5px] font-semibold">
            入账成功
          </span>
        </div>

        <div className="p-3.5 space-y-2.5 bg-gradient-to-b from-slate-50/70 to-white">
          <div className="text-center py-2 border-b border-dashed border-[#E2E7F0]">
            <div className="text-[10.5px] text-[#8E939D]">充值入账金额（人民币）</div>
            <div className="text-2xl font-bold tabular-nums text-emerald-600 mt-0.5">
              +¥{(card.amount || 0).toFixed(2)}
            </div>
          </div>

          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-[#8E939D]">收款账户</span>
              <span className="font-semibold text-[#464952]">{card.targetLabel || '零钱包'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#8E939D]">发票编号</span>
              <span className="font-mono text-[10.5px] text-[#5E636D]">{card.invoiceNo}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#8E939D]">交易单号</span>
              <span className="font-mono text-[10.5px] text-[#5E636D] truncate max-w-[140px]">
                {card.orderNo}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#8E939D]">入账时间</span>
              <span className="tabular-nums text-[10.5px] text-[#5E636D]">{dateStr}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmClicked(true)}
            className={`w-full py-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 border transition-colors ${
              confirmClicked
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-[#F3F5F8] hover:bg-[#ECEFF4] border-[#E2E6EE] text-[#5E636D]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{confirmClicked ? '本人已确认到账截图' : '确认金额与发票无误'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (card.kind === 'bank_bill') {
    return (
      <div className="w-[248px] rounded-2xl overflow-hidden bg-white border border-[#DCE3EE] shadow-xs text-[#464952]">
        <div className="px-3.5 py-2.5 bg-slate-800 text-white flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <FileSpreadsheet className="w-3.5 h-3.5 text-sky-300" />
            <span>个人账目汇总图卡</span>
          </span>
          <span className="text-[10px] text-slate-300">银行直出</span>
        </div>

        <div className="p-3.5 space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5 bg-[#F8F9FB] border border-[#ECEEF2] rounded-xl p-2 text-center">
            <div>
              <div className="text-[9.5px] text-[#8E939D]">总入账</div>
              <div className="text-[11px] font-bold text-emerald-600 tabular-nums">
                +¥{(card.totalIncome || 0).toFixed(0)}
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-[#8E939D]">总支出</div>
              <div className="text-[11px] font-bold text-rose-500 tabular-nums">
                -¥{(card.totalExpense || 0).toFixed(0)}
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-[#8E939D]">当前余额</div>
              <div className="text-[11px] font-bold text-[#464952] tabular-nums">
                ¥{(card.currentBalance || 0).toFixed(0)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10.5px] font-semibold text-[#8E939D]">近期流水明细</div>
            {(card.recentItems || []).length === 0 ? (
              <div className="text-[11px] text-[#9CA1AB]">暂无账目明细</div>
            ) : (
              (card.recentItems || []).map((item, idx) => (
                <div
                  key={`${item.title}_${idx}`}
                  className="flex items-center justify-between gap-2 text-[11px] border-b border-[#F3F5F8] pb-1 last:border-none last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="text-[#464952] truncate">{item.title}</div>
                    <div className="text-[9.5px] text-[#9CA1AB] truncate">{item.subtitle}</div>
                  </div>
                  <span
                    className={`font-semibold tabular-nums shrink-0 ${
                      item.type === 'income' ? 'text-emerald-600' : 'text-[#5E636D]'
                    }`}
                  >
                    {item.type === 'income' ? '+' : '-'}¥{item.amount.toFixed(2)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (card.kind === 'bank_transfer_list') {
    return (
      <div className="w-[248px] rounded-2xl overflow-hidden bg-white border border-[#DCE3EE] shadow-xs text-[#464952]">
        <div className="px-3.5 py-2.5 bg-slate-800 text-white flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ArrowLeftRight className="w-3.5 h-3.5 text-amber-300" />
            <span>近 5 天转账记录图卡</span>
          </span>
          <span className="text-[10px] text-slate-300">
            {(card.transferItems || []).length} 笔
          </span>
        </div>

        <div className="p-3.5 space-y-2">
          {card.hasLargeExpenseOver30k && (
            <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>存在单笔超过 3 万（¥{(card.largeExpenseAmount || 0).toFixed(0)}）的大额支出</span>
            </div>
          )}

          <div className="space-y-1.5">
            {(card.transferItems || []).map((t) => {
              const isOver30k = t.type === 'expense' && t.amount > 30000;
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-2 text-[11px] rounded-lg px-2 py-1.5 ${
                    isOver30k ? 'bg-rose-50/70 border border-rose-200/80' : 'bg-[#F8F9FB]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#464952] truncate">{t.title}</div>
                    <div className="text-[9.5px] text-[#9CA1AB] truncate">{t.subtitle}</div>
                  </div>
                  <span
                    className={`font-bold tabular-nums shrink-0 ${
                      t.type === 'income'
                        ? 'text-emerald-600'
                        : isOver30k
                        ? 'text-rose-600'
                        : 'text-[#5E636D]'
                    }`}
                  >
                    {t.type === 'income' ? '+' : '-'}¥{t.amount.toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return null;
};
