import React, { useMemo, useState } from 'react';
import {
  Search,
  ShoppingBag,
  ShoppingCart,
  MapPin,
  User,
  Check,
  Gift,
  HandCoins,
  Plus,
  Trash2,
  Shuffle,
  X,
  ChevronRight,
  PackageCheck,
} from 'lucide-react';
import {
  FICTIONAL_DISTRICT_POOL,
  SHOP_CATEGORIES,
  SHOP_CATALOG,
  ShopCategory,
  ShopProduct,
} from '../../data/shopCatalog';
import { CharacterCard, FamilyCardInfo, ShopAddress, ShopOrder } from '../../types';
import { AppHeader } from '../AppHeader';
import { AddressMapImage, ProductPhoto } from './ShopVisuals';
import { PaymentTicketModal } from './ChatInteractiveModals';

interface ShopAppProps {
  timeText: string;
  activeCharacter: CharacterCard;
  walletBalance: number;
  familyCard?: FamilyCardInfo;
  cart: Array<{ productId: string; quantity: number }>;
  orders: ShopOrder[];
  addresses: ShopAddress[];
  onBack: () => void;
  onUpdateCart: (next: Array<{ productId: string; quantity: number }>) => void;
  onUpdateAddresses: (next: ShopAddress[]) => void;
  onSelfPurchase: (
    items: Array<{ product: ShopProduct; qty: number }>,
    address: ShopAddress,
    usedFamilyCard?: boolean
  ) => void;
  onGiftToCharacter: (
    product: ShopProduct,
    address: ShopAddress,
    usedFamilyCard?: boolean
  ) => void;
  onRequestProxyPay: (product: ShopProduct, address: ShopAddress) => void;
  onTopUpBalance: () => void;
  onGoToChat: () => void;
}

export const ShopApp: React.FC<ShopAppProps> = ({
  timeText,
  activeCharacter,
  walletBalance,
  familyCard,
  cart,
  orders,
  addresses,
  onBack,
  onUpdateCart,
  onUpdateAddresses,
  onSelfPurchase,
  onGiftToCharacter,
  onRequestProxyPay,
  onTopUpBalance,
  onGoToChat,
}) => {
  const [navTab, setNavTab] = useState<'mall' | 'orders' | 'cart' | 'mine'>('mall');
  const [category, setCategory] = useState<'全部' | ShopCategory>('全部');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'hot'>('latest');
  const [visibleLimit, setVisibleLimit] = useState(40);
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState(addresses[0]?.id || '');
  const [paySheetMode, setPaySheetMode] = useState<
    null | { kind: 'self_single' | 'gift' | 'cart'; product?: ShopProduct }
  >(null);
  const [deductToast, setDeductToast] = useState('');
  const [editingAddress, setEditingAddress] = useState(false);
  const [newRecipient, setNewRecipient] = useState('');
  const [newDistrict, setNewDistrict] = useState(FICTIONAL_DISTRICT_POOL[0]);
  const [newStreet, setNewStreet] = useState('');

  const currentAddress =
    addresses.find((a) => a.id === selectedAddressId) || addresses[0];

  const featuredProducts = useMemo(
    () => SHOP_CATALOG.filter((p) => p.featured).slice(0, 10),
    []
  );
  const hotProducts = useMemo(
    () => SHOP_CATALOG.filter((p) => p.hot).slice(0, 10),
    []
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const excludeSpotlightIds =
      category === '全部' && !q
        ? new Set([
            ...featuredProducts.map((p) => p.id),
            ...hotProducts.map((p) => p.id),
          ])
        : null;

    const list = SHOP_CATALOG.filter((p) => {
      if (excludeSpotlightIds && excludeSpotlightIds.has(p.id)) return false;
      if (category !== '全部' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.shopName.toLowerCase().includes(q)
      );
    });
    if (sortBy === 'hot') {
      return [...list].sort((a, b) => b.soldCount - a.soldCount);
    }
    return list;
  }, [category, query, sortBy, featuredProducts, hotProducts]);

  const cartItems = useMemo(
    () =>
      cart
        .map((c) => ({
          qty: c.quantity,
          product: SHOP_CATALOG.find((p) => p.id === c.productId),
        }))
        .filter((x): x is { qty: number; product: ShopProduct } => Boolean(x.product)),
    [cart]
  );

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.price * item.qty, 0),
    [cartItems]
  );

  const cartTotalCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const showToast = (msg: string) => {
    setDeductToast(msg);
    setTimeout(() => setDeductToast(''), 3000);
  };

  const addToCart = (productId: string) => {
    const existing = cart.find((c) => c.productId === productId);
    if (existing) {
      onUpdateCart(
        cart.map((c) => (c.productId === productId ? { ...c, quantity: c.quantity + 1 } : c))
      );
    } else {
      onUpdateCart([...cart, { productId, quantity: 1 }]);
    }
    showToast('已加入购物车');
  };

  const handleRandomDistrict = () => {
    const idx = Math.floor(Math.random() * FICTIONAL_DISTRICT_POOL.length);
    setNewDistrict(FICTIONAL_DISTRICT_POOL[idx]);
  };

  const handleSaveNewAddress = () => {
    if (!newRecipient.trim() || !newStreet.trim()) return;
    const addr: ShopAddress = {
      id: `addr_${Date.now()}`,
      recipient: newRecipient.trim(),
      phone: '139****' + String(Math.floor(1000 + Math.random() * 9000)),
      districtName: newDistrict.trim() || FICTIONAL_DISTRICT_POOL[0],
      streetDetail: newStreet.trim(),
      mapSeed: Math.floor(Math.random() * 900) + 100,
    };
    onUpdateAddresses([addr, ...addresses]);
    setSelectedAddressId(addr.id);
    setEditingAddress(false);
    setNewRecipient('');
    setNewStreet('');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F8F9FB] overflow-hidden relative">
      <AppHeader
        timeText={timeText}
        title="商城"
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            aria-label={`打开购物车，当前 ${cartTotalCount} 件商品`}
            onClick={() => setNavTab('cart')}
            className={`relative min-w-[44px] min-h-[44px] px-2 flex items-center justify-center rounded-xl transition-colors ${
              navTab === 'cart'
                ? 'bg-rose-50 text-rose-500'
                : 'text-[#6E737D] hover:bg-[#F3F5F8]'
            }`}
          >
            <ShoppingCart className="w-5 h-5" />
            {cartTotalCount > 0 && (
              <span className="absolute top-1.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums flex items-center justify-center leading-none">
                {cartTotalCount > 99 ? '99+' : cartTotalCount}
              </span>
            )}
          </button>
        }
      />

      {deductToast && (
        <div className="mx-3 mt-2 px-3.5 py-2.5 rounded-xl bg-[#464952] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-md z-30 shrink-0">
          <span className="flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            {deductToast}
          </span>
          <button
            type="button"
            onClick={() => setDeductToast('')}
            className="text-white/70 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {navTab === 'mall' && (
        <>
          {/* Category Tabs */}
          <div className="bg-white border-b border-[#ECEEF2] px-3 pt-2 pb-1.5 overflow-x-auto flex items-center gap-4 shrink-0">
            {SHOP_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setVisibleLimit(40);
                }}
                className={`pb-1.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors shrink-0 ${
                  category === cat
                    ? 'text-[#5E636D] border-[#5E636D]'
                    : 'text-[#9CA1AB] border-transparent hover:text-[#6E737D]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="bg-white px-3 py-2 border-b border-[#F0F2F5] shrink-0">
            <div className="flex items-center gap-2 bg-[#F5F6F8] rounded-xl px-3 py-1.5">
              <Search className="w-3.5 h-3.5 text-[#B4B9C2] shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜点想买的东西…"
                className="flex-1 bg-transparent text-xs text-[#6E737D] placeholder:text-[#B4B9C2] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4 phone-scroll pb-4">
            {/* Spotlights only when viewing All & empty query */}
            {category === '全部' && !query.trim() && (
              <>
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-sm font-bold text-[#6E737D]">官方精选</h2>
                    <span className="text-[11px] text-[#9CA1AB]">日常好物</span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {featuredProducts.map((p) => (
                      <button
                        key={`feat_${p.id}`}
                        type="button"
                        onClick={() => setSelectedProduct(p)}
                        className="group w-[132px] shrink-0 bg-white rounded-2xl border border-[#ECEEF2] overflow-hidden text-left shadow-2xs"
                      >
                        <ProductPhoto
                          imageUrl={p.imageUrl}
                          alt={p.name}
                          productId={p.id}
                          shape={p.shape}
                          tagLabel={p.tagLabel}
                          accentColor={p.accentColor}
                          bgTint={p.bgTint}
                          className="w-full h-24"
                        />
                        <div className="p-2.5 space-y-1">
                          <div className="text-xs font-semibold text-[#6E737D] truncate">
                            {p.name}
                          </div>
                          <div className="text-[10px] text-[#9CA1AB] tabular-nums">
                            已售 {p.soldCount}
                          </div>
                          <div className="text-xs font-bold text-[#6E737D] tabular-nums">
                            ¥{p.price.toFixed(2)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-sm font-bold text-[#6E737D]">热门好物</h2>
                    <span className="text-[11px] text-[#9CA1AB]">支持代付 / 送礼</span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {hotProducts.map((p) => (
                      <button
                        key={`hot_${p.id}`}
                        type="button"
                        onClick={() => setSelectedProduct(p)}
                        className="group w-[132px] shrink-0 bg-white rounded-2xl border border-[#ECEEF2] overflow-hidden text-left shadow-2xs"
                      >
                        <ProductPhoto
                          imageUrl={p.imageUrl}
                          alt={p.name}
                          productId={p.id}
                          shape={p.shape}
                          tagLabel={p.tagLabel}
                          accentColor={p.accentColor}
                          bgTint={p.bgTint}
                          className="w-full h-24"
                        />
                        <div className="p-2.5 space-y-1">
                          <div className="text-xs font-semibold text-[#6E737D] truncate">
                            {p.name}
                          </div>
                          <div className="text-[10px] text-[#9CA1AB] truncate">{p.shopName}</div>
                          <div className="text-xs font-bold text-[#6E737D] tabular-nums">
                            ¥{p.price.toFixed(2)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* Main 2-column Product Grid */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-sm font-bold text-[#6E737D]">
                  {category === '全部' ? '全部商品' : category} ({filteredProducts.length})
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSortBy('latest')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      sortBy === 'latest'
                        ? 'bg-[#ECEEF2] text-[#5E636D]'
                        : 'text-[#9CA1AB] hover:text-[#6E737D]'
                    }`}
                  >
                    最新
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('hot')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      sortBy === 'hot'
                        ? 'bg-[#ECEEF2] text-[#5E636D]'
                        : 'text-[#9CA1AB] hover:text-[#6E737D]'
                    }`}
                  >
                    最热
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {filteredProducts.slice(0, visibleLimit).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProduct(p)}
                    className="group bg-white rounded-2xl border border-[#ECEEF2] overflow-hidden text-left shadow-2xs hover:border-[#D3D8E0] transition-colors flex flex-col"
                  >
                    <ProductPhoto
                      imageUrl={p.imageUrl}
                      alt={p.name}
                      productId={p.id}
                      shape={p.shape}
                      tagLabel={p.tagLabel}
                      accentColor={p.accentColor}
                      bgTint={p.bgTint}
                      className="w-full h-28"
                    />
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <div className="text-xs font-semibold text-[#6E737D] line-clamp-2 leading-snug">
                          {p.name}
                        </div>
                        <div className="text-[10px] text-[#9CA1AB] mt-1 truncate">
                          {p.category} · {p.shopName}
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-sm font-bold text-[#6E737D] tabular-nums">
                          ¥{p.price.toFixed(2)}
                        </span>
                        <span className="text-[10px] text-[#B4B9C2] tabular-nums">
                          售{p.soldCount}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {visibleLimit < filteredProducts.length && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 60)}
                  className="w-full h-10 rounded-xl bg-white border border-[#ECEEF2] text-xs font-semibold text-[#7A7F89] hover:bg-[#F3F5F8]"
                >
                  加载更多商品（剩余 {filteredProducts.length - visibleLimit} 件）
                </button>
              )}
            </section>
          </div>
        </>
      )}

      {navTab === 'orders' && (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 phone-scroll">
          <div className="bg-white border border-[#ECEEF2] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#6E737D] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#8E939D]" />
                收货地址与虚拟地图 ({addresses.length})
              </span>
              <button
                type="button"
                onClick={() => setEditingAddress(!editingAddress)}
                className="text-xs font-semibold text-[#7A7F89] underline underline-offset-2"
              >
                {editingAddress ? '取消' : '新增地址'}
              </button>
            </div>

            {editingAddress && (
              <div className="p-3 bg-[#F8F9FB] border border-[#ECEEF2] rounded-xl space-y-2">
                <input
                  type="text"
                  value={newRecipient}
                  onChange={(e) => setNewRecipient(e.target.value)}
                  placeholder="收件人称呼（如：我 / Load）"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#ECEEF2] rounded-lg text-[#6E737D] placeholder:text-[#B4B9C2]"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newDistrict}
                    onChange={(e) => setNewDistrict(e.target.value)}
                    placeholder="虚构片区/路名"
                    className="flex-1 px-3 py-2 text-xs bg-white border border-[#ECEEF2] rounded-lg text-[#6E737D]"
                  />
                  <button
                    type="button"
                    onClick={handleRandomDistrict}
                    className="px-2.5 rounded-lg bg-white border border-[#ECEEF2] text-xs text-[#7A7F89] flex items-center gap-1 shrink-0"
                  >
                    <Shuffle className="w-3 h-3" />
                    随机
                  </button>
                </div>
                <input
                  type="text"
                  value={newStreet}
                  onChange={(e) => setNewStreet(e.target.value)}
                  placeholder="详细门牌号（如：7栋 302室）"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#ECEEF2] rounded-lg text-[#6E737D] placeholder:text-[#B4B9C2]"
                />
                <button
                  type="button"
                  onClick={handleSaveNewAddress}
                  className="w-full h-9 rounded-lg bg-[#464952] text-white text-xs font-semibold"
                >
                  保存地址与地图坐标
                </button>
              </div>
            )}

            {addresses.map((addr) => (
              <div
                key={addr.id}
                onClick={() => setSelectedAddressId(addr.id)}
                className={`p-3 rounded-xl border space-y-2 cursor-pointer ${
                  currentAddress?.id === addr.id
                    ? 'border-[#8E939D] bg-[#F8F9FB]'
                    : 'border-[#ECEEF2] bg-white'
                }`}
              >
                <AddressMapImage districtName={addr.districtName} seed={addr.mapSeed} />
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#6E737D]">
                    {addr.recipient} · {addr.phone}
                  </span>
                  {currentAddress?.id === addr.id && (
                    <span className="text-[11px] font-semibold text-emerald-600">当前使用</span>
                  )}
                </div>
                <p className="text-[11px] text-[#8E939D]">
                  {addr.districtName} {addr.streetDetail}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[#8E939D] px-1">
              虚拟订单记录 ({orders.length})
            </h3>
            {orders.length === 0 ? (
              <div className="bg-white border border-[#ECEEF2] rounded-2xl p-6 text-center text-xs text-[#9CA1AB]">
                暂无下单记录，去商城挑点东西吧
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white border border-[#ECEEF2] rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#6E737D] flex items-center gap-1">
                      <PackageCheck className="w-3.5 h-3.5 text-emerald-500" />
                      {ord.mode === 'char_gift_to_user'
                        ? `${activeCharacter.name} 从商城买给你的礼物`
                        : ord.mode === 'gift_for_char'
                        ? `送给 ${activeCharacter.name}`
                        : ord.mode === 'char_pay'
                        ? `请 ${activeCharacter.name} 代付`
                        : '自购虚拟商品'}
                    </span>
                    <span className="text-[11px] text-[#9CA1AB]">
                      {ord.status === 'paid_by_char'
                        ? `${activeCharacter.name} 已代付`
                        : ord.status === 'waiting_char_pay'
                        ? '待对方回复确认'
                        : '已扣款 · 备货中'}
                    </span>
                  </div>
                  <div className="text-xs text-[#6E737D] font-medium">
                    {ord.productName} × {ord.quantity}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#9CA1AB]">
                    <span className="truncate max-w-[200px]">
                      发货至：{ord.address.districtName}
                    </span>
                    <span className="font-bold text-[#6E737D] tabular-nums">
                      ¥{(ord.price * ord.quantity).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {navTab === 'cart' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 phone-scroll">
            {cartItems.length === 0 ? (
              <div className="bg-white border border-[#ECEEF2] rounded-2xl p-8 text-center text-xs text-[#9CA1AB]">
                购物车还是空的，去商城逛逛吧
              </div>
            ) : (
              cartItems.map(({ product, qty }) => (
                <div
                  key={product.id}
                  className="bg-white border border-[#ECEEF2] rounded-2xl p-3 flex items-center gap-3"
                >
                  <ProductPhoto
                    imageUrl={product.imageUrl}
                    alt={product.name}
                    productId={product.id}
                    shape={product.shape}
                    tagLabel={product.tagLabel}
                    accentColor={product.accentColor}
                    bgTint={product.bgTint}
                    className="w-16 h-16 rounded-xl shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#6E737D] truncate">
                      {product.name}
                    </div>
                    <div className="text-xs font-bold text-[#6E737D] tabular-nums mt-1">
                      ¥{product.price.toFixed(2)} × {qty}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="移出购物车"
                    onClick={() =>
                      onUpdateCart(cart.filter((c) => c.productId !== product.id))
                    }
                    className="p-2 text-[#B4B9C2] hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {cartItems.length > 0 && (
            <div className="bg-white border-t border-[#ECEEF2] p-3 flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="text-[11px] text-[#9CA1AB]">虚拟合计</div>
                <div className="text-base font-bold text-[#6E737D] tabular-nums">
                  ¥{cartTotal.toFixed(2)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaySheetMode({ kind: 'cart' })}
                className="h-10 px-5 rounded-full bg-[#464952] text-white text-xs font-semibold"
              >
                去付款 ({cartItems.length})
              </button>
            </div>
          )}
        </div>
      )}

      {navTab === 'mine' && (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 phone-scroll">
          <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-2">
            <div className="text-xs text-[#9CA1AB]">虚拟商城账户</div>
            <div className="text-2xl font-bold text-[#5E636D] tabular-nums">
              ¥{walletBalance.toFixed(2)}
            </div>
            <p className="text-[11px] text-[#9CA1AB] leading-relaxed">
              所有商品、订单与地址均为虚拟体验，扣款将同步记录至桌面「钱包」账单，送礼或代付会直接发送卡片到 💬 聊天。
            </p>
            <button
              type="button"
              onClick={onTopUpBalance}
              className="h-9 px-4 rounded-xl bg-[#464952] text-white text-xs font-semibold"
            >
              一键补充 ¥2,000 零花钱
            </button>
          </div>
          <button
            type="button"
            onClick={onGoToChat}
            className="w-full bg-white border border-[#ECEEF2] rounded-2xl p-4 flex items-center justify-between text-xs font-semibold text-[#6E737D]"
          >
            <span>前往与 {activeCharacter.name} 的 💬 微信查看互动</span>
            <ChevronRight className="w-4 h-4 text-[#B4B9C2]" />
          </button>
        </div>
      )}

      {/* Bottom Tab Bar */}
      <div className="bg-white border-t border-[#ECEEF2] grid grid-cols-4 h-14 shrink-0">
        {[
          { id: 'mall' as const, label: '商城', icon: <ShoppingBag className="w-4 h-4" /> },
          { id: 'orders' as const, label: '地址与单', icon: <MapPin className="w-4 h-4" /> },
          {
            id: 'cart' as const,
            label: `购物车${cart.length ? `(${cart.length})` : ''}`,
            icon: <ShoppingCart className="w-4 h-4" />,
          },
          { id: 'mine' as const, label: '我的', icon: <User className="w-4 h-4" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setNavTab(tab.id)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
              navTab === tab.id ? 'text-[#5E636D]' : 'text-[#9CA1AB] hover:text-[#6E737D]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Product Detail Bottom Sheet */}
      {selectedProduct && currentAddress && (
        <div
          className="absolute inset-0 z-30 bg-black/35 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[88%] bg-white rounded-t-[28px] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="overflow-y-auto p-4 space-y-3.5 phone-scroll">
              <div className="relative rounded-2xl overflow-hidden border border-[#F0F2F5]">
                <ProductPhoto
                  imageUrl={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  productId={selectedProduct.id}
                  shape={selectedProduct.shape}
                  tagLabel={selectedProduct.tagLabel}
                  accentColor={selectedProduct.accentColor}
                  bgTint={selectedProduct.bgTint}
                  className="w-full h-44"
                />
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/35 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-bold text-[#5E636D] tabular-nums">
                      ¥{selectedProduct.price.toFixed(2)}
                    </span>
                    <span className="text-[11px] font-medium text-[#9CA1AB]">
                      明码标价 · 虚拟免运费
                    </span>
                  </div>
                  <span className="text-[11px] text-[#9CA1AB]">
                    已售 {selectedProduct.soldCount}
                  </span>
                </div>
                <div className="text-[11px] text-[#9CA1AB] mt-1">
                  {selectedProduct.category} · {selectedProduct.shopName}
                </div>
                <h3 className="text-base font-bold text-[#5E636D] mt-1">
                  {selectedProduct.name}
                </h3>
                <p className="text-xs text-[#8E939D] leading-relaxed mt-1">
                  {selectedProduct.description}
                </p>
              </div>

              {/* Shipping Address + Fictional Map Card */}
              <div className="bg-[#F8F9FB] border border-[#ECEEF2] rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#6E737D]">发货地址（虚拟地图）</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProduct(null);
                      setNavTab('orders');
                    }}
                    className="text-[#8E939D] underline underline-offset-2"
                  >
                    切换/管理地址
                  </button>
                </div>
                <AddressMapImage
                  districtName={currentAddress.districtName}
                  seed={currentAddress.mapSeed}
                />
                <div className="text-[11px] text-[#8E939D]">
                  收件人：{currentAddress.recipient} · {currentAddress.districtName}{' '}
                  {currentAddress.streetDetail}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="p-3 border-t border-[#ECEEF2] bg-white space-y-2 shrink-0">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPaySheetMode({ kind: 'gift', product: selectedProduct });
                    setSelectedProduct(null);
                  }}
                  className="h-10 rounded-xl border border-[#D3D8E0] text-[#6E737D] text-xs font-semibold flex items-center justify-center gap-1 hover:bg-[#F8F9FB]"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>帮 {activeCharacter.name} 买</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRequestProxyPay(selectedProduct, currentAddress);
                    showToast(`已向 ${activeCharacter.name} 发送代付请求`);
                    setSelectedProduct(null);
                    onGoToChat();
                  }}
                  className="h-10 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <HandCoins className="w-3.5 h-3.5" />
                  <span>请 {activeCharacter.name} 代付</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => addToCart(selectedProduct.id)}
                  className="col-span-1 h-10 rounded-xl bg-[#F3F5F8] hover:bg-[#E8EBEF] text-[#6E737D] text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>加购</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaySheetMode({ kind: 'self_single', product: selectedProduct });
                    setSelectedProduct(null);
                  }}
                  className="col-span-2 h-10 rounded-xl bg-[#464952] hover:bg-[#383B43] text-white text-xs font-semibold"
                >
                  立即购买（¥{selectedProduct.price.toFixed(2)}）
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Confirmation Sheet with PIN Keypad & Family Card Toggle */}
      {paySheetMode && currentAddress && (
        <PaymentTicketModal
          mode="transfer"
          recipientName={
            paySheetMode.kind === 'gift'
              ? `送给 ${activeCharacter.name} · 虚拟商城`
              : '虚拟商城订单'
          }
          balance={walletBalance}
          familyCardBound={Boolean(familyCard?.bound)}
          familyCardRemaining={
            familyCard
              ? Math.max(0, familyCard.monthlyLimit - familyCard.monthlySpent)
              : 0
          }
          familyCardOwnerName={activeCharacter.nickname || activeCharacter.name}
          initialAmount={
            paySheetMode.kind === 'cart'
              ? cartTotal
              : paySheetMode.product?.price || 0
          }
          initialNote={
            paySheetMode.kind === 'cart'
              ? `商城结算 ${cartItems.length} 件商品`
              : paySheetMode.product?.name || '商品购买'
          }
          skipAmountStep
          onTopUpBalance={onTopUpBalance}
          onClose={() => setPaySheetMode(null)}
          onConfirm={(_payload, usedFamilyCard) => {
            const payViaLabel = usedFamilyCard
              ? `${activeCharacter.name} 的亲属卡已买单`
              : '已从钱包扣款';
            if (paySheetMode.kind === 'cart') {
              onSelfPurchase(cartItems, currentAddress, usedFamilyCard);
              showToast(`${payViaLabel} ¥${cartTotal.toFixed(2)}，发往 ${currentAddress.districtName}`);
              onUpdateCart([]);
            } else if (paySheetMode.kind === 'self_single' && paySheetMode.product) {
              onSelfPurchase([{ product: paySheetMode.product, qty: 1 }], currentAddress, usedFamilyCard);
              showToast(
                `${payViaLabel} ¥${paySheetMode.product.price.toFixed(2)}，发往 ${currentAddress.districtName}`
              );
            } else if (paySheetMode.kind === 'gift' && paySheetMode.product) {
              onGiftToCharacter(paySheetMode.product, currentAddress, usedFamilyCard);
              showToast(
                `${payViaLabel} ¥${paySheetMode.product.price.toFixed(2)}，礼物已发到 💬 对话`
              );
            }
            setPaySheetMode(null);
          }}
        />
      )}
    </div>
  );
};
