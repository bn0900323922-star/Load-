import React, { useMemo, useState } from 'react';
import {
  X,
  Globe,
  ShoppingBag,
  Wallet,
  BookOpen,
  MessageCircle,
  Volume2,
  Eye,
} from 'lucide-react';
import {
  BrowserHistoryItem,
  DiaryEntry,
  ShopOrder,
  WalletTransaction,
} from '../../types';
import { SHOP_CATALOG } from '../../data/shopCatalog';
import { AvatarImg } from '../AvatarImg';
import { playLoadJapaneseVoice } from '../../utils/tts';

interface UserPhoneCheckModalProps {
  characterName: string;
  characterAvatar: string;
  userPersonaName: string;
  autoPlayVoice?: boolean;
  browserHistory: BrowserHistoryItem[];
  shopCart: Array<{ productId: string; quantity: number }>;
  shopOrders: ShopOrder[];
  walletBalance: number;
  walletTransactions: WalletTransaction[];
  diaries: DiaryEntry[];
  onClose: () => void;
  onReplyInWechat: (messageText: string) => void;
}

export const UserPhoneCheckModal: React.FC<UserPhoneCheckModalProps> = ({
  characterName,
  characterAvatar,
  userPersonaName,
  autoPlayVoice = false,
  browserHistory,
  shopCart,
  shopOrders,
  walletBalance,
  walletTransactions,
  diaries,
  onClose,
  onReplyInWechat,
}) => {
  const [tab, setTab] = useState<'browser' | 'shop' | 'wallet' | 'diary'>('browser');
  const [voiceBusy, setVoiceBusy] = useState(false);

  const resolvedCart = useMemo(
    () =>
      shopCart.map((c) => {
        const prod = SHOP_CATALOG.find((p) => p.id === c.productId);
        return {
          productId: c.productId,
          name: prod?.name || '商城选品',
          price: prod?.price || 0,
          quantity: c.quantity,
        };
      }),
    [shopCart]
  );

  const loadRemark = useMemo(() => {
    const latestBrowser = browserHistory[0];
    const latestCart = resolvedCart[0];
    const latestOrder = shopOrders[0];
    const latestDiary = diaries[0];
    const latestExpense = walletTransactions.find((t) => t.type === 'expense');

    if (tab === 'browser') {
      if (latestBrowser) {
        return `我刚顺手翻了一下你的浏览器记录，「${latestBrowser.title}」是你什么时候悄悄搜的？`;
      }
      return `浏览器历史干干净净的，${userPersonaName}，该不会在我拿起来前先清了一遍吧。`;
    }
    if (tab === 'shop') {
      if (latestCart) {
        return `购物车里躺着「${latestCart.name}」，想要的话为什么不直接点我的名字买单？`;
      }
      if (latestOrder) {
        return `刚看到你下单了「${latestOrder.productName}」，买完都不顺便跟我说一声。`;
      }
      return '商城里倒是挺安静，待会儿想挑什么记得告诉我。';
    }
    if (tab === 'wallet') {
      if (latestExpense) {
        return `这笔「${latestExpense.title}」花了 ¥${latestExpense.amount.toFixed(0)}，钱包还有 ¥${walletBalance.toFixed(0)}。`;
      }
      return `余额 ¥${walletBalance.toFixed(0)}，钱不够用的话不是还有亲属卡给你兜着吗。`;
    }
    if (latestDiary) {
      return `你写的这篇「${latestDiary.title || '小记'}」，我就不客气地先看一眼了。`;
    }
    return '日记本还没写满几页，以后每天的心情都可以只记给我看。';
  }, [tab, browserHistory, resolvedCart, shopOrders, walletTransactions, walletBalance, diaries, userPersonaName]);

  const handleSpeakRemark = async () => {
    if (voiceBusy) return;
    setVoiceBusy(true);
    try {
      await playLoadJapaneseVoice({ text: loadRemark, characterName });
    } finally {
      setVoiceBusy(false);
    }
  };

  return (
    <div
      data-no-dblclick="true"
      className="absolute inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end justify-center animate-bubble-pop"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-[86%] bg-[#F8F9FB] rounded-t-[30px] shadow-2xl flex flex-col overflow-hidden border-t border-[#ECEEF2]"
      >
        {/* Header */}
        <div className="bg-white border-b border-[#ECEEF2] px-4 pt-3 pb-3.5 shrink-0 space-y-3">
          <div className="w-10 h-1 rounded-full bg-[#E5E8EE] mx-auto" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <AvatarImg
                src={characterAvatar}
                name={characterName}
                sizeClass="w-9 h-9"
                roundedClass="rounded-xl"
              />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#4E535D] flex items-center gap-1.5">
                  <span>{characterName} 正在查你的手机</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200/80 text-[10px] font-medium inline-flex items-center gap-1">
                    <Eye className="w-2.5 h-2.5" />
                    查岗中
                  </span>
                </div>
                <div className="text-[11px] text-[#9CA1AB] truncate">
                  趁你不注意把你最近的记录翻了一遍
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="拿回手机"
              className="w-8 h-8 rounded-full bg-[#F3F5F8] hover:bg-[#E8EBEF] text-[#7A7F89] flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Load's Contextual Remark Bubble + Voice Play */}
          <div className="rounded-2xl bg-[#F6F7FA] border border-[#E8EBF1] px-3 py-2.5 flex items-start justify-between gap-2">
            <p className="text-xs text-[#5E636D] leading-relaxed flex-1">{loadRemark}</p>
            <button
              type="button"
              onClick={() => void handleSpeakRemark()}
              title={autoPlayVoice ? '点击重听日语语音' : '点击播放日语配音'}
              className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                voiceBusy
                  ? 'bg-[#464952] text-white border-[#464952] animate-pulse'
                  : 'bg-white text-[#6E737D] border-[#ECEEF2] hover:bg-[#F0F2F5]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Sub-tabs */}
          <div className="grid grid-cols-4 gap-1 bg-[#F3F5F8] p-1 rounded-xl">
            {[
              { id: 'browser' as const, label: '浏览足迹', icon: <Globe className="w-3 h-3" /> },
              { id: 'shop' as const, label: '商城购物', icon: <ShoppingBag className="w-3 h-3" /> },
              { id: 'wallet' as const, label: '钱包账单', icon: <Wallet className="w-3 h-3" /> },
              { id: 'diary' as const, label: '私密日记', icon: <BookOpen className="w-3 h-3" /> },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-1.5 px-1 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
                  tab === item.id
                    ? 'bg-white text-[#5E636D] shadow-2xs'
                    : 'text-[#9CA1AB] hover:text-[#6E737D]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Records Area */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 phone-scroll">
          {tab === 'browser' && (
            <div className="bg-white border border-[#ECEEF2] rounded-2xl divide-y divide-[#F0F2F5] overflow-hidden">
              {browserHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#9CA1AB]">
                  当前浏览器历史为空
                </div>
              ) : (
                browserHistory.slice(0, 8).map((item) => (
                  <div key={item.id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#5E636D] truncate">
                        {item.title}
                      </span>
                      <span className="text-[10px] text-[#A4A8B0] shrink-0">
                        {item.durationLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9CA1AB] line-clamp-2">
                      {item.summary}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'shop' && (
            <div className="space-y-2.5">
              {resolvedCart.length > 0 && (
                <div className="bg-white border border-[#ECEEF2] rounded-2xl p-3 space-y-2">
                  <div className="text-xs font-semibold text-[#6E737D]">
                    购物车待结算 ({resolvedCart.length})
                  </div>
                  {resolvedCart.map((c) => (
                    <div key={c.productId} className="flex items-center justify-between text-xs text-[#5E636D]">
                      <span className="truncate flex-1">{c.name} ×{c.quantity}</span>
                      <span className="text-rose-500 font-semibold tabular-nums shrink-0">
                        ¥{(c.price * c.quantity).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="bg-white border border-[#ECEEF2] rounded-2xl p-3 space-y-2">
                <div className="text-xs font-semibold text-[#6E737D]">
                  最近订单 ({shopOrders.length})
                </div>
                {shopOrders.length === 0 ? (
                  <div className="text-xs text-[#9CA1AB] py-3 text-center">暂无商城订单</div>
                ) : (
                  shopOrders.slice(0, 6).map((ord) => (
                    <div key={ord.id} className="flex items-center justify-between text-xs border-t border-[#F3F5F8] pt-2">
                      <span className="text-[#5E636D] truncate flex-1">
                        {ord.productName} ×{ord.quantity}
                      </span>
                      <span className="text-[#8E939D] tabular-nums shrink-0">
                        ¥{(ord.price * ord.quantity).toFixed(2)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'wallet' && (
            <div className="bg-white border border-[#ECEEF2] rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between border-b border-[#F3F5F8] pb-2">
                <span className="text-xs font-semibold text-[#6E737D]">当前钱包余额</span>
                <span className="text-sm font-bold text-[#464952] tabular-nums">
                  ¥{walletBalance.toFixed(2)}
                </span>
              </div>
              {walletTransactions.slice(0, 8).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between text-xs py-1">
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="text-[#5E636D] font-medium truncate">{tx.title}</div>
                    <div className="text-[10.5px] text-[#9CA1AB] truncate">{tx.subtitle}</div>
                  </div>
                  <span
                    className={`font-semibold tabular-nums shrink-0 ${
                      tx.type === 'income' ? 'text-emerald-600' : 'text-[#5E636D]'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}¥{tx.amount.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {tab === 'diary' && (
            <div className="space-y-2">
              {diaries.length === 0 ? (
                <div className="bg-white border border-[#ECEEF2] rounded-2xl p-6 text-center text-xs text-[#9CA1AB]">
                  日记里还没有写下任何文字
                </div>
              ) : (
                diaries.slice(0, 5).map((entry) => {
                  const d = new Date(entry.createdAt);
                  const dateStr = `${d.getMonth() + 1}月${d.getDate()}日`;
                  return (
                    <div key={entry.id} className="bg-white border border-[#ECEEF2] rounded-2xl p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#5E636D] truncate">
                          {entry.title || '日常小记'}
                        </span>
                        <span className="text-[10px] text-[#9CA1AB] shrink-0">
                          {dateStr}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#7A7F89] line-clamp-3 leading-relaxed">
                        {entry.content}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-3.5 bg-white border-t border-[#ECEEF2] grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl bg-[#F5F6F8] hover:bg-[#ECEEF2] text-[#6E737D] text-xs font-medium"
          >
            把手机拿回来
          </button>
          <button
            type="button"
            onClick={() => {
              onReplyInWechat(`刚看你在翻我手机，${loadRemark.slice(0, 20)}……不许乱醋，来微信跟我说。`);
              onClose();
            }}
            className="h-10 rounded-xl bg-[#464952] hover:bg-[#383B43] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>去微信哄他</span>
          </button>
        </div>
      </div>
    </div>
  );
};
