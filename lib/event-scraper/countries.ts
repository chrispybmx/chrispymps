/** Paesi: le fonti li scrivono come sigla CIO (UCI), in inglese (FATBMX) o in tedesco (freedombmx). */
const IOC: Record<string, string> = {
  ALG: 'DZ', ARG: 'AR', AUS: 'AU', AUT: 'AT', BEL: 'BE', BRA: 'BR', BUL: 'BG', CAN: 'CA', CHI: 'CL', CHN: 'CN', COL: 'CO',
  CRC: 'CR', CRO: 'HR', CYP: 'CY', CZE: 'CZ', DEN: 'DK', DOM: 'DO', ECU: 'EC', EGY: 'EG', ESA: 'SV', ESP: 'ES', EST: 'EE',
  FIN: 'FI', FRA: 'FR', GAB: 'GA', GBR: 'GB', GER: 'DE', GRE: 'GR', GUA: 'GT', HKG: 'HK', HON: 'HN', HUN: 'HU', INA: 'ID',
  IND: 'IN', IRI: 'IR', IRL: 'IE', ISL: 'IS', ISR: 'IL', ITA: 'IT', JPN: 'JP', KAZ: 'KZ', KOR: 'KR', KSA: 'SA', LAT: 'LV',
  LTU: 'LT', LUX: 'LU', MAC: 'MO', MAR: 'MA', MAS: 'MY', MEX: 'MX', NED: 'NL', NOR: 'NO', NZL: 'NZ', PAN: 'PA', PAR: 'PY',
  PER: 'PE', PHI: 'PH', POL: 'PL', POR: 'PT', PUR: 'PR', QAT: 'QA', ROU: 'RO', RSA: 'ZA', SGP: 'SG', SLO: 'SI', SRB: 'RS',
  SUI: 'CH', SVK: 'SK', SWE: 'SE', THA: 'TH', TPE: 'TW', TUN: 'TN', TUR: 'TR', UAE: 'AE', UKR: 'UA', URU: 'UY', USA: 'US',
  UZB: 'UZ', VEN: 'VE', VIE: 'VN',
};
const ALIASES: Record<string, string> = {
  uk: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'great britain': 'GB', 'the netherlands': 'NL', holland: 'NL',
  turkey: 'TR', 'czech republic': 'CZ', korea: 'KR', italia: 'IT',
};

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim();
const english = new Intl.DisplayNames(['en'], { type: 'region' });
const byName = new Map<string, string>(Object.entries(ALIASES));
for (const locale of ['en', 'de']) {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  for (const code of Object.values(IOC)) byName.set(plain(names.of(code) ?? code), code);
}

/** Sigla ISO a due lettere, oppure null se il testo non e' un paese riconosciuto. */
export function countryCode(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  return IOC[text.toUpperCase()] ?? byName.get(plain(text)) ?? null;
}

export const countryName = (code: string | null): string | null => (code ? english.of(code) ?? null : null);
