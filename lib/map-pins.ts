import { spotSymbol } from './spot-symbols';
import type { SpotType } from './types';

/* I segni sulla mappa. Da lontano uno spot e' un puntino, da vicino diventa un
   pin col simbolo; quello scelto resta identico, solo piu' grande.
   Arancione = spot, grigio = non piu' girabile. */

/** Da questo zoom in su il puntino diventa un pin col simbolo. */
export const SYMBOL_ZOOM = 14;
/** Il segno e' piccolo, l'area da toccare no. */
export const TOUCH = 44;

const INK = '#181715', PAPER = '#f6f3ee', ORANGE = '#ff6a00', GREY = '#77716a';
/** Gli stessi colori per le mappe piccole disegnate senza HTML. */
export const DOT_STYLE = { radius: 5.25, fillColor: ORANGE, color: INK, weight: 1.25, fillOpacity: 1 };
export const DOT_STYLE_SELECTED = { ...DOT_STYLE, radius: 9 };
const DOT = 12, DOT_SEL = 20, PIN = { w: 24, h: 30 }, PIN_SEL = { w: 34, h: 43 };

export interface MapSign {
  html: string;
  size: [number, number];
  anchor: [number, number];
  /** Quanto sporge il segno sopra il punto esatto. */
  rise: number;
  /** Centrato sul punto (puntino) invece che appoggiato con la punta. */
  centered: boolean;
}

export function spotSign(type: SpotType, condition: string, { selected = false, zoom = SYMBOL_ZOOM, touch = TOUCH } = {}): MapSign {
  const gone = condition !== 'alive';
  if (zoom < SYMBOL_ZOOM) {
    const d = selected ? DOT_SEL : DOT;
    const mark = gone ? `<path d="m4.4 4.4 3.2 3.2m0-3.2-3.2 3.2" stroke="${PAPER}" stroke-width="1.2" stroke-linecap="round"/>` : '';
    return {
      html: `<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5.25" fill="${gone ? GREY : ORANGE}" stroke="${INK}" stroke-width="1.25"/>${mark}</svg>`,
      size: [touch, touch], anchor: [touch / 2, touch / 2], rise: d / 2, centered: true,
    };
  }
  const size = selected ? PIN_SEL : PIN;
  const status = gone ? `<circle cx="32" cy="8" r="7" fill="${INK}"/><path d="m29 5 6 6m0-6-6 6" stroke="${PAPER}" stroke-width="2.2" stroke-linecap="round"/>` : '';
  const w = Math.max(touch, size.w), h = Math.max(touch, size.h);
  return {
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="${size.w}" height="${size.h}" viewBox="0 0 40 50"><path d="M20 47.5 5.5 30A18 18 0 1 1 34.5 30Z" fill="${gone ? GREY : ORANGE}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><g transform="translate(8 7)" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${spotSymbol(type)}"/></g>${status}</svg>`,
    size: [w, h], anchor: [w / 2, h], rise: size.h, centered: false,
  };
}

/** Il punto che il rider sta scegliendo in «Aggiungi spot». */
export function placeSign(): MapSign {
  const { w, h } = PIN_SEL;
  return {
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 40 50"><path d="M20 47.5 5.5 30A18 18 0 1 1 34.5 30Z" fill="${ORANGE}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="20" cy="19" r="6" fill="${INK}"/></svg>`,
    size: [TOUCH, TOUCH], anchor: [TOUCH / 2, TOUCH], rise: h, centered: false,
  };
}

/** Gruppo di spot: cerchio col numero, appena piu' grande quando sono tanti. */
export function groupSign(count: number, touch = TOUCH): MapSign {
  const d = count < 10 ? 20 : count < 100 ? 24 : 30;
  return {
    html: `<div style="width:${d}px;height:${d}px;box-sizing:border-box;background:${ORANGE};border:1.25px solid ${INK};border-radius:50%;display:flex;align-items:center;justify-content:center;font:600 ${count < 100 ? 12 : 11}px/1 system-ui,sans-serif;color:${INK}">${count}</div>`,
    size: [touch, touch], anchor: [touch / 2, touch / 2], rise: d / 2, centered: true,
  };
}

/** Le aree da toccare si sovrappongono: vince il segno piu' vicino al dito. */
export function nearestSign<T>(touchPoint: { x: number; y: number }, signs: { item: T; x: number; y: number }[], fallback: T, reach = TOUCH): T {
  let best = fallback, distance = reach;
  for (const sign of signs) {
    const d = Math.hypot(sign.x - touchPoint.x, sign.y - touchPoint.y);
    if (d < distance) { best = sign.item; distance = d; }
  }
  return best;
}
