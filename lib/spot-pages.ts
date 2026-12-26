import type { SpotType } from './types';

/** Pagine elenco per quello che la gente cerca ("skatepark", "pump track"),
 *  non per i nomi interni dei tipi. Lo slug e' un indirizzo pubblico: non cambiarlo. */
export const SPOT_PAGES = [
  {
    slug: 'skatepark', types: ['park', 'bowl'] as SpotType[], label: 'Skatepark e bowl',
    heading: 'Skatepark e park BMX', title: 'Skatepark e park BMX: elenco con foto e mappa',
    description: 'Skatepark, park BMX e bowl segnalati dai rider, città per città. Guarda foto e posizione e scegli dove girare con BMX, skate o scooter.',
    intro: 'Park, bowl e strutture dove girare con BMX, skate o scooter. Apri una scheda per foto, accesso e indicazioni.',
  },
  {
    slug: 'pumptrack', types: ['pumptrack'] as SpotType[], label: 'Pump track',
    heading: 'Pump track', title: 'Pump track: dove trovarle, con foto e mappa',
    description: 'Le pump track segnalate dai rider per BMX, MTB, skate e scooter. Foto, posizione e indicazioni per arrivarci.',
    intro: 'Pump track per BMX, MTB, skate e scooter, con foto e posizione.',
  },
  {
    slug: 'dirt-jump', types: ['trail'] as SpotType[], label: 'Dirt jump e trail',
    heading: 'Dirt jump e trail', title: 'Dirt jump e trail BMX: spot con foto e mappa',
    description: 'Dirt jump, trail e linee di salti in terra segnalati dai rider per BMX e MTB. Guarda foto, accesso e posizione prima di andare.',
    intro: 'Salti in terra e trail per BMX e MTB. Controlla accesso e orari nella scheda prima di partire.',
  },
  {
    slug: 'street', types: ['street', 'rail', 'ledge', 'gap', 'plaza', 'diy', 'transition'] as SpotType[], label: 'Street spot e plaza',
    heading: 'Street spot BMX e skate', title: 'Street spot BMX e skate: elenco con foto e mappa',
    description: 'Rail, ledge, scale, gap, plaza e spot DIY segnalati dai rider. Foto, posizione e stato di ogni street spot per BMX, skate e scooter.',
    intro: 'Rail, ledge, scale, gap, plaza e DIY segnalati da chi ci gira.',
  },
] as const;

export type SpotPage = (typeof SPOT_PAGES)[number];

export function spotPageFor(type: string): SpotPage | undefined {
  return SPOT_PAGES.find(page => page.types.some(value => value === type));
}
