import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', children }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F1B]/55 p-4 backdrop-blur-[2px]">
      <div className={`rpm-dialog rpm-enter flex max-h-[90vh] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl`}>
        <div className="flex items-start justify-between border-b-2 border-[#00C99A] bg-[#173D35] px-5 py-4 text-white">
          <div>
            <h2 className="font-display text-base font-bold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#DDF8EC]/90">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/20 bg-white/10 p-1.5 text-[#DDF8EC] hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
