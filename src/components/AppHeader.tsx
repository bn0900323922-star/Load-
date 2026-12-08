import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { PhoneStatusBar } from './PhoneStatusBar';

interface AppHeaderProps {
  timeText: string;
  title: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
  bgClass?: string;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  timeText,
  title,
  onBack,
  rightSlot,
  bgClass = 'bg-white',
}) => {
  return (
    <div className={`${bgClass} border-b border-[#ECEEF2] shrink-0 z-20`}>
      <PhoneStatusBar timeText={timeText} tone="dark" />
      <div className="h-[50px] px-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回桌面"
          className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-medium text-[#8C919B] hover:text-[#6E737D] rounded-xl transition-colors shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>桌面</span>
        </button>
        <h1 className="text-[15px] font-semibold text-[#6E737D] truncate text-center">
          {title}
        </h1>
        <div className="min-w-[44px] flex items-center justify-end shrink-0">
          {rightSlot}
        </div>
      </div>
    </div>
  );
};
