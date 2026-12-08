export type PhoneAppId =
  | 'chat'
  | 'schedule'
  | 'shop'
  | 'wallet'
  | 'browser'
  | 'forum'
  | 'game'
  | 'character'
  | 'worldbook'
  | 'memory'
  | 'engine'
  | 'diary'
  | 'locks';

export interface CharacterCard {
  id: string;
  name: string;
  nickname: string;
  avatar: string;
  relationship: string;
  statusText: string;
  lockQuote: string;
  persona: string;
  speechStyle: string;
  exampleDialogue: string;
  tabooRules: string;
  firstMessage: string;
}

export interface UserPersona {
  name: string;
  avatar: string;
  description: string;
}

export type WorldbookMode = 'always' | 'keyword';
export type WorldbookPosition = 'before_persona' | 'after_persona' | 'before_history';

export interface WorldbookEntry {
  id: string;
  characterId: string; // 'global' or specific character id
  title: string;
  keywords: string; // comma-separated
  content: string;
  mode: WorldbookMode;
  position: WorldbookPosition;
  priority: number;
  enabled: boolean;
}

export interface MemoryItem {
  id: string;
  characterId: string;
  title: string;
  content: string;
  pinned: boolean;
  enabled: boolean;
  createdAt: number;
  source: 'manual' | 'ai';
}

export interface MessageQuote {
  id: string;
  senderName: string;
  text: string;
}

export type ChatCardKind =
  | 'transfer'
  | 'red_packet'
  | 'report'
  | 'timed_letter'
  | 'location'
  | 'shop_gift'
  | 'pay_request'
  | 'sticker';

export type ReportCategory = '饮食报备' | '刷视频记录' | '行程位置' | '截图自证' | '照片报备';

export interface ChatCardPayload {
  kind: ChatCardKind;
  // transfer & red_packet
  amount?: number;
  note?: string;
  status?: 'pending' | 'accepted';
  ticketNo?: string;
  // report
  reportCategory?: ReportCategory;
  reportDetail?: string;
  reportImage?: string;
  photoCaption?: string;
  isCharPhoto?: boolean;
  // timed_letter
  letterTitle?: string;
  letterBody?: string;
  unlockAt?: number;
  opened?: boolean;
  // location
  locationName?: string;
  locationNote?: string;
  // shop_gift & pay_request
  orderId?: string;
  productId?: string;
  productName?: string;
  productPrice?: number;
  productCategory?: string;
  addressTitle?: string;
  payForMode?: 'gift' | 'proxy_pay' | 'from_char';
  fromChar?: boolean;
  // check_phone invite
  phoneOfferReason?: string;
  // sticker (WeChat emoji & portable custom stickers)
  stickerId?: string;
  stickerLabel?: string;
  stickerImage?: string;
  stickerBuiltinKey?: string;
}

export interface BankServiceCardPayload {
  kind: 'bank_receipt' | 'bank_bill' | 'bank_transfer_list';
  // bank_receipt
  amount?: number;
  targetLabel?: string;
  invoiceNo?: string;
  orderNo?: string;
  paidAt?: number;
  dailyRemainingCount?: number;
  // bank_bill
  totalIncome?: number;
  totalExpense?: number;
  currentBalance?: number;
  recentItems?: Array<{
    title: string;
    subtitle: string;
    amount: number;
    type: 'income' | 'expense';
    timestamp: number;
  }>;
  // bank_transfer_list (last 5 days)
  transferItems?: Array<{
    id: string;
    title: string;
    subtitle: string;
    amount: number;
    type: 'income' | 'expense';
    timestamp: number;
  }>;
  hasLargeExpenseOver30k?: boolean;
  largeExpenseAmount?: number;
}

export interface BankServiceMessage {
  id: string;
  sender: 'user' | 'service';
  text: string;
  timestamp: number;
  card?: BankServiceCardPayload;
}

export interface BankServiceState {
  dailyRechargeDate: string;
  dailyRechargeCount: number;
  messages: BankServiceMessage[];
}

export interface CustomStickerItem {
  id: string;
  label: string;
  imageData?: string;
  builtinKey?: string;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  characterId: string;
  sender: 'user' | 'character' | 'system_event';
  text: string;
  timestamp: number;
  emotion?: LoadEmotion;
  action?: LoadAction;
  quoteTo?: MessageQuote;
  card?: ChatCardPayload;
}

export interface DiaryEntry {
  id: string;
  characterId: string;
  author: 'character' | 'user';
  title: string;
  content: string;
  createdAt: number;
}

export type WalletTxType = 'income' | 'expense';

export interface WalletTransaction {
  id: string;
  title: string;
  subtitle: string;
  amount: number;
  type: WalletTxType;
  category: 'transfer' | 'shop' | 'gift' | 'init' | 'red_packet' | 'family_card' | 'recharge';
  timestamp: number;
}

export interface ShopAddress {
  id: string;
  recipient: string;
  phone: string;
  districtName: string;
  streetDetail: string;
  mapSeed: number;
}

export interface ShopOrder {
  id: string;
  productId: string;
  productName: string;
  category: string;
  price: number;
  quantity: number;
  mode: 'self' | 'gift_for_char' | 'char_pay' | 'char_gift_to_user';
  status: 'paid' | 'waiting_char_pay' | 'paid_by_char';
  address: ShopAddress;
  createdAt: number;
}

export interface BrowserHistoryItem {
  id: string;
  title: string;
  domain: string;
  category: string;
  visitedAt: number;
  durationLabel: string;
  summary: string;
  content: string;
}

export interface ForumReply {
  id: string;
  author: string;
  avatarStyle: 'classic' | 'cool' | 'pastel' | 'ink';
  avatarSeed: number;
  content: string;
  createdAt: number;
  replyTo?: string;
}

export interface ForumPost {
  id: string;
  board: '校园日常' | '深夜树洞' | '奇怪见闻' | '二手闲置';
  author: string;
  avatarSeed: number;
  title: string;
  content: string;
  likes: number;
  likedByMe?: boolean;
  createdAt: number;
  replies: ForumReply[];
}

export interface ForumProfile {
  nickname: string;
  avatarStyle: 'classic' | 'cool' | 'pastel' | 'ink';
  mood: 'casual' | 'warm';
  initialized: boolean;
}

export type ThinkingPreset = 'LOW' | 'MEDIUM' | 'HIGH';
export type RpStyle = 'wechat_casual' | 'hybrid_action' | 'literary_rp';
export type ApiMode = 'builtin' | 'custom';

export interface EngineConfig {
  thinkingLevel: ThinkingPreset;
  historyLimit: number;
  worldbookScanDepth: number;
  maxWorldbookEntries: number;
  splitBubbles: boolean;
  rpStyle: RpStyle;
  customSystemTail: string;
  apiMode?: ApiMode;
  customApiUrl?: string;
  customApiKey?: string;
  customModel?: string;
}

export type BubbleTheme = 'soft_lime' | 'wechat' | 'slate' | 'mist';
export type DesktopTheme = 'dark_editorial' | 'light_cream';
export type CompanionMode = 'chat' | 'study' | 'work' | 'sleep';
export type CompanionOutfit = 'casual' | 'uniform' | 'outing';
export type CompanionDecor =
  | 'home_kt1'
  | 'street_dusk'
  | 'bedroom_quiet'
  | 'rooftop_corridor'
  | 'window_tea'
  | 'student_desk'
  | 'night_kt1'
  | 'minimal';
export type LoadEmotion =
  | 'gentle_peek'
  | 'neutral'
  | 'blush'
  | 'smirk'
  | 'angry'
  | 'peek'
  | 'blink'
  | 'sad'
  | 'sleepy';

export type LoadAction =
  | 'none'
  | 'stretch'
  | 'pat_head'
  | 'lean_in'
  | 'head_tilt'
  | 'adjust_collar'
  | 'relax_sigh'
  | 'read_notes'
  | 'window_gaze';

export interface PhoneSettings {
  lockWallpaper: string;
  desktopWallpaper: string;
  chatWallpaper?: string;
  autoPlayVoice?: boolean;
  lockQuote: string;
  desktopFooterText: string;
  showLockPreview: boolean;
  bubbleTheme: BubbleTheme;
  screenWatchEnabled?: boolean;
  desktopTheme: DesktopTheme;
  desktopThemeCustomized?: boolean;
  gridColumns: 2 | 3;
  desktopMode: 'workbench' | 'pure';
  desktopGridOrder?: PhoneAppId[];
  desktopDockOrder?: PhoneAppId[];
}

export interface AppLockInfo {
  lockedAt: number;
  unlockAt: number;
  durationMin: number;
  reason: string;
  question?: string;
  characterId: string;
  lockedByName: string;
  maxHints: 1 | 2;
  hintsUsed: number;
  hardCoax?: boolean;
}

export interface FamilyCardInfo {
  bound: boolean;
  characterId: string;
  cardNumber: string;
  monthlyLimit: number;
  monthlySpent: number;
  boundAt?: number;
  unboundAt?: number;
  unboundViaService?: boolean;
}

export interface WeatherSnapshot {
  tempC: number;
  conditionText: string;
  isRainy: boolean;
  isCold: boolean;
  isDay: boolean;
  source: 'gps' | 'fallback';
  fetchedAt: number;
}

export interface ScheduleItem {
  id: string;
  characterId: string;
  dateStr: string;
  startTime: string;
  durationMin: number;
  title: string;
  location?: string;
  monologue?: string;
  importance?: 'normal' | 'important';
  iconKind?: 'sleep' | 'work' | 'meal' | 'leisure' | 'study';
  source?: 'ai' | 'manual';
}

export interface FixedRoutineItem {
  id: string;
  characterId: string;
  title: string;
  startTime: string;
  endTime: string;
  kind: 'sleep' | 'activity';
}

export interface AppState {
  activeCharacterId: string;
  lastView?: 'lock' | 'home' | PhoneAppId;
  lockedApps?: Partial<Record<PhoneAppId, AppLockInfo>>;
  loadMsgSeenAt?: number;
  lockEscalation?: {
    stage: 0 | 1 | 2 | 3;
    startedAt: number;
    lastWarnAt: number;
    targetCharMsgId?: string;
  };
  familyCard?: FamilyCardInfo;
  bankService?: BankServiceState;
  sentCheckinPhotoKeys?: string[];
  weatherCache?: WeatherSnapshot;
  loadPhoneUnlocked?: boolean;
  loadPhoneOfferedAt?: number;
  schedules?: ScheduleItem[];
  fixedRoutines?: FixedRoutineItem[];
  walletBalance: number;
  walletName: string;
  walletCardNumber: string;
  walletCardMasked: boolean;
  walletTransactions: WalletTransaction[];
  shopCart: Array<{ productId: string; quantity: number }>;
  shopOrders: ShopOrder[];
  shopAddresses: ShopAddress[];
  browserHistory: BrowserHistoryItem[];
  forumProfile: ForumProfile;
  forumPosts: ForumPost[];
  companionMode: CompanionMode;
  companionOutfit: CompanionOutfit;
  companionDecor?: CompanionDecor;
  companionDefaultEmotion: LoadEmotion;
  companionRoamHidden?: boolean;
  companionRoamPos?: { x: number; y: number };
  companionMessages: ChatMessage[];
  customStickers?: CustomStickerItem[];
  characters: CharacterCard[];
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  messages: ChatMessage[];
  diaries: DiaryEntry[];
  engine: EngineConfig;
  settings: PhoneSettings;
}
