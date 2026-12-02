// The two-letter code of a member state's flag, from the name a chair typed. Names are matched loosely (case, accents,
// "the", "Republic of" and punctuation are ignored), with the short names and abbreviations chairs use. A delegation
// that isn't a country (an observer, an organisation the list doesn't know) has no flag.
const RAW = `af Afghanistan|al Albania|dz Algeria|ad Andorra|ao Angola|ag Antigua and Barbuda|ar Argentina|am Armenia|au Australia|at Austria|az Azerbaijan|bs Bahamas|bh Bahrain|bd Bangladesh|bb Barbados|by Belarus|be Belgium|bz Belize|bj Benin|bt Bhutan|bo Bolivia|ba Bosnia and Herzegovina,Bosnia|bw Botswana|br Brazil|bn Brunei,Brunei Darussalam|bg Bulgaria|bf Burkina Faso|bi Burundi|cv Cabo Verde,Cape Verde|kh Cambodia|cm Cameroon|ca Canada|cf Central African Republic,CAR|td Chad|cl Chile|cn China,PRC,Peoples Republic of China|co Colombia|km Comoros|cg Congo,Republic of the Congo,Congo Brazzaville|cd DRC,DR Congo,Democratic Republic of the Congo,Congo Kinshasa|cr Costa Rica|ci Cote d'Ivoire,Ivory Coast,Cote dIvoire|hr Croatia|cu Cuba|cy Cyprus|cz Czechia,Czech Republic|dk Denmark|dj Djibouti|dm Dominica|do Dominican Republic|ec Ecuador|eg Egypt|sv El Salvador|gq Equatorial Guinea|er Eritrea|ee Estonia|sz Eswatini,Swaziland|et Ethiopia|fj Fiji|fi Finland|fr France|ga Gabon|gm Gambia|ge Georgia|de Germany|gh Ghana|gr Greece|gd Grenada|gt Guatemala|gn Guinea|gw Guinea-Bissau,Guinea Bissau|gy Guyana|ht Haiti|hn Honduras|hu Hungary|is Iceland|in India|id Indonesia|ir Iran,Islamic Republic of Iran|iq Iraq|ie Ireland|il Israel|it Italy|jm Jamaica|jp Japan|jo Jordan|kz Kazakhstan|ke Kenya|ki Kiribati|kp North Korea,DPRK,Democratic Peoples Republic of Korea|kr South Korea,Republic of Korea,ROK,Korea|kw Kuwait|kg Kyrgyzstan|la Laos,Lao PDR,Lao Peoples Democratic Republic|lv Latvia|lb Lebanon|ls Lesotho|lr Liberia|ly Libya|li Liechtenstein|lt Lithuania|lu Luxembourg|mg Madagascar|mw Malawi|my Malaysia|mv Maldives|ml Mali|mt Malta|mh Marshall Islands|mr Mauritania|mu Mauritius|mx Mexico|fm Micronesia,Federated States of Micronesia|md Moldova|mc Monaco|mn Mongolia|me Montenegro|ma Morocco|mz Mozambique|mm Myanmar,Burma|na Namibia|nr Nauru|np Nepal|nl Netherlands,Holland|nz New Zealand,Aotearoa|ni Nicaragua|ne Niger|ng Nigeria|mk North Macedonia,Macedonia|no Norway|om Oman|pk Pakistan|pw Palau|pa Panama|pg Papua New Guinea,PNG|py Paraguay|pe Peru|ph Philippines|pl Poland|pt Portugal|qa Qatar|ro Romania|ru Russia,Russian Federation|rw Rwanda|kn Saint Kitts and Nevis,St Kitts and Nevis|lc Saint Lucia,St Lucia|vc Saint Vincent and the Grenadines,St Vincent and the Grenadines|ws Samoa|sm San Marino|st Sao Tome and Principe|sa Saudi Arabia,KSA|sn Senegal|rs Serbia|sc Seychelles|sl Sierra Leone|sg Singapore|sk Slovakia|si Slovenia|sb Solomon Islands|so Somalia|za South Africa,RSA|ss South Sudan|es Spain|lk Sri Lanka|sd Sudan|sr Suriname|se Sweden|ch Switzerland|sy Syria,Syrian Arab Republic|tj Tajikistan|tz Tanzania,United Republic of Tanzania|th Thailand|tl Timor-Leste,Timor Leste,East Timor|tg Togo|to Tonga|tt Trinidad and Tobago|tn Tunisia|tr Turkey,Turkiye|tm Turkmenistan|tv Tuvalu|ug Uganda|ua Ukraine|ae UAE,United Arab Emirates|gb UK,United Kingdom,Great Britain,Britain|us USA,United States,United States of America,US,America|uy Uruguay|uz Uzbekistan|vu Vanuatu|ve Venezuela|vn Vietnam,Viet Nam|ye Yemen|zm Zambia|zw Zimbabwe|va Holy See,Vatican,Vatican City|ps Palestine,State of Palestine|xk Kosovo|tw Taiwan|hk Hong Kong|eu European Union,EU|un United Nations,UN`;

const key = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’.]/g, "")
  .replace(/[^a-z0-9]+/g, " ").replace(/\b(the|republic of|kingdom of|state of|federation of|delegation of)\b/g, " ").replace(/\s+/g, " ").trim();

/** A long name of three words or more, as the initials of its main words: "Papua New Guinea" is PNG, "Saint Vincent and
    the Grenadines" SVG. Words such as "and" and "of" are left out. Null for a shorter name, or one that starts with
    something other than a letter (an emoji flag), which is kept as it is. */
const SMALL = new Set(["and", "of", "the", "da", "de", "del", "do", "dos", "et", "la", "le", "&"]);
export function acronym(name: string): string | null {
  const words = name.replace(/\([^)]*\)/g, " ").trim().split(/\s+/).filter((w) => w && !SMALL.has(w.toLowerCase()));
  if (words.length < 3 || name.length <= 14 || !words.every((w) => /^\p{L}/u.test(w))) return null;
  return words.map((w) => w[0].toUpperCase()).join("");
}

const MAP = new Map<string, string>();
for (const row of RAW.split("|")) {
  const code = row.slice(0, 2);
  for (const n of row.slice(3).split(",")) MAP.set(key(n), code);
}
// A name a chair typed in full may be kept as its initials (see acronym), and still has its flag.
for (const row of RAW.split("|")) {
  for (const n of row.slice(3).split(",")) { const a = acronym(n); if (a && !MAP.has(key(a))) MAP.set(key(a), row.slice(0, 2)); }
}

/** The flag's code for a delegation's name, or null when it has none. */
export const flagCode = (name: string): string | null => MAP.get(key(name)) ?? null;
