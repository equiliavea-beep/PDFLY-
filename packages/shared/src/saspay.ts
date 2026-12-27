/**
 * Catalogue pays / réseaux SasPay.
 * Source : https://docs.saspay.me/api-reference/reference/formats
 * Seuls les réseaux actifs documentés sont proposés. `card` est un réseau global (USD).
 */
export interface SaspayNetwork {
  code: string;
  name: string;
}

export interface SaspayCountry {
  code: string;
  name: string;
  dial: string;
  currency: string;
  networks: SaspayNetwork[];
}

export const CARD_NETWORK: SaspayNetwork = { code: "card", name: "Carte bancaire (USD)" };

export const SASPAY_COUNTRIES: SaspayCountry[] = [
  {
    code: "BF",
    name: "Burkina Faso",
    dial: "+226",
    currency: "XOF",
    networks: [
      { code: "moov_bf", name: "Moov Burkina Faso" },
      { code: "orange_bf", name: "Orange Burkina Faso" },
    ],
  },
  {
    code: "BJ",
    name: "Bénin",
    dial: "+229",
    currency: "XOF",
    networks: [
      { code: "celtiis_bj", name: "Celtiis Cash Bénin" },
      { code: "moov_bj", name: "Moov Money Bénin" },
      { code: "mtn_bj", name: "MTN MoMo Bénin" },
    ],
  },
  {
    code: "CD",
    name: "République Démocratique du Congo",
    dial: "+243",
    currency: "CDF",
    networks: [
      { code: "airtel_cd", name: "Airtel Congo" },
      { code: "orange_cd", name: "Orange Congo" },
      { code: "vodacom_cd", name: "Vodacom Congo" },
    ],
  },
  {
    code: "CI",
    name: "Côte d'Ivoire",
    dial: "+225",
    currency: "XOF",
    networks: [
      { code: "moov_ci", name: "Moov Money CI" },
      { code: "mtn_ci", name: "MTN MoMo CI" },
      { code: "orange_ci", name: "Orange Money CI" },
      { code: "wave_ci", name: "Wave CI" },
    ],
  },
  {
    code: "CM",
    name: "Cameroun",
    dial: "+237",
    currency: "XAF",
    networks: [
      { code: "mtn_cm", name: "MTN MoMo Cameroun" },
      { code: "orange_cm", name: "Orange Money Cameroun" },
    ],
  },
  {
    code: "GH",
    name: "Ghana",
    dial: "+233",
    currency: "GHS",
    networks: [
      { code: "mtn_gh", name: "MTN MoMo Ghana" },
      { code: "tigo_gh", name: "Airtel/Tigo Ghana" },
      { code: "vodafone_gh", name: "Vodafone Ghana" },
    ],
  },
  {
    code: "GN",
    name: "Guinée",
    dial: "+224",
    currency: "GNF",
    networks: [{ code: "mtn_gn", name: "MTN MoMo Guinée" }],
  },
  {
    code: "KE",
    name: "Kenya",
    dial: "+254",
    currency: "KES",
    networks: [{ code: "mpesa_ke", name: "M-Pesa Kenya" }],
  },
  {
    code: "ML",
    name: "Mali",
    dial: "+223",
    currency: "XOF",
    networks: [
      { code: "mobi_cash_ml", name: "Mobi Cash Mali" },
      { code: "moov_ml", name: "Moov Money Mali" },
      { code: "orange_ml", name: "Orange Money Mali" },
    ],
  },
  {
    code: "MW",
    name: "Malawi",
    dial: "+265",
    currency: "MWK",
    networks: [
      { code: "airtel_mw", name: "Airtel Money Malawi" },
      { code: "tnm_mw", name: "TNM Mpamba Malawi" },
    ],
  },
  {
    code: "NE",
    name: "Niger",
    dial: "+227",
    currency: "XOF",
    networks: [{ code: "airtel_ne", name: "Airtel Niger" }],
  },
  {
    code: "NG",
    name: "Nigeria",
    dial: "+234",
    currency: "NGN",
    networks: [
      { code: "airtel_ng", name: "Airtel Money Nigeria" },
      { code: "mtn_ng", name: "MTN Nigeria" },
      { code: "allbanks_ng", name: "Virement bancaire (NIP)" },
    ],
  },
  {
    code: "RW",
    name: "Rwanda",
    dial: "+250",
    currency: "RWF",
    networks: [
      { code: "airtel_rw", name: "Airtel Rwanda" },
      { code: "mtn_rw", name: "MTN MoMo Rwanda" },
    ],
  },
  {
    code: "SN",
    name: "Sénégal",
    dial: "+221",
    currency: "XOF",
    networks: [
      { code: "freemoney_sn", name: "Free Money Sénégal" },
      { code: "orange_sn", name: "Orange Money Sénégal" },
      { code: "wave_sn", name: "Wave Sénégal" },
      { code: "wizall_sn", name: "Wizall Sénégal" },
    ],
  },
  {
    code: "TG",
    name: "Togo",
    dial: "+228",
    currency: "XOF",
    networks: [
      { code: "moov_tg", name: "Moov Money Togo" },
      { code: "togocel", name: "Togocel Money" },
    ],
  },
  {
    code: "TZ",
    name: "Tanzanie",
    dial: "+255",
    currency: "TZS",
    networks: [
      { code: "airtel_tz", name: "Airtel Tanzania" },
      { code: "halopesa_tz", name: "Halopesa" },
      { code: "mpesa_tz", name: "Vodacom Tanzania (M-Pesa)" },
      { code: "tigo_tz", name: "Tigo Tanzania" },
    ],
  },
  {
    code: "UG",
    name: "Ouganda",
    dial: "+256",
    currency: "UGX",
    networks: [
      { code: "airtel_ug", name: "Airtel Uganda" },
      { code: "mtn_ug", name: "MTN MoMo Uganda" },
    ],
  },
  {
    code: "ZM",
    name: "Zambie",
    dial: "+260",
    currency: "ZMW",
    networks: [
      { code: "airtel_zm", name: "Airtel Zambia" },
      { code: "mtn_zm", name: "MTN MoMo Zambia" },
      { code: "zamtel_zm", name: "Zamtel Kwacha" },
    ],
  },
];

export const SASPAY_COUNTRY_MAP: Record<string, SaspayCountry> = SASPAY_COUNTRIES.reduce(
  (acc, country) => {
    acc[country.code] = country;
    return acc;
  },
  {} as Record<string, SaspayCountry>,
);

export function getSaspayCountry(code: string | undefined | null): SaspayCountry | undefined {
  if (!code) return undefined;
  return SASPAY_COUNTRY_MAP[code.toUpperCase()];
}

export function isCardNetwork(network: string): boolean {
  return network === CARD_NETWORK.code;
}

/** Vérifie côté serveur que le couple pays/réseau est supporté par SasPay. */
export function isNetworkAllowed(country: string, network: string): boolean {
  if (network === CARD_NETWORK.code) return true;
  const c = getSaspayCountry(country);
  if (!c) return false;
  return c.networks.some((n) => n.code === network);
}

/** Format minimal accepté par SasPay : 6 à 20 caractères, chiffres avec + optionnel. */
export function isValidPhone(phone: string): boolean {
  return /^\+?[0-9][0-9\s.-]{5,19}$/.test(phone.trim());
}
