// Verb table of the Konjunktiv II & Passiv trainer, and every form computed from it.

export const PERSONS = ['ich', 'du', 'er', 'wir', 'ihr', 'sie', 'Sie'] as const;
export type Person = (typeof PERSONS)[number];
/** "er" stands for er/sie/es/man and every singular noun, "sie" for the plural. */
export const PERSON_NAME: Record<Person, string> = { ich: 'ich', du: 'du', er: 'er/sie/es', wir: 'wir', ihr: 'ihr', sie: 'sie (Plural)', Sie: 'Sie' };
const slot = (p: Person) => (p === 'Sie' ? 5 : PERSONS.indexOf(p));

export interface Verb {
  inf: string;
  /** Separable prefix ("an") or "". */
  prefix: string;
  part: string;
  aux: 'haben' | 'sein';
  /** Präteritum, 1st person singular, without the prefix. */
  pret: string;
  /** Own Konjunktiv II form, 1st person singular; null = only würde + Infinitiv is usual today. */
  k2: string | null;
  /** immer = "würde sein" is avoided, beide = käme and würde kommen are equally good. */
  own: 'immer' | 'beide' | 'nie';
  /** Stem of du/er in the present if the vowel changes ("nimmt" → nimm). */
  present: string | null;
  en: string;
}

// Infinitiv (prefix+verb) | Partizip II | h/s | Präteritum | Konjunktiv II (! = immer, ? = auch würde) | er-Form Präsens | English
const TABLE = `
sein | gewesen | s | war | wäre! | - | to be
haben | gehabt | h | hatte | hätte! | - | to have
werden | geworden | s | wurde | würde! | - | to become
können | gekonnt | h | konnte | könnte! | - | can
müssen | gemusst | h | musste | müsste! | - | must
dürfen | gedurft | h | durfte | dürfte! | - | to be allowed to
sollen | gesollt | h | sollte | sollte! | - | should
wissen | gewusst | h | wusste | wüsste? | - | to know
kommen | gekommen | s | kam | käme? | - | to come
gehen | gegangen | s | ging | ginge? | - | to go
geben | gegeben | h | gab | gäbe? | gibt | to give
finden | gefunden | h | fand | fände? | - | to find
bleiben | geblieben | s | blieb | bliebe? | - | to stay
lassen | gelassen | h | ließ | ließe? | lässt | to leave, to let
brauchen | gebraucht | h | brauchte | bräuchte? | - | to need
öffnen | geöffnet | h | öffnete | - | öffnet | to open
auf+räumen | aufgeräumt | h | räumte | - | - | to tidy up
warten | gewartet | h | wartete | - | - | to wait
sprechen | gesprochen | h | sprach | - | spricht | to speak
reisen | gereist | s | reiste | - | - | to travel
arbeiten | gearbeitet | h | arbeitete | - | - | to work
um+ziehen | umgezogen | s | zog | - | - | to move house
spielen | gespielt | h | spielte | - | - | to play
konzentrieren | konzentriert | h | konzentrierte | - | - | to concentrate
nehmen | genommen | h | nahm | - | nimmt | to take
fragen | gefragt | h | fragte | - | - | to ask
kaufen | gekauft | h | kaufte | - | - | to buy
ein+laden | eingeladen | h | lud | - | lädt | to invite
rauchen | geraucht | h | rauchte | - | - | to smoke
an+rufen | angerufen | h | rief | - | - | to call
regnen | geregnet | h | regnete | - | regnet | to rain
schlafen | geschlafen | h | schlief | - | schläft | to sleep
passieren | passiert | s | passierte | - | - | to happen
sehen | gesehen | h | sah | - | sieht | to see
verpassen | verpasst | h | verpasste | - | - | to miss
auf+stehen | aufgestanden | s | stand | - | - | to get up
fahren | gefahren | s | fuhr | - | fährt | to drive
ein+schlafen | eingeschlafen | s | schlief | - | schläft | to fall asleep
an+fangen | angefangen | h | fing | - | fängt | to begin
laufen | gelaufen | s | lief | - | läuft | to run
sagen | gesagt | h | sagte | - | - | to say
los+gehen | losgegangen | s | ging | - | - | to set off
an+ziehen | angezogen | h | zog | - | - | to put on
backen | gebacken | h | backte | - | - | to bake
putzen | geputzt | h | putzte | - | - | to clean
reparieren | repariert | h | reparierte | - | - | to repair
bauen | gebaut | h | baute | - | - | to build
erfinden | erfunden | h | erfand | - | - | to invent
stehlen | gestohlen | h | stahl | - | stiehlt | to steal
ein+stellen | eingestellt | h | stellte | - | - | to hire
bezahlen | bezahlt | h | bezahlte | - | - | to pay
verschieben | verschoben | h | verschob | - | - | to postpone
informieren | informiert | h | informierte | - | - | to inform
wecken | geweckt | h | weckte | - | - | to wake
ab+holen | abgeholt | h | holte | - | - | to pick up
verkaufen | verkauft | h | verkaufte | - | - | to sell
schließen | geschlossen | h | schloss | - | - | to close
ab+schließen | abgeschlossen | h | schloss | - | - | to lock
aus+schalten | ausgeschaltet | h | schaltete | - | - | to switch off
sperren | gesperrt | h | sperrte | - | - | to block
ein+nehmen | eingenommen | h | nahm | - | nimmt | to take (medicine)
mit+bringen | mitgebracht | h | brachte | - | - | to bring along
ab+sagen | abgesagt | h | sagte | - | - | to cancel
retten | gerettet | h | rettete | - | - | to rescue
benutzen | benutzt | h | benutzte | - | - | to use
gründen | gegründet | h | gründete | - | - | to found
bringen | gebracht | h | brachte | - | - | to bring
liefern | geliefert | h | lieferte | - | - | to deliver
drehen | gedreht | h | drehte | - | - | to shoot (a film)
bekommen | bekommen | h | bekam | - | - | to get
kosten | gekostet | h | kostete | - | - | to cost
gehören | gehört | h | gehörte | - | - | to belong to
enthalten | enthalten | h | enthielt | - | enthält | to contain
entstehen | entstanden | s | entstand | - | - | to come into being
verschwinden | verschwunden | s | verschwand | - | - | to disappear
steigen | gestiegen | s | stieg | - | - | to rise
trinken | getrunken | h | trank | - | - | to drink
füttern | gefüttert | h | fütterte | - | - | to feed
untersuchen | untersucht | h | untersuchte | - | - | to examine
übersetzen | übersetzt | h | übersetzte | - | - | to translate
loben | gelobt | h | lobte | - | - | to praise
trennen | getrennt | h | trennte | - | - | to separate
ändern | geändert | h | änderte | - | - | to change
schenken | geschenkt | h | schenkte | - | - | to give as a present
schicken | geschickt | h | schickte | - | - | to send
erklären | erklärt | h | erklärte | - | - | to explain
helfen | geholfen | h | half | - | hilft | to help
antworten | geantwortet | h | antwortete | - | - | to answer
zu+hören | zugehört | h | hörte | - | - | to listen
kündigen | gekündigt | h | kündigte | - | - | to give notice
tanzen | getanzt | h | tanzte | - | - | to dance
lachen | gelacht | h | lachte | - | - | to laugh
ab+reißen | abgerissen | h | riss | - | - | to demolish
ab+lehnen | abgelehnt | h | lehnte | - | - | to reject
ab+geben | abgegeben | h | gab | - | gibt | to hand in
`;

export const VERBS: ReadonlyMap<string, Verb> = new Map(
  TABLE.trim().split('\n').map(line => {
    const [inf, part, aux, pret, k2, present, en] = line.split('|').map(s => s.trim()) as [string, string, string, string, string, string, string];
    const [a, b] = inf.split('+');
    const full = inf.replace('+', '');
    return [full, {
      inf: full, prefix: b ? a! : '', part, aux: aux === 's' ? 'sein' : 'haben', pret,
      k2: k2 === '-' ? null : k2.slice(0, -1),
      own: k2 === '-' ? 'nie' : k2.endsWith('!') ? 'immer' : 'beide',
      present: present === '-' ? null : present, en,
    }];
  }),
);

export const MODALS = ['können', 'müssen', 'dürfen', 'sollen'];

export function verb(inf: string): Verb {
  const v = VERBS.get(inf);
  if (!v) throw new Error(`Verb fehlt in der Tabelle: ${inf}`);
  return v;
}

const IRREGULAR: Record<string, string> = {
  sein: 'bin bist ist sind seid sind',
  haben: 'habe hast hat haben habt haben',
  werden: 'werde wirst wird werden werdet werden',
  können: 'kann kannst kann können könnt können',
  müssen: 'muss musst muss müssen müsst müssen',
  dürfen: 'darf darfst darf dürfen dürft dürfen',
  sollen: 'soll sollst soll sollen sollt sollen',
  wissen: 'weiß weißt weiß wissen wisst wissen',
};

/** arbeit-, öffn- need an extra e before -t (but not lern-, komm-). */
const linkE = (stem: string) => (/([td]|[^aeiouäöülrhmn][mn])$/.test(stem) ? 'e' : '');

/** Finite present form without the separable prefix. */
export function praesens(v: Verb, p: Person): string {
  const i = slot(p);
  const irregular = IRREGULAR[v.inf];
  if (irregular) return irregular.split(' ')[i]!;
  const plural = v.inf.slice(v.prefix.length);
  if (i === 3 || i === 5) return plural;
  const stem = plural.replace(/e?n$/, '');
  const e = linkE(stem);
  if (i === 0) return `${stem}e`;
  if (i === 4) return `${stem}${e}t`;
  const er = v.present ?? `${stem}${e}t`;
  if (i === 2) return er;
  const base = er.replace(/t$/, '');
  return /[sßzx]$/.test(base) ? er : `${base}st`;
}

/** Past-type endings: machte/machtest …, kam/kamst …; also Konjunktiv II (käme, kämest). */
function past(first: string, p: Person): string {
  const i = slot(p);
  if (i === 0 || i === 2) return first;
  if (first.endsWith('e')) return first.slice(0, -1) + ['', 'est', '', 'en', 'et', 'en'][i]!;
  const e = /[td]$/.test(first) ? 'e' : '';
  if (i === 1) return /[sß]$/.test(first) ? `${first}t` : `${first}${e}st`;
  return first + (i === 4 ? `${e}t` : 'en');
}

export const praeteritum = (v: Verb, p: Person): string => past(v.pret, p);

/** Accepted Konjunktiv II forms, usual one first (wärst/wärest, käme). */
export function konjunktivForms(v: Verb, p: Person): string[] {
  if (!v.k2) throw new Error(`${v.inf}: keine übliche eigene Konjunktiv-II-Form`);
  const full = past(v.k2, p);
  const out = [full];
  if ((p === 'du' || p === 'ihr') && !/te$/.test(v.k2) && !/de$/.test(v.k2)) {
    const short = full.replace(/e(st|t)$/, '$1').replace(/ßst$/, 'ßt');
    if (v.inf === 'sein') out.unshift(short);
    else out.push(short);
  }
  // Regular verbs: the Präteritum is a correct Konjunktiv II as well (brauchte).
  if (v.inf === 'brauchen') out.push(past(v.pret, p));
  return out;
}
export const konjunktiv2 = (v: Verb, p: Person): string => konjunktivForms(v, p)[0]!;

const INSEPARABLE = /^(be|ge|er|ver|zer|ent|emp|miss|über(setz)|unter(such))/;

/** Typical wrong participles: gestehlt, gebezahlt, geputzen, the infinitive … */
export function wrongParticiples(v: Verb): string[] {
  const base = v.inf.slice(v.prefix.length);
  const stem = base.replace(/e?n$/, '');
  const e = linkE(stem);
  const noGe = INSEPARABLE.test(base) || base.endsWith('ieren');
  // bringen/gebracht ends in -t but changes its stem, so it is treated like a strong verb.
  const weak = v.part.includes(stem) && v.part.endsWith('t');
  return [
    noGe ? `ge${v.part}` : weak ? v.part.replace(/e?t$/, /e[rl]$/.test(stem) ? 'n' : 'en') : `${v.prefix}ge${stem}${e}t`,
    v.inf,
    // Forgotten "ge": ungeputzt → putzt; for strong verbs the Präteritum (stahl).
    noGe ? (weak ? `${stem}en` : `${stem}${e}t`) : weak ? v.prefix + v.part.slice(v.prefix.length + 2) : v.prefix + v.pret,
    v.prefix + v.pret,
    v.prefix + praesens(v, 'er'),
  ].filter(o => o !== v.part);
}
