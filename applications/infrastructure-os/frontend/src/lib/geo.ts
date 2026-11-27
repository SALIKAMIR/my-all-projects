/**
 * Country and state master data for searchable location controls.
 *
 * Country names are derived from ISO 3166-1 alpha-2 codes with
 * `Intl.DisplayNames`, so the list stays complete without a duplicated table of
 * English names. India is always first and uses the canonical state/UT list from
 * `india.ts`.
 */
import { IN_STATES } from './india';

export const DEFAULT_COUNTRY = 'India';

export interface GeoOption {
  value: string;
  label: string;
  hint?: string;
}

/** ISO 3166-1 alpha-2 codes. */
const ISO_CODES = [
  'AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AW', 'AX', 'AZ',
  'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ', 'BR', 'BS',
  'BT', 'BV', 'BW', 'BY', 'BZ', 'CA', 'CC', 'CD', 'CF', 'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN',
  'CO', 'CR', 'CU', 'CV', 'CW', 'CX', 'CY', 'CZ', 'DE', 'DJ', 'DK', 'DM', 'DO', 'DZ', 'EC', 'EE',
  'EG', 'EH', 'ER', 'ES', 'ET', 'FI', 'FJ', 'FK', 'FM', 'FO', 'FR', 'GA', 'GB', 'GD', 'GE', 'GF',
  'GG', 'GH', 'GI', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GR', 'GS', 'GT', 'GU', 'GW', 'GY', 'HK', 'HM',
  'HN', 'HR', 'HT', 'HU', 'ID', 'IE', 'IL', 'IM', 'IN', 'IO', 'IQ', 'IR', 'IS', 'IT', 'JE', 'JM',
  'JO', 'JP', 'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KP', 'KR', 'KW', 'KY', 'KZ', 'LA', 'LB', 'LC',
  'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY', 'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MK',
  'ML', 'MM', 'MN', 'MO', 'MP', 'MQ', 'MR', 'MS', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ', 'NA',
  'NC', 'NE', 'NF', 'NG', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU', 'NZ', 'OM', 'PA', 'PE', 'PF', 'PG',
  'PH', 'PK', 'PL', 'PM', 'PN', 'PR', 'PS', 'PT', 'PW', 'PY', 'QA', 'RE', 'RO', 'RS', 'RU', 'RW',
  'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS',
  'ST', 'SV', 'SX', 'SY', 'SZ', 'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO',
  'TR', 'TT', 'TV', 'TW', 'TZ', 'UA', 'UG', 'UM', 'US', 'UY', 'UZ', 'VA', 'VC', 'VE', 'VG', 'VI',
  'VN', 'VU', 'WF', 'WS', 'YE', 'YT', 'ZA', 'ZM', 'ZW',
] as const;

function displayName(code: string): string {
  try {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

export const COUNTRY_OPTIONS: GeoOption[] = [
  { value: DEFAULT_COUNTRY, label: DEFAULT_COUNTRY },
  ...ISO_CODES.filter((code) => code !== 'IN')
    .map((code) => ({ value: displayName(code), label: displayName(code), hint: code }))
    .filter((option) => option.value && option.value !== option.hint)
    .sort((a, b) => a.label.localeCompare(b.label, 'en')),
];

export const STATE_OPTIONS: GeoOption[] = IN_STATES.map((state) => ({
  value: state.name,
  label: state.name,
  hint: state.code,
}));

export function stateOptionsFor(country: string): GeoOption[] {
  return country.trim().toLowerCase() === 'india' ? STATE_OPTIONS : [];
}

export function isIndia(country: string): boolean {
  return country.trim().toLowerCase() === 'india';
}

export function stateCodeFor(country: string, stateName: string): string | null {
  if (!isIndia(country)) return null;
  const state = IN_STATES.find((entry) => entry.name === stateName || entry.code === stateName);
  return state?.code ?? null;
}

export function stateNameForCode(code: string | null | undefined): string {
  if (!code) return '';
  return IN_STATES.find((entry) => entry.code === code)?.name ?? code;
}

/** Indian PIN codes are six digits and may not start with zero. */
export function isValidPinCode(value: string): boolean {
  return /^[1-9][0-9]{5}$/.test(value.trim());
}

export function isValidGstin(value: string): boolean {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(value.trim());
}
