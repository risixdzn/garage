// Which currency each country uses. Only used to pick a sensible default from
// the phone's language; any of these can be chosen in Settings.

const BY_REGION: Record<string, string> = {};
const add = (currency: string, regions: string) => regions.split(" ").forEach((r) => (BY_REGION[r] = currency));
add("EUR", "AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC SM VA ME XK");
add("USD", "US EC SV PA PR GU VI AS MP TL");
add("GBP", "GB IM JE GG");
add("CHF", "CH LI");
add("AUD", "AU");
add("NZD", "NZ");
for (const pair of (
  "BR:BRL CA:CAD JP:JPY CN:CNY IN:INR MX:MXN AR:ARS CL:CLP CO:COP PE:PEN UY:UYU PY:PYG BO:BOB VE:VES " +
  "SE:SEK NO:NOK DK:DKK IS:ISK PL:PLN CZ:CZK HU:HUF RO:RON RS:RSD BA:BAM MK:MKD AL:ALL MD:MDL UA:UAH " +
  "BY:BYN RU:RUB GE:GEL AM:AMD AZ:AZN KZ:KZT UZ:UZS TR:TRY IL:ILS SA:SAR AE:AED QA:QAR KW:KWD BH:BHD " +
  "OM:OMR JO:JOD LB:LBP EG:EGP MA:MAD DZ:DZD TN:TND ZA:ZAR NG:NGN KE:KES GH:GHS TZ:TZS UG:UGX ET:ETB " +
  "AO:AOA MZ:MZN CV:CVE KR:KRW TW:TWD HK:HKD MO:MOP SG:SGD MY:MYR TH:THB VN:VND ID:IDR PH:PHP PK:PKR " +
  "BD:BDT LK:LKR NP:NPR CR:CRC GT:GTQ HN:HNL NI:NIO DO:DOP JM:JMD TT:TTD"
).split(" ")) {
  const [region, currency] = pair.split(":");
  BY_REGION[region] = currency;
}

/** Every currency the app offers, by code. */
export const CURRENCIES: string[] = [...new Set(Object.values(BY_REGION))].sort();

/** "pt-BR" → "BRL", "en-GB" → "GBP"; a bare language like "pt" uses its most likely country. US dollars otherwise. */
export function currencyForLocale(locale: string): string {
  try {
    const parsed = new Intl.Locale(locale);
    const region = parsed.region || parsed.maximize().region;
    return (region && BY_REGION[region]) || "USD";
  } catch {
    return "USD";
  }
}

export function isCurrency(code: string | undefined): code is string {
  if (!code) return false;
  try {
    new Intl.NumberFormat("en", { style: "currency", currency: code });
    return true;
  } catch {
    return false;
  }
}
