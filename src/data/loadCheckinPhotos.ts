export interface LoadCheckinPhoto {
  key: string;
  label: string;
  sceneAliases: string[];
  imageUrl: string;
  defaultCaption: string;
  locationTag: string;
}

/**
 * Check-in POV & scene snapshots strictly created under 《Empty Box：空盒子》 otome backgrounds.
 * Zero duplicate URLs across the catalog.
 */
export const LOAD_CHECKIN_PHOTOS: LoadCheckinPhoto[] = [
  {
    key: 'pov_apples',
    label: '客厅切苹果',
    sceneAliases: ['客厅', '苹果', '小兔苹果', '居家', '茶几', '水果', '点心'],
    imageUrl: '/src/assets/images/emptybox_pov_apples_1796632754363.jpg',
    defaultCaption: '刚把切好的小兔苹果端到客厅木桌上，顺手拍给你看看，记得吃点东西。',
    locationTag: '公寓客厅木桌 · 窗帘旁',
  },
  {
    key: 'pov_desk',
    label: '书桌暖灯整理',
    sceneAliases: ['书房', '书桌', '学习', '工作', '笔记', '台灯', '钢笔', '耳机'],
    imageUrl: '/src/assets/images/emptybox_pov_desk_1796632754904.jpg',
    defaultCaption: '坐在房间书桌前写完了今天的笔记，窗外天快黑了，开着台灯先拍一张。',
    locationTag: '卧室书桌 · 傍晚台灯下',
  },
  {
    key: 'pov_rain_umbrella',
    label: '雨天撑伞出门',
    sceneAliases: ['下雨', '雨伞', '出门', '街道', '淋雨', '买东西', '路边'],
    imageUrl: '/src/assets/images/emptybox_pov_rain_street_1796632756135.jpg',
    defaultCaption: '撑伞走在巷子里办了点事，雨滴落得挺密的，办完就马上回去。',
    locationTag: '雨暮住宅巷 · 透明伞下',
  },
  {
    key: 'pov_selfie_hand',
    label: '窗边随手自拍',
    sceneAliases: ['自拍', '看看你', '脸', '照片', '样子', '想看你'],
    imageUrl: '/src/assets/images/emptybox_pov_selfie_1796632757638.jpg',
    defaultCaption: '不是问我在干嘛么？刚站到窗帘边按了一张，现在老实看着我了吗。',
    locationTag: '公寓客厅窗边 · 随手自拍',
  },
  {
    key: 'pov_night_tea',
    label: '睡前泡热茶',
    sceneAliases: ['睡前', '床头', '热茶', '晚安', '睡觉', '夜里', '熬夜', '喝水'],
    imageUrl: '/src/assets/images/emptybox_pov_night_tea_1796632757297.jpg',
    defaultCaption: '夜里在房间泡了一杯热茶，窗外邻居家的灯都快熄了，你也早点睡。',
    locationTag: '静夜卧室 · 暖灯热茶',
  },
  {
    key: 'pov_rooftop_corridor',
    label: '天台走廊歇息',
    sceneAliases: ['天台', '走廊', '保温杯', '学校', '放学', '散步', '喝水'],
    imageUrl: '/src/assets/images/emptybox_pov_corridor_1796632757726.jpg',
    defaultCaption: '刚路过天台外的玻璃走廊歇了口气，外头雾蒙蒙的，随手拍给你看。',
    locationTag: '天台玻璃走廊 · 窗台边',
  },
  {
    key: 'pov_living_room',
    label: '客厅沙发待着',
    sceneAliases: ['家里', '沙发', '休息', '客厅', '发呆', '在家'],
    imageUrl: '/src/assets/images/emptybox_home_kt1_1796621336561.jpg',
    defaultCaption: '刚在客厅沙发坐下来歇了会儿，桌上还放着没喝完的咖啡。',
    locationTag: '公寓客厅 · 沙发茶几',
  },
  {
    key: 'pov_street_dusk',
    label: '黄昏街道回程',
    sceneAliases: ['街角', '傍晚', '黄昏', '等消息', '时间', '回家', '路灯'],
    imageUrl: '/src/assets/images/emptybox_street_dusk_1796621336324.jpg',
    defaultCaption: '沿路往回走的时候路灯刚亮起，天色沉下来了，你在室内待着别着凉。',
    locationTag: '黄昏住宅街 · 回程路上',
  },
  {
    key: 'pov_bedroom_quiet',
    label: '傍晚回到卧室',
    sceneAliases: ['卧室', '回房', '床边', '台灯', '安静'],
    imageUrl: '/src/assets/images/emptybox_bedroom_quiet_1796621336088.jpg',
    defaultCaption: '刚回到房间把台灯点亮，笔记本放在桌上，准备待会儿找你说话。',
    locationTag: '卧室 · 台灯与床边',
  },
  {
    key: 'pov_corridor_view',
    label: '空走廊光影',
    sceneAliases: ['空走廊', '窗户', '教学楼', '阴天'],
    imageUrl: '/src/assets/images/emptybox_rooftop_corridor_1796621337009.jpg',
    defaultCaption: '这会儿走廊里没别人，玻璃地面把天光映得挺安静的，拍一张给你。',
    locationTag: '教学楼走廊 · 落地窗边',
  },
];

/**
 * Resolves a check-in photo based on scene query while strictly excluding previously sent photo keys
 * until the full catalog has been rotated through.
 */
export function resolveLoadCheckinPhoto(
  query: string,
  alreadySentKeys: string[] = []
): LoadCheckinPhoto {
  const unused = LOAD_CHECKIN_PHOTOS.filter((p) => !alreadySentKeys.includes(p.key));
  const pool = unused.length > 0 ? unused : LOAD_CHECKIN_PHOTOS;

  const q = query.trim().toLowerCase();
  if (q) {
    const exact = pool.find(
      (p) => p.label.toLowerCase() === q || p.key.toLowerCase() === q
    );
    if (exact) return exact;

    const fuzzy = pool.find(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        q.includes(p.label.toLowerCase()) ||
        p.sceneAliases.some((alias) => q.includes(alias))
    );
    if (fuzzy) return fuzzy;
  }

  // Time-aware pick within unused pool
  const hour = new Date().getHours();
  if (hour >= 22 || hour < 6) {
    const nightPick = pool.find((p) =>
      ['pov_night_tea', 'pov_bedroom_quiet'].includes(p.key)
    );
    if (nightPick) return nightPick;
  }
  if (hour >= 17 && hour < 21) {
    const eveningPick = pool.find((p) =>
      ['pov_rain_umbrella', 'pov_desk', 'pov_street_dusk'].includes(p.key)
    );
    if (eveningPick) return eveningPick;
  }

  return pool[Math.floor(Math.random() * pool.length)];
}
