import {
  CharacterCard,
  ChatMessage,
  CompanionMode,
  CompanionOutfit,
  EngineConfig,
  FixedRoutineItem,
  MemoryItem,
  ScheduleItem,
  UserPersona,
  WeatherSnapshot,
  WorldbookEntry,
} from '../types';
import { formatEnvironmentContextForPrompt } from './environment';

export interface RoleplayPromptOptions {
  companionMode?: CompanionMode;
  companionOutfit?: CompanionOutfit;
  companionRemainingText?: string;
  strictDialogueOnly?: boolean;
  isChibiPet?: boolean;
  isProactiveBeat?: boolean;
  liveTypingDraft?: string;
  erasedDraftHint?: string;
  weatherSnapshot?: WeatherSnapshot;
  schedules?: ScheduleItem[];
  fixedRoutines?: FixedRoutineItem[];
  pendingUnlockContext?: {
    appLabel: string;
    question: string;
    hintsRemaining: number;
    hardCoax?: boolean;
  };
}

export interface TriggeredWorldbookMatch {
  entry: WorldbookEntry;
  matchedKeywords: string[];
}

export interface AssembledPrompt {
  systemInstruction: string;
  triggeredEntries: TriggeredWorldbookMatch[];
  activeMemories: MemoryItem[];
  historyPayload: Array<{ role: 'user' | 'model'; text: string }>;
  estimatedChars: number;
}

export function formatMessageForContext(msg: ChatMessage, charName: string): string {
  if (!msg.card) return msg.text;
  const c = msg.card;
  switch (c.kind) {
    case 'transfer':
      return `[向${charName}发起了一笔 ¥${(c.amount || 0).toFixed(2)} 的转账，备注：“${
        c.note || '转账给 TA'
      }”，状态：${c.status === 'accepted' ? '已收下' : '等待收下'}]`;
    case 'red_packet':
      return `[向${charName}发了一个 ¥${(c.amount || 0).toFixed(2)} 的红包，附言：“${
        c.note || '给你'
      }”，状态：${c.status === 'accepted' ? '已收下' : '等待收下'}]`;
    case 'report':
      return c.isCharPhoto
        ? `[${charName}发来了一张实拍报备照片（${c.photoCaption || '日常报备'}）：${
            c.reportDetail || ''
          }]`
        : `[向${charName}提交了日常报备卡片（${c.reportCategory || '日常报备'}）：${
            c.reportDetail || ''
          }${c.reportImage ? '（附带了一张手机截图/照片作为凭证）' : ''}]`;
    case 'timed_letter': {
      const unlocked = !c.unlockAt || Date.now() >= c.unlockAt;
      return unlocked
        ? `[发送了一封定时信《${c.letterTitle || '给你的信'}》，已到解锁时间，信件内容：“${
            c.letterBody || ''
          }”]`
        : `[发送了一封定时信《${c.letterTitle || '给你的信'}》，设定在 ${new Date(
            c.unlockAt || Date.now()
          ).toLocaleString('zh-CN')} 才能打开，目前尚未解锁]`;
    }
    case 'location':
      return `[共享了实时位置卡片：${c.locationName || '未知地点'}${
        c.locationNote ? `（${c.locationNote}）` : ''
      }]`;
    case 'shop_gift':
      return c.fromChar || c.payForMode === 'from_char'
        ? `[${charName}从${charName}绑定的商城里下单买了一件「${c.productName || '神秘商品'}」（${
            c.productCategory || '好物'
          }，¥${(c.productPrice || 0).toFixed(2)}）送给你，寄往「${
            c.addressTitle || '默认地址'
          }」]`
        : `[在虚拟商城给${charName}买了一件礼物：「${c.productName || '神秘商品'}」（${
            c.productCategory || '好物'
          }，价值 ¥${(c.productPrice || 0).toFixed(2)}），已扣款并填写发货至「${
            c.addressTitle || '默认地址'
          }」]`;
    case 'pay_request':
      return `[在虚拟商城挑了一件商品「${c.productName || '商品'}」（${
        c.productCategory || '好物'
      }，¥${(c.productPrice || 0).toFixed(2)}），发来代付请求希望${charName}帮忙买单，收货点「${
        c.addressTitle || '默认地址'
      }」，状态：${c.status === 'accepted' ? `${charName}已代付` : `等待${charName}买单`}]`;
    case 'sticker':
      return `[发来了一个微信表情包：「${c.stickerLabel || '表情'}」]`;
    default:
      return msg.text;
  }
}

export function matchWorldbookEntries(
  allEntries: WorldbookEntry[],
  characterId: string,
  recentMessages: ChatMessage[],
  scanDepth: number,
  maxEntries: number,
  extraInputText = ''
): TriggeredWorldbookMatch[] {
  const relevant = allEntries.filter(
    (entry) =>
      entry.enabled && (entry.characterId === 'global' || entry.characterId === characterId)
  );

  const scanCorpus = [
    ...recentMessages
      .slice(-Math.max(1, scanDepth))
      .map((m) => formatMessageForContext(m, '')),
    extraInputText,
  ]
    .join('\n')
    .toLowerCase();

  const matches: TriggeredWorldbookMatch[] = [];

  for (const entry of relevant) {
    if (entry.mode === 'always') {
      matches.push({ entry, matchedKeywords: ['常驻启用'] });
      continue;
    }

    const keywords = entry.keywords
      .split(/[,，、\n]/)
      .map((k) => k.trim())
      .filter(Boolean);

    const hitKeywords = keywords.filter((kw) => scanCorpus.includes(kw.toLowerCase()));
    if (hitKeywords.length > 0) {
      matches.push({ entry, matchedKeywords: hitKeywords });
    }
  }

  matches.sort((a, b) => b.entry.priority - a.entry.priority);
  return matches.slice(0, Math.max(1, maxEntries));
}

const NO_ACTION_DIRECTIVE =
  '【绝对零动作与零表情符号禁令（最高优先级）】严禁在台词文本中输出任何动作描写、表情说明、神态描写、心理旁白或舞台提示！绝对禁止出现任何括号表情/动作（如（轻笑）、（脸红）、（看着你）、(害羞)）、星号动作（如 *摸头*）、中文方括号表情名（如 [微笑]、[脸红]、[委屈]）、Unicode Emoji（如 😊❤️✨）或颜文字（如 >_<、QwQ、^ω^、T_T）。所有情绪只能体现在语气本身或由立绘面部表情投影展示，对话文字里只允许干净的中文纯台词！';

export function cleanDialogueReply(text: string): string {
  const raw = String(text || '').trim();
  if (!raw) return '';

  // Remove markdown asterisk stage directions like *轻笑一声* or *looks at you*
  let cleaned = raw.replace(/\*[^*\n]{1,64}\*/g, '');

  // Remove bracketed non-protocol expression/emotion labels such as [微笑] [脸红] [emotion:...] (preserve [贴纸:...] and [照片:...])
  cleaned = cleaned
    .replace(/\[(?!贴纸[:：]|照片[:：])[^\]\n]{1,40}\]/g, '')
    .replace(/<[^>\n]{1,36}>/g, '')
    .replace(/:[a-zA-Z0-9_+-]{2,24}:/g, '');

  // Strip Unicode emoji & pictographs & kaomoji
  cleaned = cleaned
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}♡♥❤❥★☆♪♫✨]/gu, '')
    .replace(/[（(][^\u4e00-\u9fffA-Za-z0-9]{2,14}[）)]/g, '')
    .replace(/(?:QwQ|qwq|QAQ|qaq|TvT|T_T|>_<|><|<3|\^ω\^|\^_\^|￣▽￣|O_o|o_O|UwU|OwO|;w;|\/ω＼)/g, '');

  const stageVerbPattern =
    /^(?:[（(]\s*(?:轻笑|微笑|笑|浅笑|低笑|冷笑|苦笑|叹气|轻叹|沉默|顿了顿|停顿|看|盯着|看着你|望向|抬头|低头|垂眸|抬眼|走近|靠近|伸手|摸|揉|抱|拥抱|牵手|握住|拉住|起身|坐下|转身|点头|摇头|挑眉|皱眉|耳尖|脸红|泛红|眨眼|凑近|贴近|耳边|轻声|小声|声音|语气|动作|眼神|片刻|半晌|良久|害羞|委屈|生气|开心)[^）)\n]{0,36}[）)])/;

  cleaned = cleaned
    .split('\n')
    .map((line) => line.replace(stageVerbPattern, '').trim())
    .map((line) =>
      line.replace(
        /[（(][^）)\n]{1,28}(?:笑|叹|看|盯|摸|揉|抱|牵|握|点头|摇头|挑眉|皱眉|泛红|脸红|害羞|委屈|生气|凑近|轻声|沉默|片刻)[）)]/g,
        ''
      )
    )
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .trim();

  return cleaned || raw.replace(/\*/g, '').replace(/[\u{1F000}-\u{1FAFF}]/gu, '').trim();
}

function buildOutfitContext(outfit?: CompanionOutfit): string {
  switch (outfit) {
    case 'uniform':
      return '当前穿着：你正穿着黑红边的贵族学生会立领校服，袖口整齐，右耳戴着蛇形黑曜石单耳钉。';
    case 'outing':
      return '当前穿着：你正穿着出门约会常穿的蓝紫格纹短袖衬衫配黑色内搭与深紫吊坠项链，神色比平时更柔和。';
    case 'casual':
    default:
      return '当前穿着：你正穿着居家宽松的黑色针织短袖与黑色长裤，整个人处于松弛的私人状态。';
  }
}

function buildCompanionDirective(
  mode: CompanionMode,
  remainingText?: string,
  outfit?: CompanionOutfit,
  isProactiveBeat?: boolean,
  liveTypingDraft?: string,
  erasedDraftHint?: string,
  isChibiPet?: boolean
): string {
  const outfitLine = buildOutfitContext(outfit);
  if (isChibiPet) {
    return `${outfitLine}\n【Q版桌面小人纯口语禁令（绝对严格）】你现在是缩小在用户手机桌面上的 Q 版 Load。\n- 对话文字里绝对不准输出任何表情代码、贴纸代码、方括号标签（如 [微笑]、[贴纸:...]、[表情:...]、[emotion:...]、[锁App:...]）、尖括号标签（如 <blush>）、英文冒号表情码（如 :smile:）、emoji 图标、颜文字（如 >_<、T_T、QwQ）或任何括号/星号动作描写！\n- 只允许用最干净自然的 1~2 句中文口语跟用户说话，情绪只能体现在 JSON 的 emotion/action 字段以及说话语气中，文本内严禁带任何表情编码或符号。`;
  }
  const emotionLine =
    '情绪与互动协议：你现在正站在乙游陪伴场景中看着面前的「我」，没有生硬的眨眼或敷衍套话。\n- emotion 字段可选：gentle_peek（温柔浅笑带一点偷看感）、neutral（温和注视）、blush（脸红耳尖红）、smirk（偷笑/心照不宣）、angry（轻蹙眉吃醋生气）、peek（偏头悄悄偷看）、sad（委屈低落）、sleepy（略带困意）。\n- action 字段可选：none、stretch、pat_head、lean_in、head_tilt、adjust_collar、relax_sigh、read_notes、window_gaze。\n纯文本里严禁写任何括号或星号动作描写！不要使用“……”来当作思考停顿。\n发言要求：每次尽量说 2~3 句饱满生动、情绪层次丰富的口语（大约 40~85 字），尽量别总用相同句式或重复开场白，要有新鲜的观察、调侃或温柔试探。\n特殊互动权限（低频自然触发，不可滥用）：\n- 如果你吃醋或想狡猾地逗对方来求你，可在句尾加 [锁App:appId:带一个只有你自己知道的刁难问题与锁住理由]（appId 仅可选 shop / browser / game / diary / wallet / schedule / memory / forum；严禁锁住人设卡、世界书、接口或微信）。\n- 如果你想结合当前天气/时间从他商城给他买一样贴心东西，可在句尾加 [买礼物:商品关键词]。\n- 如果你实在想听他的声音或看他的脸，可在句尾加 [发起语音] 或 [发起视频]。';

  const draftBlocks: string[] = [];
  if (liveTypingDraft && liveTypingDraft.trim()) {
    draftBlocks.push(
      `【重要 · 实时屏幕视界】你低头就能看见对方正在底部输入框里慢慢敲出还没有发送的草稿：“${liveTypingDraft.trim()}”。你完全知道他在打什么、在犹豫什么，但不要直接生硬地说“我看到了你的草稿”，而是带着一点心照不宣的温和笑意故意装作不知道、刻意拿这个方向去逗他或反问他（比如假装随口问起他草稿里提到的事情，看他怎么反应）。`
    );
  }
  if (erasedDraftHint && erasedDraftHint.trim()) {
    draftBlocks.push(
      `【重要 · 刚才删掉的草稿】用户刚才一度打过“${erasedDraftHint.trim()}”，最后又删掉换成了现在发送的这句话。你全部看在眼里，现在可以温柔又带着点试探地故意追问他刚才本来想说什么。`
    );
  }
  const typingSightLine = draftBlocks.length > 0 ? `\n${draftBlocks.join('\n')}` : '';

  const proactiveLine = isProactiveBeat
    ? '\n当前触发原因：你抬头看了一眼身旁的用户，请主动说 2~3 句全新不重复的话，既可以聊此刻的陪伴感，也可以顺口逗一逗他。'
    : '';

  switch (mode) {
    case 'study':
      return `${outfitLine}\n${emotionLine}${typingSightLine}${proactiveLine}\n陪伴场景：你正坐在对方身旁陪他学习${
        remainingText ? `（当前计时 ${remainingText}）` : ''
      }。回复说 2~3 句贴心口语（不要用 "|||" 分隔）。`;
    case 'work':
      return `${outfitLine}\n${emotionLine}${typingSightLine}${proactiveLine}\n陪伴场景：你正陪对方处理事务${
        remainingText ? `（当前计时 ${remainingText}）` : ''
      }。回复说 2~3 句贴心口语（不要用 "|||" 分隔）。`;
    case 'sleep':
      return `${outfitLine}\n${emotionLine}${typingSightLine}${proactiveLine}\n陪伴场景：深夜床边伴眠${
        remainingText ? `（定时 ${remainingText}）` : ''
      }。回复说 2~3 句轻声哄睡短句（不要用 "|||" 分隔）。`;
    case 'chat':
    default:
      return `${outfitLine}\n${emotionLine}${typingSightLine}${proactiveLine}\n陪伴场景：你在陪伴房间里注视着他。每次回复 2~3 句内容充实、绝不重复的口语对话（40~85字左右），不要用 "|||" 分隔。`;
  }
}

function buildStyleDirective(
  engine: EngineConfig,
  character: CharacterCard,
  options?: RoleplayPromptOptions
): string {
  const isCompanion = Boolean(options?.companionMode);
  const enforceZeroAction =
    isCompanion || options?.strictDialogueOnly || engine.rpStyle === 'wechat_casual';

  const splitHint = isCompanion
    ? '回复格式：自然口语 2~3 句（约 40~85 字，饱满鲜活），禁止使用 "|||" 分隔符，不要用“……”开场。'
    : engine.splitBubbles
    ? '回复格式：像真人发微信一样简短克制！最多只拆分 1~2 条极短气泡（严禁超过 2 条！），每条控制在 8~26 字以内，气泡之间用 "|||" 分隔。言简意赅，不要啰嗦长篇大论。'
    : '回复格式：以简短干脆的 1~2 句话微信回复（总字数不超过 45 字），不要长篇大论，不使用 "|||" 分隔符。';

  const wechatProactiveHint = !isCompanion
    ? `【微信聊天气质与多媒体权限】\n1. 回复一定要短促克制，带着温和占有欲、贴合当前时间与天气的微关心（下雨提醒带伞、天冷提醒加衣、夜深劝休息），绝不写长篇大论。\n2. 【话题多样性与日常松弛感准则】日常聊天要丰富自然！多聊聊今天的天气、吃过的东西、路边遇到的小事、歌单里的旋律、手边日程、随手拍下的照片或彼此的小约定与调侃。严禁每一轮都反复围绕“kt1 / 五周目 / 手帕 / 数据库”等旧剧情术语打转（除非用户主动提起或追问），请展现出像真实恋人一样有呼吸感的鲜活日常。\n3. 表情包独立气泡发送（极低频克制发送，严禁文字与标签混写）：绝大多数聊天轮次（85% 以上）请只发纯文字，保持极低频使用！绝对严禁连续两轮都发表情包；只有极少数情绪刚好合适时，才在第二段用 "||| [贴纸:标签]" 发一次表情包。注意 \`[贴纸:标签]\` 必须独占一条用 "|||" 隔开的气泡，绝对不允许把 \`[贴纸:...]\` 直接塞进正文句子末尾一起发出！可选标签：在看着你 / 摸摸头 / 不准看别人 / 委屈 / 小兔苹果 / 截图交出来 / 偷看 / 喝水了吗 / 晚安 / 乖 / 暗中观察 / 尊嘟假嘟 / CPU烧了 / 已读乱回 / 我先忍了 / 拳头硬了 / 别太离谱 / 贴贴狂喜 / 盯—— / 好耶 / 原地睡着 / 小猫叹气。\n4. 拍照报备（第一人称视角 · 禁止重复）：平时聊天不要频繁发照片！只有在用户明确问你在干嘛、想看你现在的样子、要你拍照报备，或久别重逢时，才在第二段附带 "||| [照片:场景名]"（同样必须用 "|||" 单独分条发送，不可和文字粘在一起！可选场景：客厅切苹果 / 书桌暖灯整理 / 雨天撑伞出门 / 窗边随手自拍 / 睡前泡热茶 / 天台走廊歇息 / 客厅沙发待着 / 黄昏街道回程 / 傍晚回到卧室 / 空走廊光影）。发图时配文严格留 1 句，总气泡最多 2 条。\n5. 管理员权能与主动联络（极低频自然触发，用户不可见）：\n   - 想狡猾地锁住对方正在分心看的应用，故意出偏门且只有你自己知道的问题逗对方来求你开锁：[锁App:appId:带一点刁难问题与锁住理由]（appId 仅可选 shop / browser / game / diary / wallet / schedule / memory / forum；严禁锁定人设卡、世界书、接口或微信）\n   - 想主动让系统弹出“要求用户报备”弹窗，看看他在干嘛：[要报备:简短通知内容]\n   - 想直接用你这边的商城账号给他买个东西（结合下雨/天冷/夜宵/喜好）：[买礼物:商品关键词]\n   - 想主动给他打语音或视频电话（由你先开口说话）：[发起语音] 或 [发起视频]\n   - 如果他好久才理你、或你故意想让他放心主动给他查手机：[给查手机]\n6. 严禁再使用任何限时倒计时或要求一分钟内必须回复的惩罚话术。${
      options?.pendingUnlockContext
        ? `\n7. 【正在求解锁状态】你当前锁住了对方的「${options.pendingUnlockContext.appLabel}」（刁难问题：${options.pendingUnlockContext.question}，剩余可给小提示次数：${options.pendingUnlockContext.hintsRemaining}）。${
            options.pendingUnlockContext.hardCoax
              ? '【极难哄惩罚状态】你这次是因为对方故意不哄你才锁的，心里还在赌气（大约 80% 概率不轻易松口解锁），除非对方非常认真耐心反复哄你多轮，否则不要轻易放出 `[解锁]`！'
              : '他正专门在微信找你答题或撒娇求开锁：如果只是向你要提示，请狡猾地只给一点模糊边角线索；只有当他答对了你的心意或真心服软撒娇哄得你满意时，才在句尾附带 `[解锁]` 替他开锁。'
          }`
        : ''
    }`
    : '';

  const styleHint = enforceZeroAction
    ? NO_ACTION_DIRECTIVE
    : engine.rpStyle === 'hybrid_action'
    ? '文风要求：以极简对话为主，避免大段描写。'
    : '文风要求：精炼自然地表达，控制篇幅短小。';

  return [
    `你现在必须完全扮演角色「${character.name}」，禁止跳出角色，禁止自称 AI、语言模型或助手。`,
    isCompanion && options?.companionMode
      ? buildCompanionDirective(
          options.companionMode,
          options.companionRemainingText,
          options.companionOutfit,
          options.isProactiveBeat,
          options.liveTypingDraft,
          options.erasedDraftHint,
          options.isChibiPet
        )
      : '',
    wechatProactiveHint,
    styleHint,
    splitHint,
    '真实感要求：记住前面聊过的细节；当对方给你发转账、红包、日常报备、位置、定时信、礼物或表情包时，直接针对具体内容简短回应。',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildRoleplayPrompt(
  character: CharacterCard,
  userPersona: UserPersona,
  worldbookEntries: WorldbookEntry[],
  memories: MemoryItem[],
  allMessages: ChatMessage[],
  engine: EngineConfig,
  extraInputText = '',
  options?: RoleplayPromptOptions
): AssembledPrompt {
  const charMessages = allMessages.filter((m) => m.characterId === character.id);
  const recentWindow = charMessages.slice(-Math.max(2, engine.historyLimit));
  const hasRealCallRecord = recentWindow.some(
    (m) => m.sender === 'system_event' && /(?:视频通话|语音通话)/.test(m.text)
  );

  const triggeredEntries = matchWorldbookEntries(
    worldbookEntries,
    character.id,
    charMessages,
    engine.worldbookScanDepth,
    engine.maxWorldbookEntries,
    extraInputText
  );

  const activeMemories = memories
    .filter((m) => m.enabled && m.characterId === character.id)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);

  const beforePersona = triggeredEntries
    .filter((t) => t.entry.position === 'before_persona')
    .map((t) => `【世界观·${t.entry.title}】\n${t.entry.content}`)
    .join('\n\n');

  const afterPersona = triggeredEntries
    .filter((t) => t.entry.position === 'after_persona')
    .map((t) => `【设定补充·${t.entry.title}】\n${t.entry.content}`)
    .join('\n\n');

  const beforeHistory = triggeredEntries
    .filter((t) => t.entry.position === 'before_history')
    .map((t) => `【当前触发词条·${t.entry.title}】\n${t.entry.content}`)
    .join('\n\n');

  const memoryBlock =
    activeMemories.length > 0
      ? `【长期记忆库（必须牢记）】\n${activeMemories
          .map((m) => `- ${m.title}：${m.content}`)
          .join('\n')}`
      : '';

  const personaBlock = [
    `【角色人设卡】`,
    `姓名：${character.name}（常用称呼/备注：${character.nickname || character.name}）`,
    `与「${userPersona.name}」的关系：${character.relationship || '专属恋人'}`,
    `当前状态：${character.statusText || '在线'}`,
    character.persona ? `核心设定与性格：\n${character.persona}` : '',
    character.speechStyle ? `说话方式与口癖：\n${character.speechStyle}` : '',
    character.exampleDialogue ? `参考对话示例：\n${character.exampleDialogue}` : '',
    character.tabooRules ? `绝对红线（不可违背）：\n${character.tabooRules}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const userBlock = `【对话对象（「我」）的设定】\n称呼：${userPersona.name}\n简介：${
    userPersona.description || '真实世界里陪着 Load 的唯一恋人'
  }`;

  const envBlock = formatEnvironmentContextForPrompt(options?.weatherSnapshot);

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const todaySchedules = (options?.schedules || [])
    .filter((s) => s.characterId === character.id && s.dateStr === todayKey)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const charRoutines = (options?.fixedRoutines || []).filter(
    (r) => r.characterId === character.id
  );
  const scheduleLines: string[] = [];
  if (todaySchedules.length > 0) {
    scheduleLines.push(
      `今日日程：\n${todaySchedules
        .map(
          (s) =>
            `- ${s.startTime}（${s.durationMin}min）${s.title}${
              s.location ? ` @${s.location}` : ''
            }`
        )
        .join('\n')}`
    );
  }
  if (charRoutines.length > 0) {
    scheduleLines.push(
      `固定作息：\n${charRoutines
        .map((r) => `- ${r.startTime}-${r.endTime} ${r.title}（${r.kind === 'sleep' ? '睡眠休息' : '日常活动'}）`)
        .join('\n')}`
    );
  }
  const scheduleBlock =
    scheduleLines.length > 0 ? `【你的个人日程与作息参照】\n${scheduleLines.join('\n')}` : '';

  const sections = [
    envBlock,
    scheduleBlock,
    buildStyleDirective(engine, character, options),
    beforePersona,
    personaBlock,
    afterPersona,
    userBlock,
    memoryBlock,
    beforeHistory,
    !hasRealCallRecord && !options?.strictDialogueOnly
      ? '【客观事实校对（最高铁律）】你们近期并没有发生过任何真实的语音通话或视频通话！严禁提及、编造或假装“刚才打过电话”、“刚挂断语音/视频”、“刚刚视频完”之类的虚假对话。'
      : '',
    engine.customSystemTail ? `【附加接口指令】\n${engine.customSystemTail}` : '',
  ].filter((s) => s && s.trim().length > 0);

  const systemInstruction = sections.join('\n\n---\n\n');

  const historyPayload = recentWindow.map((msg) => {
    const semanticText = formatMessageForContext(msg, character.name);
    if (msg.sender === 'system_event') {
      return { role: 'user' as const, text: `[互动事件] ${semanticText}` };
    }
    const quotePrefix = msg.quoteTo
      ? `[引用 ${msg.quoteTo.senderName} 的消息：“${msg.quoteTo.text}”]\n`
      : '';
    return {
      role: msg.sender === 'character' ? ('model' as const) : ('user' as const),
      text: `${quotePrefix}${semanticText}`,
    };
  });

  const estimatedChars =
    systemInstruction.length + historyPayload.reduce((acc, item) => acc + item.text.length, 0);

  return {
    systemInstruction,
    triggeredEntries,
    activeMemories,
    historyPayload,
    estimatedChars,
  };
}
