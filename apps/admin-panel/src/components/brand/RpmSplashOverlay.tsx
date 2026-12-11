import React, { useEffect, useState, useMemo } from 'react';
import { RpmLogo } from './RpmLogo';

const SESSION_KEY = 'rpm_admin_splash_seen';

/**
 * Animated RPM Particle Splash Overlay for the Admin Panel.
 * Plays once per browser session (~2.3s), respects prefers-reduced-motion,
 * and allows instant click-to-skip with a hard failsafe timeout.
 */
export const RpmSplashOverlay: React.FC = () => {
  const [visible, setVisible] = useState(() => {
    try {
      return sessionStorage.getItem(SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [fading, setFading] = useState(false);

  const particles = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const angle = (i / 22) * Math.PI * 2 + (i % 3) * 0.25;
        const dist = 120 + ((i * 41) % 130);
        return {
          id: i,
          x: Math.round(Math.cos(angle) * dist),
          y: Math.round(Math.sin(angle) * dist * 0.72),
          size: i % 3 === 0 ? 10 : i % 2 === 0 ? 7 : 5,
          color: i % 2 === 0 ? '#BA9F71' : '#E6D9BF',
          delayMs: (i % 6) * 35,
        };
      }),
    []
  );

  const dismiss = () => {
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setVisible(false);
  };

  useEffect(() => {
    if (!visible) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fadeTimer = setTimeout(() => setFading(true), reduced ? 600 : 2050);
    const doneTimer = setTimeout(dismiss, reduced ? 850 : 2400);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      onClick={dismiss}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && dismiss()}
      aria-label="Skip RPM intro animation"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0E0C09] transition-opacity duration-300 cursor-pointer select-none ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle radial glow halo */}
      <div className="rpm-splash-glow pointer-events-none absolute h-64 w-64 rounded-full bg-[#BA9F71]/20 blur-2xl" />

      {/* Converging emerald & mint particles */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
        {particles.map((p) => (
          <span
            key={p.id}
            className="rpm-splash-particle absolute rounded-full"
            style={
              {
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: p.color,
                '--sx': `${p.x}px`,
                '--sy': `${p.y}px`,
                animationDelay: `${p.delayMs}ms`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Official RPM Logo Reveal */}
      <div className="rpm-splash-logo relative z-10 flex flex-col items-center">
        <RpmLogo variant="dark" size="lg" subtitle="" />
        <p className="rpm-splash-tagline mt-4 text-sm font-semibold tracking-wide text-[#E6D9BF]">
          Connecting people with expertise
        </p>
      </div>
    </div>
  );
};
