'use client';

import { Image as ImageIcon } from 'lucide-react';
import { useAmbient } from '@/contexts/AmbientContext';

export function ProfileThemeButton() {
  const { openSceneryModal } = useAmbient();
  return (
    <button type="button" onClick={() => openSceneryModal('profile')}
      aria-label="Customize profile background"
      className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/[0.06] px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-200">
      <ImageIcon size={15} className="text-emerald-200" aria-hidden />
      Customize Theme
    </button>
  );
}
