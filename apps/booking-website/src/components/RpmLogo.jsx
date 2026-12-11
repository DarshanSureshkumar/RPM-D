import React from 'react';

export function RpmLogo({ variant = 'light', subtitle = 'SERVICES MARKETPLACE', size = 'md' }) {
  const iconPx = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;
  const isDark = variant === 'dark';
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg width={iconPx} height={iconPx} viewBox="0 0 48 48" fill="none" className="shrink-0">
        <rect x="2" y="2" width="44" height="44" rx="14" fill={isDark ? '#00C99A' : '#173D35'} />
        <path
          d="M14 33V15H24.5C29.2 15 32.5 17.8 32.5 22C32.5 25.1 30.6 27.4 27.6 28.4L33.5 34.5"
          stroke={isDark ? '#173D35' : '#00C99A'}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="23.5" cy="22" r="3.2" fill={isDark ? '#FFFFFF' : '#DDF8EC'} />
      </svg>
      <div className="leading-tight">
        <div className={`font-display font-extrabold tracking-tight ${size === 'lg' ? 'text-2xl' : 'text-lg'} ${isDark ? 'text-white' : 'text-[#173D35]'}`}>
          RPM
        </div>
        {subtitle && (
          <div className={`text-[9px] font-bold tracking-[0.14em] uppercase ${isDark ? 'text-[#DDF8EC]/80' : 'text-[#0A8F6F]'}`}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
