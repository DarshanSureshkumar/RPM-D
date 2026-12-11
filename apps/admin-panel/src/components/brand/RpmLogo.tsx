import React from 'react';

interface RpmLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Unified RPM Brand Logo (transparent-background SVG symbol + RPM wordmark).
 * Shared geometric mark across Admin Panel, Customer App, and Expertise App.
 */
export const RpmLogo: React.FC<RpmLogoProps> = ({
  variant = 'dark',
  compact = false,
  subtitle = 'SERVICES PLATFORM',
  size = 'md',
}) => {
  const iconPx = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;
  const wordSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  const isDarkBg = variant === 'dark';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Standalone RPM Geometric Symbol (transparent outer background) */}
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="RPM Logo Symbol"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="44"
          height="44"
          rx="14"
          fill={isDarkBg ? '#00C99A' : '#173D35'}
        />
        {/* Outer precision ring arc */}
        <path
          d="M14 33V15H24.5C29.2 15 32.5 17.8 32.5 22C32.5 25.1 30.6 27.4 27.6 28.4L33.5 34.5"
          stroke={isDarkBg ? '#173D35' : '#00C99A'}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Inner mint accent node representing connected services */}
        <circle
          cx="23.5"
          cy="22"
          r="3.2"
          fill={isDarkBg ? '#FFFFFF' : '#DDF8EC'}
        />
      </svg>

      {!compact && (
        <div className="leading-tight">
          <div
            className={`font-display font-extrabold tracking-tight ${wordSize} ${
              isDarkBg ? 'text-white' : 'text-[#173D35]'
            }`}
          >
            RPM
          </div>
          {subtitle && (
            <div
              className={`text-[9px] font-bold tracking-[0.14em] uppercase ${
                isDarkBg ? 'text-[#DDF8EC]/80' : 'text-[#0A8F6F]'
              }`}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
