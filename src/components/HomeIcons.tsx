import React from 'react';
import { DesktopTheme, PhoneAppId } from '../types';

import chatIconImg from '../assets/images/icon_still_clover_book_1796446949643.jpg';
import forumIconImg from '../assets/images/icon_ins_bunny_plush_1796634932864.jpg';
import walletIconImg from '../assets/images/icon_still_porcelain_cup_1796446951279.jpg';
import shopIconImg from '../assets/images/icon_photo_cake_lace_1796446275423.jpg';
import scheduleIconImg from '../assets/images/icon_ins_cream_diary_1796634932314.jpg';
import gameIconImg from '../assets/images/icon_photo_cat_1796446274720.jpg';
import browserIconImg from '../assets/images/icon_still_glass_bottle_1796446950069.jpg';
import locksIconImg from '../assets/images/icon_still_watch_cross_1796446949631.jpg';
import memoryIconImg from '../assets/images/icon_still_eye_polaroid_1796446950239.jpg';
import diaryIconImg from '../assets/images/icon_ins_white_window_1796634932582.jpg';
import engineIconImg from '../assets/images/icon_still_film_camera_1796446950888.jpg';
import worldbookIconImg from '../assets/images/icon_photo_silver_jewelry_1796446274988.jpg';
import characterIconImg from '../assets/images/icon_photo_night_sky_1796446275993.jpg';

const ICON_PHOTO_MAP: Record<PhoneAppId, string> = {
  chat: chatIconImg,
  forum: forumIconImg,
  wallet: walletIconImg,
  shop: shopIconImg,
  schedule: scheduleIconImg,
  game: gameIconImg,
  browser: browserIconImg,
  locks: locksIconImg,
  memory: memoryIconImg,
  diary: diaryIconImg,
  engine: engineIconImg,
  worldbook: worldbookIconImg,
  character: characterIconImg,
};

const ICON_LABELS: Record<PhoneAppId, string> = {
  chat: '微信',
  schedule: '日程',
  forum: '陪伴',
  game: '小游戏',
  wallet: '钱包',
  shop: '商城',
  character: '人设卡',
  worldbook: '世界书',
  memory: '记忆本',
  diary: '日记',
  browser: '浏览器',
  engine: '引擎备份',
  locks: '锁记录',
};

interface AppIconArtProps {
  appId: PhoneAppId;
  theme: DesktopTheme;
  characterAvatar?: string;
}

/**
 * Cream-white Korean ins editorial square photo-collage icons matching Reference Pic 2.
 */
export const HomeAppIconArt: React.FC<AppIconArtProps> = ({ appId, theme }) => {
  const isLight = theme === 'light_cream';
  const photoSrc = ICON_PHOTO_MAP[appId] || chatIconImg;
  const label = ICON_LABELS[appId] || appId;

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex items-center justify-center ${
        isLight ? 'bg-[#FAF9F7]' : 'bg-[#212124]'
      }`}
    >
      <img
        src={photoSrc}
        alt={label}
        draggable={false}
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover select-none pointer-events-none transition-all ${
          isLight
            ? 'brightness-[1.07] contrast-[0.91] saturate-[0.72]'
            : 'grayscale contrast-[1.08] brightness-[0.86]'
        }`}
      />
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none ${
          isLight
            ? 'bg-gradient-to-br from-white/30 via-transparent to-stone-200/15 ring-1 ring-inset ring-white/80'
            : 'bg-gradient-to-b from-white/[0.06] via-transparent to-black/30 ring-1 ring-inset ring-white/15'
        }`}
      />
    </div>
  );
};
