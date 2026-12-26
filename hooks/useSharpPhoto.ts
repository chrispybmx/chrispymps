'use client';
import { useEffect, useState } from 'react';
import { miniatura } from '@/lib/immagini';

/** Ingrandimento: parte dalla versione gia' vista (800 px) e passa a quella
 *  nitida solo quando e' pronta. L'originale (fino a 5 MB) non serve mai. */
export function useSharpPhoto(url: string, active: boolean) {
  const [sharp, setSharp] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const wanted = Math.min(window.innerWidth, 1200) * Math.min(window.devicePixelRatio || 1, 2) > 1200 ? 1600 : 1200;
    const src = miniatura(url, wanted)!;
    const img = new Image();
    img.onload = () => { if (live) setSharp(src); };
    img.src = src;
    return () => { live = false; };
  }, [url, active]);
  return sharp ?? miniatura(url, 800);
}
