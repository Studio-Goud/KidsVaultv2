# Besluitenlogboek

Elke regel hier is een keuze van de eigenaar of een keuze die aan mij is overgelaten, met de datum
en wat het verandert. Dit bestand is de reden dat `research.md` en `audit.md` op sommige punten
achterhaald zijn: de besluiten hieronder gaan voor.

---

## 2026-09-22 — De zes beslispunten uit fase 1

**1. Cloudhopper blijft in de app.**
De audit adviseerde hem eruit te halen (te oud, 218 kB, vraagt lezen en verdeelde aandacht). De
eigenaar houdt hem erin, en voegt een doel toe dat in het oorspronkelijke brief niet stond:

> "ik wil naast dit alles ook gewoon leuke games"

*Gevolg:* de app is geen verzameling leerspellen meer met plezier als bijvangst. Plezier is een
eigenstandig doel. Elk spel krijgt daarom naast zijn leerdoel een **aard**: leren, spelen, of
allebei. Een spel dat alleen leuk is, is geldig. Dat verandert ook fase 0 ontwerpprincipe 1
("leerdoel eerst"): dat geldt voor spellen die leren beloven, niet voor alles.

**2. Wereldatlas wordt herbouwd,** niet geschrapt. Zonder leesafhankelijke opdrachten.

**3. De leeftijdsband wordt 2 tot 10 jaar.**

> "Kind mag groeien, anders doen we tot 10 jaar oud, prima"

*Gevolg, en dit is de grootste verandering van de zes.* `research.md` en `audit.md` zijn geschreven
tegen 2-6 en kloppen op dat punt niet meer.
- De vier 6+-spellen zijn niet langer "de kop van de doelgroep" maar het midden.
- De app moet **meegroeien met het kind**, niet alleen aansluiten bij een leeftijd. De adaptieve
  motor die er al ligt (`src/platform/skill.ts`) is daarmee van een aardigheid een dragend deel.
- Commercieel is dit een verbetering: een abonnement dat acht jaar meegaat in plaats van vier.
- De bronnen in `research.md` (NJi, WHO, Hirsh-Pasek) gaan over 0-5 respectievelijk jonge
  kinderen. **Voor 6-10 ontbreekt de onderbouwing nog.** Schermtijdadvies, aandachtsspanne en
  leerdoelen voor die band moeten alsnog onderzocht worden. Gemarkeerd als openstaand.

**4. Stem: aan mij overgelaten,** met de aantekening dat er open-source stemmen bestaan.
Gekozen aanpak staat in `docs/voice.md` zodra die er is. Kort: de stem van het toestel als basis
(gratis, offline, direct beschikbaar), met een opgenomen stem voor de gids en de terugkerende
zinnen zodra het product geld verdient. Onderbouwing en afwegingen volgen bij de bouw.

**5. Foto's live ophalen bij Wikimedia is acceptabel.**

> "Ja acceptable, het is wat het is"

*Gevolg:* het Dierenboek blijft werken zoals het werkt. De open vraag aan een privacyjurist
(`audit.md` §3.6) blijft staan als iets dat vóór inzending bij de Kids Category getoetst moet
worden — dit besluit gaat over het product, niet over de juridische toets.

**6. Volgorde: fundering eerst, en verder naar eigen inzicht.**

> "GA uit van jouw advies. Alles mag gewoon bouw maar hoe jij denkt dat de meest commerciele
> manier zal zijn deze app te verkopen."

*Gevolg:* bouwen mag beginnen. Fase 2 wordt geen document maar werkende code. De commerciële
afweging ligt bij mij; ik schrijf op wat ik kies en waarom, zodat het terug te draaien is.

---

## Mijn commerciële uitgangspunt

Voor de volledigheid, omdat het elke keuze hierna stuurt:

1. **Het kind kiest of de app opengaat, de ouder kiest of hij betaald blijft.** Dus: de spellen
   moeten leuk genoeg zijn om vrijwillig te openen, en de ouderomgeving moet elke maand opnieuw
   laten zien waar het geld heen gaat. Dat zijn twee verschillende producten in één app.
2. **Met 2-10 is de klantlevensduur het verkoopargument geworden.** Een app die een kind ontgroeit
   is een opzegging met een datum erop. Een app die meegroeit niet. Alles wat "meegroeien"
   zichtbaar maakt voor de ouder is dus directe omzet.
3. **Wat een ouder koopt is gemoedsrust, niet content.** Tijdslimiet, geen reclame, en kunnen zien
   wat hun kind oefent. Het aantal spellen wint die verkoop niet; het voorkomt alleen dat hij
   verloren gaat.
4. **Eerlijkheid is de marketing.** De belofte-kaart op de hub is nu al het beste verkooppraatje
   dat er staat, juist omdat er staat wat we *niet* weten. Geen enkele claim die niet waar is.

---

## 2026-09-22 — De gids is een stokstaartje

> "Die maar een dier als mascotte ofzo? Stokstaartje"

Gekozen, en het is een betere keuze dan hij op het eerste gezicht lijkt:

- **De houding ís de functie.** Een stokstaartje staat rechtop en kijkt rond. Dat is wat een gids
  doet, en een kind leest die pose als "kijk hier" voordat er iets gezegd is.
- **Het silhouet houdt stand op duimformaat**: rechtop lijf, donker oogmasker, spitse snuit. Drie
  dingen, en meer heeft een klein plaatje niet.
- **Het is een echt dier**, in een app met een encyclopedie van 3744 echte soorten. De gids hoeft
  geen verzonnen tekenfilmfiguur te zijn, en dat past bij "we zeggen wat we niet weten".
- **"Stokstaartje" is te zeggen door een tweejarige.**

**Zijn naam was Braam.** Braambos → Braam: twee letters van de app-naam, kort, en niet aan een
geslacht gebonden. Het staat als één constante in `src/platform/guide.ts`, dus hernoemen is één
regel.

> **Achterhaald op 2026-09-23.** De app heet geen Braambos meer en de gids heet geen Braam meer;
> beide heten Suri. Zie het besluit onderaan dit document. Wat hieronder staat over waaróm het een
> stokstaartje is, geldt onverkort.

**Eén ding om in de gaten te houden:** de bekendste stokstaart in kindermedia is Timon uit The Lion
King. Braam is met opzet niet zijn evenbeeld — andere verhoudingen, eigen palet, geen kleren, geen
kreet. Als het product groeit is dit iets om door iemand met merkenrechtkennis te laten bekijken.

**Waar hij nu staat:** naast elke regel die de coach uitspreekt, met zijn mond mee bewegend, en een
tik op hem herhaalt wat hij zei. Dat laatste is het "tik op de gids = herhaal" uit fase 2, en het
doet met opzet niets anders: een kind dat de uitleg miste, mag hem niet verliezen door erom te
vragen.

---

## 2026-09-22 — De eenvoudigste vorm, voor twee en drie

De catalogus zei `from: 2` bij twee dingen en het klopte bij geen van beide. Opgraving stond erop
en had vier stukken gereedschap, een regel over hard en zacht gesteente, daglicht dat opraakt, bot
dat breekt en aan het eind een meerkeuzevraag. Dat is een spel voor zes, met het label van twee.

**Besluit: een onderdeel mag een tweede, eenvoudigere vorm hebben, en die vorm wordt gekozen op de
leeftijd die de ouder invult.** Niet een kleiner spel maar hetzelfde spel met de regels eruit.
Voor Opgraving: het gesteente is overal zacht, de kwast is het enige gereedschap en kan per
definitie niets breken, het daglicht raakt niet op, en er wordt niets gevraagd.

Drie dingen die daarbij horen en die voor het volgende spel net zo gelden (`src/platform/who.ts`):

1. **De grens ligt op drie jaar en hij staat op één plek.** Als hij verschuift, verschuift hij
   overal tegelijk.
2. **Geen profiel is geen eenvoudige vorm.** Een volwassene die de app koud opent krijgt het hele
   spel. De andere kant op gokken zou iedereen die binnenkomt begroeten met een spel waar het spel
   uit is.
3. **Dit is wat het ouderscherm eindelijk doet.** Tot nu toe was de leeftijd daar alleen een getal
   waar een tijdslimiet uit volgde. Nu verandert hij het spel zelf, en dat is het eerste
   commerciële argument voor dat scherm dat geen belofte is maar een functie.

Dit sluit de kloof niet. Van de achttien dingen passen er nu drie bij een tweejarige in plaats van
twee. Het volgende dat deze behandeling verdient is Klankhuis, dat in zijn vrije stand al bijna
goed is.

---

## 2026-09-22 — De ontdekreis is een formaat, geen spel

Fase 5 uit de opdracht: stap in, druk op start, het ding brengt je, en bij elke halte vertelt de
gids iets waar je op kunt doorvragen. Gevraagd werd één reis; gebouwd is een motor met twee.

**Besluit: het is data, niet code.** Een reis is een lijst haltes met kleuren, plaatjes, een schaal
en een voertuig; al het gedrag staat één keer in `src/journey/`. De diepzee kostte daardoor geen
regel motor, en dat was de hele toets: de tijd van de dino's, het lichaam en een fabriek zijn nu
elk een databestand.

Drie keuzes die erin zitten en die ik apart wil kunnen terugvinden:

1. **Tijdens het rijden staat er geen enkele knop op het scherm.** Een kind dat moet blijven
   drukken om vooruit te komen speelt een spel, en daar is de hub vol mee. Wat de rijtijd doet is
   de volgende wereld laten opkomen.
2. **Elk been duurt even lang, ongeacht de echte afstand.** Neptunus ligt dertig keer zo ver als de
   aarde. Een kind dat daar dertig keer zo lang op wacht legt de telefoon neer. De meter langs de
   zijkant vertelt de echte schaal wel, stuksgewijs.
3. **In het overzicht zit niets op slot.** Ook een halte waar je nooit geweest bent mag open. Het
   is een boek, en een boek mag je in het midden opendoen. Wat het overzicht wél laat zien is welke
   je gehad hebt, want dat is het enige wat een kind eraan vraagt.

Bij elke foto staat vanaf nu de fotograaf en de licentie, op het scherm waar hij groot te zien is.
Dat is geen nettigheid: een deel van wat het dierenboek en de duik gebruiken is CC BY-SA, en die
licentie vraagt erom.

Volledige beschrijving: `docs/journeys.md`.

---

## 2026-09-22 — De ouderpagina staat vóór de code, niet erachter

De vragenlijst uit fase 6 zit in het ouderscherm, maar níét achter de pincode. De code houdt een
kind uit de instellingen; de vragen zijn geen instelling. En het is de pagina die een ouder die nog
niet besloten heeft moet kunnen lezen — daar om een code vragen die ze nog niet gekozen hebben is
een merkwaardig antwoord op "waar is dit voor".

**Wat er niet in staat, en niet in mag komen:** "pedagogisch goedgekeurd". Niemand met een
pedagogische opleiding heeft deze app gezien. De vraag staat er letterlijk in, met dat antwoord.
De volledige lijst van wat er getoetst zou moeten worden staat in `docs/claims.md`, en die lijst is
eerlijk over hoe groot hij is: elf van de achttien onderdelen zeggen iets te oefenen op grond van
mijn inschatting en niets anders.

De regel die overal geldt en waar dit uit volgt: **"oefent" mag, "leert" niet.**

---

## 2026-09-22 — Open: `reads` in de catalogus klopt niet meer

Alle vijftien spellen praten sinds deze week, dus `speaks` is bijgewerkt en nagemeten. `reads` is
dat niet: die vlag stamt uit de tijd dat niets hardop ging, en is nu waarschijnlijk te pessimistisch.
Er staat nu bij dat hij niet nagekeken is, en niemand mag hem citeren tot dat wel zo is. Dit is de
eerste van de open posten omdat hij goedkoop is: het is achttien keer kijken wat er op het scherm
staat dat gelezen moet worden.

---

## 2026-09-23 — De app heet Suri, en dat is de gids

> "En Braambos slaat echt nergens op."

Klopt, en om een scherpere reden dan hij op het eerste gezicht lijkt: **een stokstaartje in een
braambos is dubbel onzin.** Stokstaartjes leven in de Kalahari, niet in een doornstruik. Ik had een
naam gekozen, er daarna een mascotte bij gezet die er niet in paste, en vervolgens een icoon
getekend van een braamboog. Eén verhaal dat niet klopt, drie keer uitgevoerd.

**Besluit: de app heet Suri, en de gids heet Suri.** Een stokstaartje is een *suricata*; de naam
komt dus uit het dier zelf. Wat het oplost:

1. **Het verhaal klopt weer.** Eén naam, één dier, één icoon. Er valt niets meer uit te leggen.
2. **Een tweejarige zegt het.** Twee lettergrepen, open klanken, geen medeklinkercluster.
3. **Het reist.** "Braambos" had bij export per markt een andere naam nodig; "Suri" gaat onvertaald
   mee. De app is vanaf dag één tweetalig gebouwd en dit was de laatste Nederlandse knoop erin.
4. **Het merk is een karakter en geen woord.** Dat is commercieel het punt: kinderen binden zich aan
   een figuur, niet aan een productnaam, en de figuur stond er al op elk scherm.

Het icoon is nu zijn kop: zandkleurig, donker masker, ronde oren, spitse snuit, tegen de schemer
met het heuveltje waar hij op de uitkijk staat. De geometrie is met opzet dezelfde als in
`src/platform/guide.ts`, zodat het icoon en het dier in de app niet uit elkaar kunnen groeien.
Twee dingen die ik onderweg heb weggegooid: een halo achter zijn kop die als een muts las, en een
borst in dezelfde vacht die met de snuit tot één klont samenviel. Kop en oren alleen is wat op
achtenveertig pixels overeind blijft.

**Wat ik niet kan nakijken vanaf hier:** of "Suri" vrij is als merknaam, als domein en in de app
stores. Dat is een van de eerste dingen om te doen voordat er geld in marketing gaat.

---

## 2026-09-23 — De ouder-ingang staat bovenaan

De voorpagina begroette je met de naam in witte letters op een lichtblauwe lucht, wat alleen leesbaar
was door er een donkere waas achter te schilderen — en die waas las als een vlek. Donkere letters op
een lichte lucht hebben niets achter zich nodig, dus de waas is weg en de naam is inkt.

Daarnaast: de enige ingang naar het ouderscherm stond onder aan de pagina, achter achttien
spelkaarten. Een ouder die deze app voor het eerst opent zoekt zijn eigen instellingen, en die
achter het hele schap verstoppen was de verkeerde volgorde. Er staat nu een knop rechtsboven, naast
de naam. De link onder aan de beloftekaart blijft, maar is nu de stillere van de twee: dat is het
eind van een verkooppraatje en niet de plek waar je iets zoekt.

---

## 2026-09-23 — De leeftijd bergt niets op, het onderwerp wel

Het ouderscherm liet een ouder onderwerpen uitvinken en een leeftijd invullen, en de voorpagina las
geen van beide. Nu wel, via één functie, `shelf()` in `src/platform/catalog.ts`, die ook het getal
"zoveel van de achttien passen nu" op het ouderscherm levert, zodat die twee niet uit elkaar kunnen
lopen.

De twee keuzes werken met opzet verschillend:

1. **Een uitgevinkt onderwerp is weg.** Dat is wat de ouder vroeg, en het ouderscherm zegt het al
   met zoveel woorden ("dan wordt de rest opgeborgen").
2. **De leeftijd verschuift alleen.** Wat nog te oud is komt onder "Hier groei je nog naartoe", wat
   ontgroeid is onder "Van toen je kleiner was". Een tienjarige zou anders op zijn verjaardag negen
   kaartjes kwijtraken, en een schap dat leegloopt terwijl je ouder wordt voelt als straf. Andersom
   is een kaartje dat een vijfjarige al ziet maar nog niet helemaal kan een reden om terug te komen.
   Niets zit op slot: elk kaartje opent nog steeds.
3. **Geen profiel is alles**, op de oude volgorde, zonder rijen. Wie de app koud opent ziet het hele
   schap; dat is dezelfde regel als bij de eenvoudige vorm in `src/platform/who.ts`.

Wat nog niet klopt: de koppen boven de twee rijen worden niet uitgesproken. Een vierjarige ziet
twee groepen kaartjes zonder te weten waarom. Dat hoort bij de gids op de voorpagina, die er nu
alleen is voor "je laatste spelletje".

---

## 2026-09-23 — Klankhuis voor twee en drie: het instrument, en strijken

De tweede eenvoudige vorm, naar het patroon van Opgraving. Klankhuis opende al met negen staven die
je kunt aanslaan; voor drie en jonger is dat nu het hele spel. De knop naar de niveaus is weg, omdat
elk niveau iets vraagt met een fout antwoord. De knop naar de sequencer is weg, omdat een raster
van vakjes een gereedschap is dat je kiest vóór het gebaar. De staven worden groter nu ze de
onderkant van het scherm er ook bij krijgen.

Eén ding is erbij gekomen in plaats van weggehaald: een vinger die over de staven strijkt laat elke
staaf klinken die hij binnengaat. Dat is wat een tweejarige met een echt klokkenspel doet, en op het
scherm deed het tot nu toe niets. Het werkt alleen op het openingsscherm, voor elke leeftijd: in
een echoniveau zou een veeg over drie staven drie antwoorden zijn die niemand bedoelde.

De regel die gezegd wordt ("Tik op de klokjes. Of strijk er met je vinger overheen.") wordt
uitgesproken bij het openen en herhaald door Suri in de hoek. In de grote vorm zegt het
openingsscherm niets, zoals voorheen.

De audit opent nu ook Opgraving en Klankhuis als tweejarige en de voorpagina als drie- en
tienjarige, via de `__years`-haak. Tot nu toe zag hij geen van die schermen.

Wat nog niet klopt: er is geen einde. De eenvoudige Opgraving eindigt als het fossiel eruit is;
het instrument eindigt pas als de dag op is. Voor een vrij instrument vind ik dat verdedigbaar,
maar het is een uitzondering op "elke sessie eindigt" en die hoort hier te staan.

---

## 2026-09-23 — Opgenomen stem en geluidseffecten, met de oude eronder

Tot vandaag was elk geluid in Suri in code gemaakt, en de stem was die van de telefoon. De eigenaar
vond dat het als een robot klonk, heeft een ElevenLabs-account, en vroeg om een natuurlijke
vrouwenstem en om echte geluidseffecten in elk spel.

**Besluit: opnames vóór de code, nooit in plaats van.** Ruth spreekt alle vaste Nederlandse regels
(`docs/voice.md`), en 138 effecten in veertien spellen en Cloudhopper zijn opgenomen
(`src/platform/sfxspec.ts`). Alles wordt één keer op de bouwmachine gemaakt en gaat als bestand mee
in de app. Wat er niet is - een regel die tijdens het spelen wordt samengesteld, een effect zonder
opname, een bestand dat nog niet geladen is - valt terug op wat er altijd was. Een ontbrekend
bestand is dus nooit een stil spel.

Drie grenzen:

1. **De noten van Klankhuis blijven code.** Klokjes, aftellen en trommel moeten zuiver gestemd en
   precies op de audioklok staan. Alleen de knoppen en het applaus van Klankhuis zijn opgenomen.
2. **Doorlopende geluiden blijven code**: motoren en zoemers die met het spel meebewegen.
3. **De telefoon praat met niemand.** ElevenLabs ziet alleen de zinnen van de app, tijdens het
   bouwen. Er gaat niets over een kind heen, en regel 1 uit `CLAUDE.md` blijft waar.

De prijs: 13 MB stem en 1,5 MB effecten in de download, en een regel of effect dat verandert moet
opnieuw door het script. Wat ik niet heb kunnen doen, is ernaar luisteren: deze omgeving heeft
geen luidspreker. Dat een opname laadt en afspeelt is nagelopen, niet hoe hij klinkt.

---

## 2026-09-23 — Geluid overal, en alles Ruth

De eigenaar: "letterlijk alles in de hele app moet de stem van Ruth zijn", en "het allerbelangrijkste
is dat alle geluidseffecten er zijn, van klikken tot misschien wel dierengeluiden".

**Stem.** De 3737 Nederlandse diernamen zijn ingesproken, want het Dierenboek zegt de naam als kop van
elke pagina. Het Engels is ook met Ruth ingesproken (`npm run voice -- render <id> --lang en`), met de
Engelse diernamen als laatste in de rij zodat die wachten als het tegoed op is. Letterbos houdt zijn
Nederlandse woorden en klanken ook in de Engelse app. De radio van Cloudhopper is opgenomen in
stukjes (`scripts/radio.mjs`): de toren is Ruth, de piloten zijn "Chris", een Engelse mannenstem uit
het account van de eigenaar, en de radio zet een oproep uit de langste passende stukjes in elkaar en
speelt die door de smalle band van een echte portofoon.

**Geluid.** Wat stil was, klinkt nu: de voorpagina, de ronde knoppen in elke hoek, het ouderscherm
(één luisteraar voor alles), het hele Dierenboek, en de twee ontdekreizen, met vertrek, aankomst en
een zacht achtergrondgeluid zolang het voertuig reist. En 340 dieren hebben hun eigen geluid: de
bekendste zoogdieren en vogels, kikkers en padden, en insecten die echt zoemen of tjirpen. Het speelt
na de naam als je het dier opent, en nog eens als je op de foto tikt; een ♪ in de hoek zegt dat er iets
te horen is.

Grenzen die blijven: Suri in de hoek maakt geen klik, want hij praat al; de noten van Klankhuis en de
doorlopende motoren blijven code. De meeste van de 3744 dieren hebben geen geluid, omdat een vis of
een spin er geen heeft dat een kind kent, en de generator er dan een verzint.

---

## 2026-09-23 — Het Dierenboek: vegen, en een liniaal in plaats van het kind

De eigenaar vond de kaart met het getekende kind naast het dier storend, en vroeg om een meetlat
in centimeters en millimeters: iets waar een kind nog iets van leert. Die kaart is weg. Onder de
foto staat nu hoe lang het dier is, groot geschreven, en daaronder een houten liniaal met het dier
erop op zijn echte lengte op die liniaal. De liniaal is altijd een ronde maat en iets langer dan het
dier, en zijn streepjes zijn zo fijn als het scherm toelaat (`rulerFor()` in rules.ts): millimeters
bij een lieveheersbeestje, centimeters bij een kat, meters bij een blauwe vinvis.

Met de kaart verdwenen ook de knoppen waarmee je de lengte van het kind instelde, en daarom ook de
zin "ongeveer zo vaak zo lang als jij" bij de weetjes. Die rekende met een lengte die het kind niet
meer zelf instelt, en een zin over "jou" die niet over jou gaat is niet waar.

Daarnaast: op de pagina van een dier veeg je naar links voor het volgende dier op dezelfde plank en
naar rechts voor het vorige. De pagina schuift mee onder de vinger, veert terug bij een korte veeg,
en geeft aan het eind van de plank een beetje mee en stopt dan. De knoppen Vorige en Volgende
blijven staan voor wie niet veegt.

## 2026-09-24 — Het jaar rond: een levend landschap in plaats van plaatjes

De eigenaar vroeg om een spel over dagen, maanden en seizoenen, "met leuke interactieve elementen,
uitleg en bewegende illustraties". De eerste versie had per niveau een los plaatje: een boom in vier
standen, een hemel met een zon. Na zijn opmerking over de Wereldatlas ("we leven anno 2026") is dat
vervangen door één getekend Hollands landschap dat alle niveaus delen (`src/games/seasons/world.ts`):
een boom, een huis met een trapgevel, een molen, een sloot, en een hemel.

Een seizoen is daarin geen schakelaar maar een getal. Een kind dat over de tekening veegt ziet de
bloesem dunner worden, het blad verkleuren en vallen, de sneeuw komen en de sloot bevriezen, en niet
vier dia's. Hetzelfde voor de dag: de zon komt links op en gaat rechts onder, de lucht kleurt mee,
en 's nachts gaan de ramen aan. De achtergrond van de week en van het jaarwiel is het seizoen van
vandaag, en bij het jaarwiel het seizoen van de maand onder de wijzer.

De zon staat 's winters lager dan 's zomers, op schaal: op 52 graden noorderbreedte staat hij 's
middags op 90 - 52 plus de declinatie, ongeveer 48 graden half april, 59 half juli, 29 half oktober
en 17 half januari. Dat is het enige getal in de tekening dat iets beweert, en het is natuurkunde,
geen inschatting.

Het spel zegt elke vraag hardop, na de uitleg van het niveau bij de eerste, en zegt bij een fout
antwoord het goede antwoord. Dat deed de eerste versie niet, en dan is het een leesspel voor een
kind dat niet leest.

## 2026-09-24 — De Wereldatlas: de aarde van boven, en eerst kijken

De eigenaar vond de atlas een kinderpuzzel: "echt water, echt Nederland, we leven anno 2026", en
een kind dat moet raden waar een stuk rivier hoort zonder dat iemand het ooit de kaart heeft laten
zien. Twee veranderingen.

Onder elke kaart ligt nu de aarde zoals een satelliet haar ziet: NASA's Blue Marble, publiek
domein, één keer op de bouwmachine opgehaald en uitgesneden per kaart (`scripts/atlasimg.mjs`,
1,8 MB samen). De telefoon vraagt niets bij NASA; regel 1 blijft staan. Omdat de atlas al in
lengte- en breedtegraden tekent, ligt de foto zonder passen en meten onder de omtrekken. De zee
glinstert, alleen waar de foto zee is (open zee is in Blue Marble bijna zwart, het donkerste bos is
drie keer zo licht). Een stuk dat thuis is, is getint glas over de echte grond in plaats van verf.
Het IJsselmeer is op de foto zomergroen van de algen en krijgt daarom een waas water, anders leest
het als land. Rivieren stromen: er loopt licht van de bron naar zee, zodat je ziet welke kant het
water op gaat. Daarvoor moest de Westerschelde omgedraaid worden; die stond van zee naar Antwerpen.

Elk niveau begint nu met een kijkronde. Ruth loopt alle plekken van het niveau langs met de naam
en het weetje, de plek licht op de kaart op en alles staat erop met naam, zoals in een atlas. Een
kind kan op de kaart tikken om een plek te horen, of Puzzelen kiezen wie het al weet. In de puzzel
zegt Ruth bij elk goed en elk fout stuk de naam en het weetje hardop (dat deed de atlas niet, en
dan is het een leesspel), en er is een hintknop die het weetje nog eens zegt en een brede gloed
over het deel van de kaart legt waar het stuk hoort, met opzet niet op de plek zelf. Een stuk met
een hint telt niet meer als in één keer goed, net als na een foute poging.

## 2026-09-24 — De liniaal bij het Dierenboek is weg

Een dag later vond de eigenaar de liniaal uit verhouding bij alle dieren, en dat klopte: een platte
getekende vorm op een liniaal naast een echte foto ziet eruit als speelgoed, een kikker werd een
groene vlek, en bij een tussenmaat stond er "streepjes zijn mm" onder streepjes van een halve
centimeter. Voor de meeste dieren is de lengte bovendien een gemiddelde van de familie. Wat waar is,
is het getal, dus onder "Hoe groot" staat nu alleen de lengte, groot, en of die van het dier zelf of
van zijn familie is. `rulerFor()` en zijn tests zijn met de liniaal verdwenen.

## 2026-09-25 — Moonshot: geen twee kegels op elkaar, en geen lucht tussen de trappen

De eigenaar zag dat een neuskegel op een capsule twee punten op elkaar gaf, en dat er tussen de
trappen lucht zat. Allebei klopte. De capsule is zelf al spits; een kegel erop wordt nu getekend als
wat daar bij Apollo, Sojoez en Orion echt staat: een reddingstoren, een dun vakwerk met een klein
raketje en een punt. Een kegel op een enkele booster neemt de plek van diens eigen puntdop in, zodat
er één neus is. De ontkoppelaar werd op zestig procent van zijn hoogte getekend, met een strook
lucht erboven en eronder; hij vult nu zijn hele rij, met de scheidingsnaad erin. En staat er een
motor direct op, dan sluit een tussentrap de ruimte tot de tank erboven, zoals bij elke echte
meertrapsraket: de bovenste motor zie je pas als de trap eronder weg is. In de werkplaats is die
tussentrap van glas, zodat een kind de motor die het net neerzette nog ziet. Alleen de tekening is
veranderd; de luchtweerstand rekende al met de spitsheid van de bovenste punt per kolom.

## 2026-09-26 — De tijd van de dino's: echte fossielen, en boren als terug in de tijd

De derde ontdekreis. Je zit in een boor, omdat diepere grond oudere grond is: dat is hoe de bodem
werkt en hoe de mensen die deze dieren vonden ze vonden. De meter telt miljoenen jaren geleden.
Tien van de elf haltes zijn foto's van echte skeletten en fossielen in echte musea, met maker en
licentie in beeld, omdat niemand ooit een levende dino heeft gezien: wat we weten zijn botten, en
een geschilderde dino naast een gefotografeerde maakt de schildering tot het feit. Alleen de inslag
is getekend. Trix in Leiden, de Mosasaurus uit Maastricht en de Iguanodons uit Bernissart staan
erin omdat ze dichtbij zijn. De leeftijden zijn de gangbare afgeronde per dier; de eerste halte,
de ijstijd van twintigduizend jaar geleden, staat op de meter als nul omdat die in miljoenen telt.

## 2026-09-26 — Het menselijk lichaam: van kruin tot tenen, en organen getekend

De vierde ontdekreis gaat van boven naar beneden door een lichaam, omdat het het lijf van het kind
zelf is: elke halte kan het bij zichzelf aanwijzen. De meter telt centimeters vanaf de kruin van
een kind van 1,20 m, ongeveer een zesjarige volgens de TNO-groeicurven; een productkeuze, en zo
staat het ook in de kop van `body.ts`. De organen zijn getekend en niet gefotografeerd: een foto
van een echt hart of een echte maag komt uit een operatiekamer, en dat maakt een vierjarige bang in
plaats van nieuwsgierig. Wat wel zonder schrik te fotograferen is, is een foto: een oog, bloed
onder de microscoop, röntgenfoto's van een knie en een voet. Elke halte blijft één van de twee,
nooit een tekening en een foto door elkaar (`docs/research.md` §2.3).

## 2026-09-26 — De verhaalreis: Suri en de reuzentand

De eigenaar vond de ontdekreizen gedateerd: een puntje dat langs een lijn zakt, een foto in een
cirkel, en een kind dat alleen kijkt. Hij vroeg om een echt verhaal en een echte reis, zo virtueel
als kan en interactief. Dit is het antwoord: een verhaal met een vraag aan het begin (van wie is de
reuzentand uit opa's kist?) en het antwoord aan het eind (van een T. rex), in zeven hoofdstukken.

Elke plek is een wereld van 360 graden om je heen (`src/story/world.ts`): je kijkt rond door je
telefoon te draaien of met je vinger te vegen (`look.ts`), en het dier waar het om gaat staat vaak
achter je. Dingen die verder weg staan zijn kleiner en waziger, dingen dichtbij groot, en dat is
genoeg om het als een plek te voelen. De dieren (`beasts.ts`) zijn in code getekend met echte
benen: de voet staat op de grond waar hij neerkomt en de knie zoekt zijn plek, zodat ze lopen in
plaats van schuiven. Hun maten zijn de echte; hun kleuren zijn een gok en dat staat erbij.

In elk hoofdstuk doet het kind iets waardoor het verhaal verdergaat: zand wegvegen, de hendel van
de tijdboor overhalen, het dier zoeken door rond te kijken, de tand ernaast houden, een varen voeren,
stil blijven zitten. Niets kan mislukken en niets heeft een klok. Het spannendste moment, stilzitten
terwijl de T. rex langsloopt, loopt altijd goed af: raakt het kind het scherm aan, dan snuffelt hij
even en loopt toch door (regel 2).

Eén ding is voor de eerlijkheid omgebouwd. Een T. rex-tand in een Nederlandse tuin kan niet: de
T. rex leefde in Noord-Amerika. Daarom komt de tand uit een oude kist van opa zonder kaartje, gaat
de tijdboor eerst door de Nederlandse tijd (de ijstijd, de krijtzee boven Limburg) en reist hij
daarna naar Amerika. Het blijft in canvas 2D, zonder 3D-bibliotheek, zodat het ook op een oudere
telefoon soepel loopt en de vaste regels van het project blijven staan.

## 2026-09-27 — De reuzentand: meer leven en meer detail

De eigenaar vond de verhaalreis de goede richting en vroeg om meer detail. De dieren kregen een
huid (schubben en vlekken binnen hun omtrek, een glans waar het licht valt, een dunne rand), ogen
die glanzen en knipperen, klauwen, en de mammoet een vacht. Elke wereld kreeg bewoners die niets van
het kind vragen maar ervoor zorgen dat omdraaien altijd iets oplevert (`src/story/life.ts`): in de
krijtzee scholen vissen, ammonieten en kwallen, in het bos libellen, rennende Ornithomimus en een
Quetzalcoatlus hoog in de lucht, in de ijstijd en de tuin vogels en vlinders. Alles hoort bij zijn
tijd: de dieren in het bos zijn die van de Hell Creek-lagen in Noord-Amerika, waar ook de T. rex
vandaan komt. De mammoet ademt wolkjes in de kou, er vallen zonnestralen door de lucht, de zeebodem
heeft lichtspel, de grond heeft plekken in perspectief en de horizon is nevel in plaats van een
streep.

## 2026-09-27 — De tweede verhaalreis: Suri en het lichtje in de diepte

De eigenaar vond alle reizen de ruimte in, de zee in en terug in de tijd tof, en wilde ze allemaal
zo uitgebreid als de reuzentand. De diepzee is de eerste. Dezelfde vorm: een vraag aan het begin
en het antwoord aan het eind. De camera aan een kabel van een onderzoeksschip ziet op anderhalve
kilometer diepte een lichtje knipperen, waar geen zonlicht komt. Wie maakt daar licht? Met de
duikboot naar beneden: langs het koraalrif en een zeeschildpad, door een school lantaarnvissen in
de schemer, achter een potvis aan het donker in, en onderin met de lampen uit vind je het lichtje.
Het is de hengel van een hengelaarsvis.

Het verhaal begint met een scherm en niet met het lichtje zelf, omdat je zo diep licht vanaf de
boot niet kunt zien; een camera aan een kabel wel. Zo klopt de aanleiding ook.

De zee is geen reeks losse plaatjes maar één diepte (`src/story/licht.ts`). De kleur van het
water, hoeveel daglicht er nog komt, wat er leeft en hoe donker het is volgen allemaal uit hoe diep
de duikboot is. Het kind houdt zelf de knop ingedrukt om te zakken en ziet het rif boven zich in
het blauw verdwijnen, de lantaarnvissen verschijnen en het zwart dichtkomen. Onderin zie je alleen
wat de dieren zelf aan licht maken, en wat de lampen verlichten waar je kijkt. De handelingen: op
het lichtje op het scherm tikken, de schildpad en de potvis zoeken, de knop vasthouden, de school
opzij tikken, de lampen aan en uit doen. Niets kan mislukken en niets heeft een klok (regel 2).

Om dit en de volgende verhalen niet elk opnieuw te bouwen is de motor van de reuzentand gesplitst:
`stage.ts` doet wat elk verhaal deelt (het script afspelen en op Ruth wachten, rondkijken, een dier
vinden, de ondertitel, begin en einde), en een verhaal is een subklasse met alleen zijn eigen
wereld en handelingen. De reuzentand draait daar nu ook op.

Wat nog niet af is: het ElevenLabs-tegoed is op tot 6 oktober, dus Ruth heeft de zinnen van dit
verhaal en de twaalf geluiden (`lichtje.*` in `sfxspec.ts`) nog niet ingesproken. Tot dan praat de
stem van het toestel en klinken de geluiden uit code; de achtergronden zijn tot dan stil.


## 2026-09-28 — Stroomkring: ruimer voor dikkere vingers

De eigenaar vond Stroomkring lastig met dikkere vingers. Drie dingen maakten het krap. Een tik
mocht maar negen pixels bewegen, en een duim die neerkomt rolt verder dan dat, dus een tik werd
een sleep; dat is nu zestien. Een lijn trekken langs de grens tussen twee rijen legde draad in
allebei zodra de vinger wiebelde (nagemeten: tien stukjes zigzag waar zes recht bedoeld waren); een
getrokken lijn blijft nu in zijn vakje tot de vinger er een vijfde vakje voorbij is. En een onderdeel
lag onder de vinger die het droeg, zodat je niet zag waar het zou landen; op een aanraakscherm zweeft
het nu iets boven de vinger, en wie het net naast een vrij vakje loslaat krijgt het vrije buurvakje in
plaats van "Daar ligt al iets". Een aanraking tot een half vakje buiten het bord telt als de rand.

## 2026-09-28 — Van cel tot mens: één lijf dat onder je vinger verandert

De eigenaar vroeg om menselijke evolutie, "van beginsel tot compleet einde", uitgelegd zo goed als
het nog nooit is gedaan, met transformaties en beeldwerk. Het antwoord heeft drie keuzes.

Eerst hoe het werkt, gespeeld in plaats van verteld. Het kind is een vogel en zoekt berkenspanners
op door roet zwartgeworden stammen, het bekende voorbeeld uit Engeland. Het kan alleen tikken wat
het ziet, dus de lichte vlinders gaan en de donkere krijgen jongen; na twee rondes is de boom
donkerder, door wat het kind zelf deed (van 2 naar 4 naar 8 donkere van de tien). Een vogel eet er
vijf per ronde, zodat er van beide soorten overblijft. Zonder dat mechanisme is de rest van de reis
een rij plaatjes; met dat mechanisme is elke volgende stop "en weer een beetje anders".

Dan de lange lijn: één lijf dat alle dieren kan zijn (`src/evo/body.ts`). Elk dier is een rijtje
getallen - hoe rechtop, hoe lang de staart, hoe groot de hersenpan, vin of vingers, schubben of
vacht - en de tekening komt uit de getallen. Halverwege twee dieren is halverwege hun getallen, en
dus altijd een heel dier. Het kind sleept over de tijdlijn en ziet een vis een vis-met-poten worden,
een hagedis een spitsmuis, een aap een mens. De lijn is die van onze eigen voorouders, en waar een
stop een neef is (Acanthostega, de chimpansee) wordt dat gezegd.

En het bewijs dat een kind met eigen ogen kan zien: de röntgen. De botten komen uit hetzelfde
skelet dat het vlees plaatst, in drie vaste kleuren: bovenarm, onderarm, hand. Dezelfde drie
kleuren zitten in de vin van Tiktaalik, de poot van een spitsmuis en een mensenarm. Bij elke stop
doet het kind iets (een cel delen, een ei laten uitkomen, Lucy laten lopen met voetsporen, stenen
kloppen, vuur maken, een hand op de grotwand), en de meteoriet valt als je langs 66 miljoen jaar
sleept. Het eind is de hele tijd als één dag: mensen in de laatste zeven seconden, en een knop die
de hele verandering in één keer afspeelt.

Het blijft canvas 2D zonder bibliotheek. Eerlijk over het beeld: dit is een getekende voorstelling,
geen fotorealisme; de mensen lezen als mensen maar zijn nog vrij strak. Wat nog niet af is: het
ElevenLabs-tegoed is op tot 6 oktober, dus Ruth heeft deze zinnen en de twintig geluiden (`evo.*`
in `sfxspec.ts`) nog niet; tot dan de stem van het toestel en geluid uit code.


## 2026-09-28 — Van cel tot mens: gezichten, oren, haar en handen

De eigenaar wilde de mensen en apen gedetailleerder. Het profiel van het hoofd heeft nu de punten
die een primatengezicht maken: een neus die uitsteekt, de plek waar neus en lip elkaar raken, de
bovenlip, de mond, de onderlip, de plooi eronder, de kin. Bij een dier met een snuit vallen die
punten terug op de gewone lijn van de kaak, zodat de overgang van spitsmuis naar mens vloeiend blijft.
Primaten kregen een echt oor (een omgekrulde rand en een kom), schaduw in de oogkas en onder het
jukbeen, licht op de wang, en bij mensen iets warmere lippen. Het haar groeit nu uit de schedel
boven een haarlijn die langs de slaap over het oor naar de nek loopt, met krullen erin, in plaats
van een losse boog. Hangende handen hebben vingers en een duim, en staande benen een knie en een kuit.

## 2026-09-29 — Van cel tot mens: rijkere decors, elk van zijn eigen tijd

De eigenaar vroeg om rijkere achtergronden. Wat erbij kwam, hoort bij de tijd van de stop: de vis
met kaken zwemt nu in een eigen Silurische zee met zeelelies (crinoïden) en een zeeschorpioen
(eurypteride) op de bodem; het steenkoolmoeras kreeg reuzenpaardenstaarten (Calamites), mist,
plassen en Arthropleura, de duizendpoot van meer dan twee meter; in het vroege Trias loopt een kudde
Lystrosaurus, het meest voorkomende landdier van die tijd; de savanne kreeg antilopen, soms een
giraf en vogels, de schemer de eerste sterren; de grot druipstenen, rijen rode stippen en het licht
van een fakkel; en vandaag staan er windmolens aan de horizon. De Silurische zee staat apart van de
oudere zee, omdat zeelelies bij de cellen van twee miljard jaar geleden niet zouden kloppen.

## 2026-09-29 — Klaar voor Google Play, op het afrekenen na

De eigenaar vroeg om de voorbereiding voor de Play Store. Het Android-project bleek nog van voor
de naam Suri: app-ID `nl.studiogoud.wolkenhaven`, naam "Cloudhopper", en het witte opstartscherm
met het logo van Capacitor. Een app-ID staat na de eerste upload voor altijd vast, dus het is nu
`com.studiogoud.suri`, gelijk aan `capacitor.config.ts`, en iOS is meegegaan. Het opstartscherm is
Suri op de schemering van zijn icoon, uit hetzelfde script als het icoon.

De app mikt op API 36, omdat Play sinds eind augustus 2026 geen nieuwe apps op 35 meer aanneemt; dat
is een stap voor Capacitor 7 uit en moet op een telefoon worden nagekeken. De pagina blijft vrij van
de status- en navigatiebalk doordat Capacitor dat zelf doet in plaats van te vertrouwen op wat de
WebView over die balken zegt. De uploadsleutel staat nooit in de repo: `build.gradle` leest hem uit
een bestand dat in `.gitignore` staat of uit de geheimen van de GitHub Action, die het .aab bouwt.
`privacy.html` zegt wat de code doet: niets over het kind verlaat het toestel, en de enige verzoeken
naar buiten zijn foto's van Wikimedia. Alles wat de eigenaar zelf moet doen, en waarom, staat in
`docs/store.md`.

Nagekeken: het .aab bouwt hier, met een weggooisleutel ondertekend, en bundletool leest er
`com.studiogoud.suri`, versie 1.0.0 en doel-API 36 uit. Niet nagekeken: het heeft op geen telefoon
gedraaid, want hier draait geen emulator. Het afrekenen is niet gebouwd; het advies is eerst een
gesloten test, die voor een nieuw ontwikkelaarsaccount toch verplicht is.

## 2026-09-29 — De derde verhaalreis: Suri en de verloren satelliet

De eigenaar wilde de ruimte als verhaal, zoals de reuzentand en het lichtje. De vraag aan het
begin: Stip, Suri's kleine satelliet, is naar Saturnus gevlogen en antwoordt niet meer; zijn laatste
foto laat de ringen zien. Het antwoord aan het eind: zijn antenne was de verkeerde kant op gedraaid.
Onderweg doet het kind zelf wat het voorstel beloofde: de raket starten en door de wolken omhoog
(knop vasthouden), het ruimtestation zoeken, laag over de maan scheren en de maanlander van Apollo 11
vinden, op Mars een buisje gesteente pakken met de robotarm (slepen), en tussen het ijs van de ringen
sturen, door de telefoon te kantelen of met een vinger. Terug gloeit de capsule, gaan op een tik de
parachutes open en landt hij in zee.

Het buisje op Mars is met opzet een van de echte: Perseverance heeft er tien neergelegd die nog op
iemand wachten, en het verhaal zegt dat hardop. Saturnus is in de ringen zelf getekend en niet
gefotografeerd, omdat je daar de ringen precies van opzij ziet, als één dunne lijn; de bekende brede
ringen zijn het uitzicht van erboven. De aarde, de maan, Mars en Saturnus van ver zijn de NASA-foto's
die de grote reis al had. In de ringen kun je nergens tegen botsen op een manier die iets kost: een
brok ijs geeft een tik en tolt weg, want een stap die mislukt bestaat in deze verhalen niet. Wat niet
waar is, zegt het verhaal aan het eind zelf: zo'n reis duurt in het echt heel veel jaren.

`world.ts` kreeg één uitbreiding die ook andere verhalen kunnen gebruiken: een lucht zonder lucht
(`space`) en een eigen haak (`sky`) om sterren, een harde zon of de aarde boven de heuvels te tekenen.

Nagekeken: tsc, 1496 tests (zestien nieuwe voor dit verhaal), audit zonder fouten over deze pagina
en de voorpagina, en het hele verhaal van begin tot eind gereden in een browser, liggend en staand,
met schermafbeeldingen van elke stap. Ruth heeft alle zinnen ingesproken, in beide talen, en de
negentien geluiden (`satelliet.*`) zijn opgenomen. Niet nagekeken: het kantelen van de telefoon,
omdat de browser hier geen kantelsensor heeft; met een vinger sturen werkt wel. Ik hoor de geluiden
zelf niet.

## 2026-09-29 — De vierde verhaalreis: Suri heeft buikpijn

De eigenaar wilde het lichaam als verhaal. De vraag aan het begin: Suri ligt in bed met buikpijn,
wat is daar aan de hand? Het kind gaat piepklein mee met een hapje appel en volgt de weg die eten
echt gaat: in de mond tikt het om te kauwen, in de slokdarm veegt het omlaag om de spierringen te
helpen knijpen, in de maag tikt het om mee te kneden, in de darm kijkt het rond tussen de
darmvlokken en vindt het de bacteriën die de wand pijnlijk maken. In een bloedvat ernaast sleept het
witte bloedcellen naar de bacteriën, die ze opeten. De volgende ochtend is Suri beter.

Het is getekend om een vierjarige niet bang te maken voor zijn eigen buik: warm roze in plaats van
rood, niets dat bloedt, en de bacteriën als staafjes met sliertjes zoals onder een microscoop, zonder
gezicht. Een gezicht zou ze personages maken, en een personage in je buik is eng. Het verhaal zegt
hardop dat er in je darm ook goede bacteriën wonen, en het eindigt met wat een ouder zou zeggen: rust,
drink, was je handen, en ga naar de dokter als buikpijn niet overgaat. Een app mag een kind niet leren
dat buikpijn altijd vanzelf overgaat; een test bewaakt dat die zin er blijft staan.

Alleen de darm is een gewone wereld om je heen, met de darmvlokken als een bos van vingertjes op de
grond. De mond, de slokdarm, de maag en het bloedvat zijn eigen scènes, omdat je daar niet rondkijkt
maar in een buis of een grot zit.

Nagekeken: tsc, 1511 tests (vijftien nieuwe), audit zonder fouten, en het hele verhaal gereden in een
browser, liggend en staand, ook één keer met Ruths stem erbij. Ruth heeft alle zinnen ingesproken, in
beide talen, en de zestien geluiden (`buikpijn.*`) zijn opgenomen. Ik hoor de geluiden zelf niet.

## 2026-09-30 — Weg uit Suri is stil

De eigenaar zag een verhaal doorpraten nadat Suri al dicht was, met "Suri en het lichtje in de
diepte" in het mediapaneel van het vergrendelscherm; een tik daarop opende Safari op een heel andere
site. Twee oorzaken. Ruths stem speelt via een `<audio>`-element, en iOS zet elk zo'n element in dat
paneel, met de titel en het icoon van de pagina, ook gepauzeerd. En sinds de stille-knopfix staat de
audio van de pagina op "playback", en dat is precies wat iOS toestaat om op de achtergrond door te
spelen. Een tik op het paneel opent Safari, niet Suri: Safari laat dan het tabblad zien dat toevallig
vooraan staat.

Nu laat elke opname, als hij af is of wordt afgebroken, zijn bron los (`release()` in `voice.ts`),
zodat hij niet in het paneel blijft hangen, en het paneel hoort dat er niets speelt. En zodra de
pagina verborgen wordt of wordt verlaten, stopt Ruth, wordt de hele geluidsmotor stilgezet (alle
effecten en achtergronden) en wordt het paneel leeggemaakt (`hush()` in `audio.ts`). De eerste tik bij
terugkomst zet het geluid weer aan. "Playback" blijft, omdat de stille knop anders de effecten weer
dempt en Ruth niet.

Nagekeken: tsc, 1511 tests, audit zonder fouten voor het lichtje en de satelliet, en in een browser:
na het verbergen van de pagina staat de geluidsmotor stil en het mediapaneel op "niets", na een tik
loopt hij weer. Niet nagekeken: een echte iPhone. Chromium speelt hier geen mp3, dus het loslaten van
Ruths opnamen is gelezen en niet gehoord.

## 2026-09-30 — Ruth door de geluidsmotor

De eigenaar hoorde sommige zinnen niet. De opnamen waren er wel; ze werden geweigerd. Een iPhone laat
een `<audio>`-element alleen starten vlak na een tik. De volgende zin van een verhaal begint als de
vorige klaar is en een hint na een stille poos, dus niet vlak na een tik: die werden geweigerd, en de
stem van het toestel waar ze dan op terugvielen, wordt om dezelfde reden geweigerd. Stil dus.

Ruths opnamen spelen nu door dezelfde geluidsmotor als de effecten (Web Audio). Die wordt door de
eerste tik ontgrendeld en mag daarna op elk moment spelen. Elke opname wordt opgehaald en gedecodeerd,
het volgende stuk van een zin alvast terwijl het eerste speelt, en een klein geheugen houdt de laatste
zestig vast. Het `<audio>`-element blijft alleen voor een pagina zonder geluidsmotor. Bijvangst: Ruth
komt zo ook nooit meer in het mediapaneel van het vergrendelscherm, en `hush()` legt haar stil met de
rest.

Nagekeken: tsc, 1511 tests, audit zonder fouten voor de reuzentand, het Letterbos en het Klankhuis,
en in een browser: in het lichtje speelt elke zin via de geluidsmotor, er wordt geen enkel
audio-element en geen toestelstem gebruikt, en de volgende zin wacht precies tot de vorige klaar is.
Niet nagekeken: een echte iPhone.

## 2026-09-30 — Ruth nagelopen met oren: korte woorden opnieuw, in een zin

De eigenaar hoorde Ruth dingen zeggen die niet klopten: een roos die klonk als "bloesem", en klanken
en klinkers in het Letterbos die andere klanken waren. De opnamen bestonden wel (`voicecrawl` vond
nul missers), maar niemand had gecontroleerd wát erin gezegd wordt. Een spraakmotor die één los
woord krijgt, heeft geen context en raadt.

`scripts/voicehear.mjs` laat nu elke opname uitschrijven door spraakherkenning (ElevenLabs, op de
bouwmachine) en legt dat naast de bedoelde tekst. Met `--context` gaat er een korte zin in dezelfde
stem voor ("Het woord is:"), omdat de herkenning bij één los woord ook de taal gokt ("sok" werd
Russisch). Van de 4739 korte opnamen weken er zo 436 sterk af. `scripts/voicefix.mjs` spreekt zo'n
regel opnieuw in binnen een zin, knipt met de tijdstempels per letter precies het woord eruit, maakt
de randen zacht en schrijft het over de oude opname onder dezelfde naam. Eenheden worden voluit
gezegd ("km/u" is "kilometer per uur"). Na twee rondes wijken er nog 28 woorden af, en dat zijn
nagenoeg allemaal gevallen waar de herkenning het mis heeft en niet Ruth: "sein" en "zijn", "Lynx"
en "links" klinken hetzelfde, en Latijnse namen zijn voor de herkenning gokwerk.

De losse klanken van het Letterbos ("mmm", "ah", "buh") zijn niet zo te repareren: ook in een zin
blijft een losse klank een gok. `scripts/voicesounds.mjs` knipt elke klank uit zijn eigen voorbeeld-
woord (de aa uit maan, de ui uit huis) en rekt de klanken die je kunt aanhouden op tot een halve
seconde zonder dat ze lager worden. Die staan nog niet in de app: de eigenaar luistert eerst.

Nagekeken: 1511 tests, de nieuwe opnamen decoderen en spelen in een browser, en de controle na het
herstel is hierboven. Niet nagekeken: met eigen oren, want die heb ik niet.

## 2026-09-30 — Getallen voluit voor Ruth

Dezelfde luistercontrole over de lange zinnen vond een tweede soort fout: getallen. "228 miljoen"
kwam eruit als tweeëntwintig miljoen, "375 miljoen jaar" als drieënvijftig, en een decimaalkomma nu
en dan als pauze. De spraakmotor gokt bij cijfers met Nederlandse scheidingstekens. `voice.mjs` schrijft
nu elk getal voluit in het Nederlands voordat Ruth het leest (`scripts/nlnumbers.mjs`): eenheden en
tientallen met "en" en een trema na twee en drie, 1100 tot 9999 in honderdtallen zoals je een jaartal
zegt, een komma als "komma", een prijs in euro's, een tijd als "dertien uur dertig", en eenheden als
km en m/s voluit. Alle 116 Nederlandse zinnen met een getal zijn opnieuw ingesproken en daarna
beluisterd: ze kloppen allemaal. Op de koop toe stond in Moonshot "1 rijen hoog", nu "1 rij hoog".

## 2026-09-30 — Het Letterbos zegt alleen hele woorden

De eigenaar beluisterde de uitgeknipte klanken en besliste: haal de losse klanken eruit en gebruik
alleen het complete woord, dat is het enige juiste. Het Letterbos zegt nu bij elke vraag, elke tegel
die niet past, elk vakje en elke hulp het hele woord, en een zinnetje als geheel. De knop "Klank voor
klank" is weg; "Hoor het woord" staat alleen. De hints die hardop worden gezegd noemen geen losse
klanken meer ("de aa van maan" werd "zoals in maan"), en de ladder zegt "verander één letter".
Losse klanken worden ook niet meer opgenomen (`voice.mjs`). Wat op het scherm als tekst staat bij een
fout ("ei en ij klinken hetzelfde") blijft: dat wordt gelezen, niet gezegd.

Dit laat een deel van de oorspronkelijke methode los (eerst het woord, dan klank voor klank). Dat is
een keuze van de eigenaar, en een betere dan klanken die niet kloppen. De tekst van het Letterbos in
de catalogus beloofde "hoor het woord, hoor de klanken"; die is mee aangepast.

Nagekeken: tsc, 1511 tests, audit van het Letterbos zonder fouten, en in een browser vijf niveaus
gespeeld terwijl alles wat werd gezegd werd opgeschreven: alleen hele woorden en de hints.

## 2026-09-30 — De grote controle: het fundament, met agents

De eigenaar was de draad kwijt en vroeg om drie dingen: herinneren waarvoor Suri is, het fundament
als een huis, en een volledige controle voor Android. De drie poorten waren groen (tsc, 1511 tests,
audit 0 fouten over 32 schermen), en toch vonden vijf agents die parallel keken - code-review van het
fundament, een speelronde over alle 29 pagina's, de Android-build, een tekst- en feitencontrole, en
een productblik - dit:

**De tijdslimiet werkte niet.** De klok schreef elke vijftien seconden een kwart minuut, maar de
schoonmaker las de minuten als heel getal terug: 0,25 werd 0, en de dag raakte nooit op. Een kind met
dertig minuten speelde onbeperkt en de ouder zag "0 van 30". Geen test dekte klok en opslag samen;
nu twee wel. Dit was de belangrijkste belofte aan de ouder en hij was een leugen op het scherm.

Wat verder is hersteld, met de regel erbij: Cloudhopper telde als enige niet mee en had geen
`debugState` (regel 7, en de audit); de schakelaar "Waarschuwen voor het einde" schreef een waarde
die niemand las (regel 7), en zegt nu één keer hardop "nog twee minuten"; "Code wijzigen" wiste de
oude code voordat er een nieuwe was, zodat het volgende kind er zelf een kon kiezen; tijd ging
verloren bij elke paginawissel (nu geboekt bij het verlaten); het einde van de dag onderbrak een
verhaal zonder het stil te zetten en werd niet gezegd (regel 6); een corrupt save-bestand kon de app
laten crashen (nu valt elk veld apart terug, met tests); de stem kon een verhaal eeuwig laten wachten
als het eerste stukje van een regel niet laadde; een kind verwijderen zette de klok voor de anderen
stil; de taalkeuze zat alleen in Cloudhoppers instellingen en staat nu op het ouderscherm.

Op Android stond `allowBackup` aan: dan gaat de voortgang van een kind mee naar het Google-account
van de ouder, en `privacy.html` zegt dat dat bestand het toestel nooit verlaat. Regel 1 beslist: uit.

Teksten: de FAQ vroeg letterlijk "Is het pedagogisch goedgekeurd?" (regel 4, ook als vraag);
"leer het hardop zeggen" bij Klokkijken (regel 3); "overgeven" waar "stoppen" bedoeld was; zeven
uitroeptekens; verouderde beloften over de stem, het aantal onderdelen en offline; en een reeks
feiten in de reizen die te stellig of onjuist waren (Napoleon bij de Mosasaurus, "het luidste dier",
"niets groeit onder 200 meter", tanden die "terugkomen", sneeuw waar de Noordzee toendra was, een
T. rex die "ons niet ziet"). Alles is hardop opnieuw ingesproken.

Nagekeken: tsc, 1523 tests, audit 0 fouten, en de tijdslimiet in een browser: 4 → 4,25 → 4,5 → 4,75
→ 5 minuten en dan het slaapscherm. Niet nagekeken: een echte telefoon. Open voor de eigenaar:
Cloudhoppers modus "Eindeloos" na een missie staat op gespannen voet met "elk spel heeft een laatste
ronde"; de munten daar zijn verdiend, niet gekocht, en dat mag van regel 2.

## 2026-09-30 — Tot acht jaar, de week van een kind, en de namen op de voorpagina

De eigenaar besloot: Suri is voor twee tot acht, niet tot tien. Niets in de app was echt voor een
tienjarige gemaakt, en een band die je niet waarmaakt is een claim op de winkelpagina. De catalogus
stopt nu bij 8, de leeftijdskeuze op het ouderscherm ook, en het manifest, de privacyverklaring en de
winkeltekst zeggen hetzelfde. Een kind dat al op 9 of 10 stond valt terug op 8.

Het ouderscherm liet alleen "vandaag" zien: minuten en afgemaakte dingen. Een ouder die op zaterdag
kijkt wil weten wat er deze week gebeurd is. Daarom houdt de klok nu per kind en per dag bij hoeveel
minuten in welk onderdeel zijn gegaan (`family.log`, 28 dagen, daarna weggegooid; regel 1: dit
verlaat het toestel niet). Het paneel "Deze week" telt de laatste zeven dagen op, per onderdeel, met
de regel "oefent" uit de catalogus eronder, en zegt er zelf bij dat niemand heeft gemeten wat een kind
ervan meeneemt (regel 3). Geen grafiek, geen vergelijking, geen ranglijst.

Met twee kinderen moest een ouder voor elke wissel door de code. Dat is een reden om het niet te
doen, en dan telt alle tijd op het verkeerde kind. Daarom staan de namen nu als knoppen bovenaan de
voorpagina zodra er meer dan één kind is; een tik wisselt het kind en herlaadt de pagina. Een kind kan
zo natuurlijk de tijd van een broer of zus opmaken. Dat is een afweging: de tijdslimiet is een
afspraak, geen slot, en de ouder kan de knoppen uitzetten ("Namen op de voorpagina" op het
ouderscherm, regel 7: die schakelaar doet echt iets).

Nagekeken: tsc, 1529 tests, audit 0 fouten, en in een browser: twee kinderen met een gezaaide week,
tik op de tweede naam wisselt het kind, en het ouderscherm toont de week met de juiste minuten. De
eerste poging leek te falen omdat het testscript de opslag bij elke herlaadbeurt opnieuw zaaide; de
app deed het goed. Niet nagekeken: een echte telefoon.

## 2026-09-30 — Getijdenpoel en Dierenboek voor twee en drie

De derde en vierde eenvoudige vorm, naar het patroon van 2026-09-22: hetzelfde spel met de regels
eruit, gekozen op de leeftijd die de ouder invult, met de grens op één plek (`src/platform/who.ts`).

**Getijdenpoel.** Het hele spel draait om de wissel van regel, en een tweejarige houdt geen regel
vast, laat staan twee. Voor drie en jonger is er dus één regel, kleur, die nooit wisselt; twee
poelen; één dier tegelijk, dat langzaam aankomt en aan de kust blijft wachten in plaats van weg te
drijven. Een verkeerde poel is niet fout: het dier gaat terug het water op en Suri zegt de kleur
nog eens ("Deze is rood."). Geen schelpen, geen reeks, geen sterren, geen munten, geen lijst van
getijden en niets dat wordt opgeslagen. Tien dieren, dan "Nog een keer". Het niveau staat als
`SIMPLE_LEVEL` in het model, zodat de tests het zonder browser kunnen lezen.

**Dierenboek.** Bladeren, foto's, een pagina die wordt voorgelezen en "Verras me" zijn al één
gebaar per stuk. Het enige dat letters vraagt is zoeken met het toetsenbord, en dat is voor drie en
jonger weg. De rest blijft: een tweejarige die op een olifant tikt hoort "olifant", en dat is het
boek.

Beide staan nu op `from: 2` in de catalogus, en de audit kijkt naar allebei ook als tweejarige (34
schermen). Vier van de zesentwintig dingen passen nu bij twee; wat daarna helpt is geen vijfde
vereenvoudiging maar een ding dat voor twee gemaakt is.

Nagekeken: tsc, 1537 tests, audit van Getijdenpoel, Dierenboek en de voorpagina 0 fouten, en in een
browser als tweejarige: tien dieren gesleept, waarvan drie eerst naar de verkeerde poel, einde
"Het tij is gesorteerd" zonder fout of gemist. Niet nagekeken: een echte telefoon.

## 2026-09-30 — Twee verhalen die niet over de wereld gaan maar over de dag: verkeer en het donker

De vijf verhaalreizen tot nu toe beantwoorden een vraag over de wereld: hoe diep is diep, wat zit er
in je buik. De eigenaar vroeg om twee die dichter bij de dag van een kind liggen: verkeer, en een
gevoel. Allebei op de gedeelde `Stage` (`src/story/stage.ts`), als data plus een scène, zoals de
andere; allebei gebouwd door een agent en daarna hier nagekeken, aangesloten en gedreven.

**Suri en de fietstocht** (`verkeer`). Naar oma, in de volgorde van een echte rit: helm en bel
thuis, met de fiets aan de hand naar de stoeprand en links, rechts, links kijken (het kind draait
echt de camera, en de auto komt pas als er gekeken is), het rode fietspad met het blauwe bord,
het zebrapad waar Suri afstapt omdat je dan pas voetganger bent, het stoplicht, en de deur van oma.
Elke stap zegt hardop waarom. De regels zijn nagezocht in het RVV en staan in `docs/claims.md`;
de helm is "een goed idee" en nooit verplicht, want dat is hij in Nederland niet. Er gebeurt niets
engs en niets kan fout: op rood op "ga" tikken levert één zin op ("Nog even wachten. Het is rood.")
en geen fout. Hoe ver je moet draaien om gekeken te hebben en hoe lang het rood minstens duurt zijn
productkeuzes, en de code zegt dat.

**Suri en het donker** (`donker`). Het eerste onderdeel over een gevoel, en daarom het onderdeel
dat het minst beweert. Suri is bang als het licht uitgaat; het kind zit bij hem, zoekt wat de
schaduw maakt (een jas op een stoel) en wat het geluid maakt (de wind bij het raam), ademt drie
keer langzaam mee met een cirkel, en kiest een nachtlampje. Drie besluiten die de toon bepalen:

1. **"Bang zijn mag", nooit "je hoeft niet bang te zijn".** De tweede zin zegt een kind dat het
   gevoel fout is. Een test bewaakt dat hij nergens staat.
2. **Het gevoel eindigt kleiner, niet weg.** Een verhaal dat belooft dat de angst over is, liegt
   tegen een kind dat morgen weer bang is. En er is altijd een volwassene om te roepen: dat is een
   belofte namens de ouder, en de reden dat een ouder dit verhaal eerst zelf een keer speelt.
3. **Ademen is "veel mensen voelen zich daar wat rustiger van", niet meer.** Niets wordt behandeld
   of genezen; de tijden van de cirkel zijn productkeuzes. Regel 3 en 4 in één: dit onderdeel
   verdient als eerste de blik van een pedagoog, en `docs/claims.md` zegt dat.

De schaduw was in de eerste versie te groot en te veel een figuur met opgeheven armen; hij is
kleiner gemaakt. Er is geen monster dat echt blijkt en niets dat tevoorschijn springt.

Nagekeken: tsc, 1573 tests, audit van beide pagina's 0 fouten (36 schermen nu), stem en geluiden
opnieuw gerenderd, en beide verhalen in een browser van begin tot eind gedreven met echte tikken
en vegen. Niet nagekeken: een echte telefoon, en een pedagoog heeft dit niet gezien. Suri van achteren was
eerst een koker met strepen, drie keer zo hoog als breed; sinds 2026-10-02 is hij dezelfde peer als
de gids, twee keer zo hoog als breed, met het hoofd zo breed als de schouders.

## 2026-10-01 — Het Engels krijgt een eigen stem

Ruth spreekt Nederlands en leest Engels, en dat hoor je: de eigenaar vond dat Engels en Ruth
niet samengaan. Besluit: één stem per taal. Het Nederlands blijft Ruth; het Engels is George, een
mannenstem uit het eigen ElevenLabs-account, gekozen na een proef met twee stemmen. Het manifest
en de scripts kennen nu een stem per taal, zodat het Engels later nog een keer kan wisselen zonder
dat het Nederlands opnieuw hoeft. Van de 5773 Engelse regels zijn er op 1 oktober 5431 gerenderd; toen was het maandquotum op. Op 6
oktober zijn de laatste 342 gedaan. De telefoon belt nog
steeds nergens heen (regel 1). Zie `docs/voice.md`.

## 2026-10-02 — Acht spellen tegelijk, elk door een eigen agent

De eigenaar vroeg om meer spellen en koos uit een lijst van acht alles. Ze zijn gekozen op wat de
catalogus mist: voor twee was er nog niets dat voor twee gemaakt is (alles was vereenvoudigd), taal
en muziek hadden elk één ding, en er was weinig waarin een kind zelf iets maakt.

| | voor | vult |
|---|---|---|
| Kiekeboe | 2-5 | het eerste ding dat voor twee gemaakt is: tikken, een dier komt tevoorschijn |
| Vingerverf | 2-6 | maken; kleuren mengen echt (geel over blauw wordt groen) |
| Rijmbos | 4-7 | taal naast Letterbos; alleen hele woorden, nooit klanken |
| Trommelkring | 2-7 | muziek naast Klankhuis; luisteren en nadoen |
| Liedjesmaker | 2-8 | maken; vier dieren, elk een toon, slepen is componeren |
| Knikkerbaan | 5-8 | voorspellen en bijstellen; de Watermolen met zwaartekracht |
| Schaduwspel | 4-8 | ruimtelijk draaien; het broertje van de schaduw in Suri en het donker |
| Postbode Suri | 3-7 | getallen op volgorde, links en rechts, in de straat van de fietstocht |

Elk spel is door een eigen agent gebouwd met één brief (`scratchpad/brief-game.md` in de sessie):
dezelfde structuur als Getijdenpoel, de eenvoudige vorm uit `who.ts`, geen opslagslice zonder
schoonmaker, geen oneindige modus, en een browsercheck voordat er gerapporteerd wordt. Het
aansluiten (catalogus, Vite, voorpagina, audit, geluidslijst, tests, claims) is hier gedaan, niet
door de agents, zodat acht agents niet in dezelfde bestanden schrijven.

De stem kon pas op 6 oktober, toen het ElevenLabs-quotum vernieuwde: 175 Nederlandse en 528
Engelse regels en 55 geluiden zijn toen gerenderd. Tot die dag vielen deze spellen terug op de
telefoonstem.

Nagekeken: tsc, 1687 tests (elk spel heeft een model zonder browser dat getest wordt), audit van
alle acht pagina's plus de vijf eenvoudige vormen, 0 fouten (49 schermen nu), en elk spel door zijn
agent in een browser tot het einde gedreven. Hier zelf bekeken: de voorpagina met de acht kaarten,
en de audit-schermafbeeldingen. Niet nagekeken: een echte telefoon, en de geluiden zijn door niemand
gehoord. Eén bug uit de tests: een gespiegeld rondje in Schaduwspel kon met een theepot al passend
beginnen, omdat een theepot bij bijna elke draai dezelfde schaduw geeft; nu wordt de hele cirkel
afgezocht naar de slechtst passende start.

## 2026-11-04 — Per jaar, Engels voorop, de raket die past, en de weg naar de App Store

De eigenaar kwam terug met vier dingen tegelijk: het verdienmodel wordt €3,99 **per jaar** met de
eerste drie dagen gratis en een kleine keuze om te proberen; de hoofdtaal van het product wordt
Engels (Amerikaans); alles moest nagekeken op speelbaarheid, met als voorbeeld dat de raket uit
onderdelen van allerlei maten bestaat die niet passen als je ze neerzet; en daarna de App Store,
zonder Mac, want die is er niet.

**De prijs.** Een productbesluit van de eigenaar, geen onderzoek. De teksten op het ouderscherm en
in de vragen zeggen nu "per jaar" en "drie dagen gratis", en nog steeds dat het afrekenen niet
gebouwd is. Hoe het in de winkels past (een jaarabonnement met een introductie-aanbieding van drie
dagen, plus een paar dingen die altijd gratis blijven, de koopknop achter de code) staat in
`docs/appstore.md`. Niets is gebouwd dat een kind buitensluit zonder dat er een sleutel is.

**De taal.** De app sprak al twee talen en koos al Engels op een telefoon die niet Nederlands is;
wat ontbrak waren de namen. De catalogus had alleen `title` in het Nederlands, dus een Engelse
voorpagina zei "Opgraving" en "Klankhuis" boven Engelse zinnen, en elf spellen tekenden hun
Nederlandse naam boven een Engels scherm. Nu `title` (Engels) en `titleNl`, zoals `line`/`lineNl`,
en de koppen in de spellen gaan door `T()`. De `lang` van de pagina volgt de app in plaats van het
bestand. In de code blijft het Nederlands eerst geschreven, omdat de stem daarvan vertrekt.

**De raket.** Een onderdeel slepen moest precies in een vak landen. De vinger houdt het midden
vast; bij een tank van vijf rijen of een booster van bijna twee kolommen eindigde de voet een rij
in de stapel of een rij erboven, en het antwoord was "Daar staat al iets" voor een onderdeel dat
daar duidelijk hoorde. Gemeten: van 120 drops vlak bij een kleine raket werden er 47 geweigerd.
Nu zoekt `nearestSpot()` in `design.ts` rond het gekozen vak (één kolom opzij, een paar rijen op
en neer, verder naarmate het onderdeel hoger is) het dichtstbijzijnde vak dat de regels toestaan;
voor een tank of een neus telt opzij zwaarder dan omhoog, voor een vin of een booster niet. De
groene schaduw op het rooster toont dat vak al tijdens het slepen. Na de ingreep: 120 van 120.
Niets wordt geplaatst wat een vastere hand niet ook had kunnen plaatsen; de natuurkunde is niet
veranderd, een brede tank op een smalle blijft een richel die de lucht voelt.

**De App Store.** Geen Mac in het project, dus `.github/workflows/ios.yml` bouwt op een Mac van
GitHub (`macos-26`, met de Xcode 26 die Apple sinds april 2026 eist) en ondertekent met cloud
signing: één App Store Connect API-sleutel, geen certificaat dat van een Mac af moet. Wat de eigenaar
zelf moet doen staat in `docs/appstore.md`. `Info.plist` bevatte nog een AdMob-ID en een
trackingtekst over advertenties uit een sjabloon; verwijderd, want Apple leest die plist en regel 1
ook. De bouwstraat heeft nooit gedraaid: de eerste run is de test.

Nagekeken: tsc; 1696 tests (negen nieuw voor `nearestSpot`); `npm run audit` 0 fouten over 49
schermen x 5 maten vóór de wijzigingen, en opnieuw 0 fouten voor de acht gewijzigde schermen erna;
een speelscript dat op elk van de 38 pagina's tachtig keer willekeurig tikt en sleept, in het
Nederlands en in het Engels: geen uitzondering, geen lege canvas, geen "undefined" in een
gesproken regel; de Engelse voorpagina en de raket met een zwevend onderdeel in een browser
bekeken. Niet nagekeken: een echte telefoon, de iOS-bouwstraat, en drie spellen (Cloudhopper,
Nachtwacht, Planetarium) geven op hun beginscherm geen `buttons` door, zodat het speelscript en
de audit daar alleen de knoppen van de pagina zelf zien; dat is een gat in de audit, niet in het
spel, en het staat open.

## 2026-11-05 — Alles gespeeld zoals een kind, en wat dat opleverde

De eigenaar vroeg of nu alles nagekeken was of alleen de raket, en het eerlijke antwoord was:
alleen de raket. De audit en een tikscript vinden crashes en knoppen op de verkeerde plek, niet
een sleep die geweigerd wordt terwijl een kind duidelijk iets bedoelde. Dus zijn alle zesendertig
dingen plus de voorpagina en het ouderscherm door zes controleurs gespeeld, van beginscherm tot
eindkaart, in het Nederlands en in het Engels en waar het bestaat in de peutervorm, met echte
tikken en vegen van Playwright en een schermafbeelding bij elke bevinding. Daarna heeft per groep
een reparateur de lijst afgewerkt, in zijn eigen bestanden, met een eigen dev-server, zonder git.
De maat voor "onhandig" was de raket: een onderdeel dat niet landt waar je het neerzet.

**Wat er mis was, in soorten.** Vier dingen kwamen in bijna elk spel terug, en die zeggen meer
over het project dan de losse fouten:

1. **Knoppen onder de gids in de hoek.** Opgraving (antwoordknop), Klankhuis (Niveaus en de
   langste klokjesbalk), Marktdag (de appelkist: een kind dat op appels tikte kreeg geen appel),
   Letterbos (de linkse tegel zodra het rek zes tegels heeft, waardoor "zwaan", "fiets" en alle
   zinnetjes niet af te maken waren), Rekenrijk en Klokkijken (de linker antwoordknop, "8:00" te
   zien als ":00"), Vingerverf (de rode pot), Planetarium (het tabblad op een klein scherm). De
   gids is een DOM-knop boven het canvas, en de audit vond deze overlappingen niet, omdat hij op
   die plek alleen checkt wat `buttons` zegt en de helft van de spellen hun rijen tegen de
   onderrand legden. `GUIDE_KEEP` in `src/util/ui.ts` is nu de afspraak: niets drukbaars links
   onder die lijn.
2. **Regel 6 geschonden op precies het moment dat het ertoe doet.** Rekenrijk zei de som niet,
   Klokkijken de vraag niet, Marktdag niet dat je fout belde en niet dat de dag om was, Opgraving
   niet dat een antwoord fout was, Getijdenpoel niet dat de regel wisselde, Stuifzwam niet dat je
   gewonnen had, Het jaar rond niet dat een tegel fout lag, Planetarium zei op elk tabblad de
   puzzelvraag. Allemaal gerepareerd met `say()`; `note` in `debugState()` is overal de laatst
   gesproken regel, zodat een script het kan nalezen.
3. **Dingen die niet landden waar je ze neerzette.** Naast de raket: de Knikkerbaan droeg een
   plank tot vier gaatjes ver weg (nu hoogstens één, zoals `nearestSpot`), de kleine kist in
   Rekenrijk stond bij een tweede getal van drie of meer al tegen de grote en schoof niet,
   Vingerverf dipte niet als de vinger op een pot begon, Postbode schoot bij een flinke veeg vier
   huizen door, de Liedjesmaker zette een dier in de rij als je het net eronder losliet om het
   weg te halen, Nachtwacht liet een verkeerde lijn meetellen tot het aantal klopte.
4. **Engels dat Nederlands bleef.** Het jaar rond zei "Donderdag" in het Engels; Cloudhopper
   schreef "Innsbruck · Oostenrijk" op de Engelse wereldkaart.

Daarnaast één regel-2-schending: Marktdag had een leeglopende ring per klant en een klant die na
veertig seconden wegliep. Een klok in een spel; weg. En drie dingen die de audit blind maakten:
Nachtwacht en Planetarium gaven geen `buttons` door en Nachtwacht had geen peutervorm hoewel de
catalogus "vanaf 3" zegt; beide hersteld. Zodra Planetarium zijn knoppen doorgaf, vond de audit
meteen het tabblad onder de gids op 320x568.

**De verhalen.** In de reuzentand liep de mammoet door terwijl je hem de tand moest geven en nam
de mosasaurus de tand alleen aan bij zijn kop, die buiten beeld lag; nu staan dieren stil zodra ze
gevonden zijn, nemen ze de tand op hun hele lijf aan, en draait de camera naar het dier als je de
tand oppakt. In de fietstocht telde één veeg niet als "kijken" (0,8 rad gevraagd, 0,75 gehaald)
en reed de auto buiten beeld voorbij; nu telt één veeg en volgt de camera de auto. Het zebrapad
wacht nu echt op de tik op Stop, met een hint na vier seconden en nooit een mislukking. In het
donker stond het lampje twee schermbreedtes buiten beeld toen Ruth "Tik op het lampje" zei; de
stoel met de jas staat nu naast het kastje, zodat vlek, jas en lamp samen in beeld passen. "Draai
je om" klopt daardoor minder letterlijk; die regel heeft een opname en is niet veranderd.

**Wat bewust niet gedaan is.** De voorpagina met zesendertig kaarten in één lijst (een ontwerp,
geen fout); de uitleg vooraf van Cloudhopper, die nog tekst is; de tabelgetallen in Verken van
Planetarium; de percelen in het dorp van de Watermolen (stippellijn-ovalen); de Iguanodon-foto
met steigers; de schildpad in het lichtje die achter je begint. Staan hier, zodat ze niet
verdwijnen.

**De stem.** Tientallen nieuwe Nederlandse regels ("Nieuwe regel: sorteer op soort.", "Drie keer
de verkeerde poel.", "Dichterbij. Laat hem los op het dier.", de vragen van Rekenrijk en
Klokkijken) vallen op de telefoonstem tot de eigenaar `npm run voice` draait. `npm run voicecheck`
laat zien welke.

**Over het werken met helpers.** Zeven tegelijk (zes controleurs en een reparateur) hebben het
vijfuursbudget twee keer in een paar uur opgemaakt; elke helper speelt in een browser en bekijkt
schermafbeeldingen, en dat is per uur ongeveer wat een lang gesprek kost. Drie tegelijk was de
maat die het wel volhield. Na elke afgeronde groep is gecommit, met "tussenstand" in de titel waar
het dat was, zodat een herstart van de werkruimte niets kwijtraakte; dat is twee keer nodig
geweest.

Nagekeken: tsc; 1777 tests (81 nieuw); `npm run audit` op de nieuwe bouw 0 fouten over 49
schermen x 5 maten, na één gevonden en herstelde fout in Planetarium; een speelscript dat op elk
van de 38 pagina's tachtig keer willekeurig tikt en sleept, in het Nederlands en in het Engels,
zonder uitzondering, zonder leeg canvas en zonder "undefined" in een gesproken regel; elk
gerepareerd punt door zijn reparateur in een browser nagespeeld op 390x844, de meeste ook op
320x568. Niet nagekeken: een echte telefoon, liggend bij de meeste reparaties, en de geluiden en
stemmen zijn door niemand gehoord.

## 2026-11-05 — De stem opnieuw: v3, Matilda voor het Engels, Ruth blijft voor het Nederlands

De eigenaar wilde de hoogst haalbare kwaliteit, vooral in het Engels, en kreeg luisterproeven in
plaats van een advies: dezelfde regels in de huidige instelling, in hogere bitrate, en met
ElevenLabs' v3. Ruth op v3 vond hij "top"; George overtuigde in geen enkele vorm, en uit negen
andere stemmen koos hij **Matilda** (Amerikaans, alt, rustig). Beide talen op v3; Engels op
64 kbit/s, Nederlands op 32 omdat beide op 64 de stem boven de 200 MB van Google Play zou
brengen; een keuze van de eigenaar met Apple voorop. Hoe en waarom staat in `docs/voice.md`.

Het script wisselt nu opname voor opname in plaats van een hele taal tegelijk: elke rij in het
manifest draagt haar stem en model, en een oude opname blijft spelen tot de nieuwe stem dezelfde
regel heeft gezegd. Dat bleek meteen nodig: één maand Creator-tegoed (121.000) was precies genoeg
voor heel het Engels (6024 regels, Matilda) en 4562 van de 6269 Nederlandse regels. De 1707 die
wachten zijn diernamen uit het Dierenboek, met opzet achteraan gezet; die klinken tot volgende
maand nog als Ruth op v2, nooit als de telefoon. Volgende maand is het één opdracht:
`npm run voice -- render yO6w2xlECAQRFP6pX7Hw --kbps 32`.

De API-sleutel is tijdens dit werk in het gesprek geplakt en moet daarom vervangen worden; dat is
aan de eigenaar gezegd. Hij staat in geen enkel bestand.

Nagekeken: 6024 Engelse en 4562 Nederlandse opnamen, 0 mislukt behalve op het tegoed; elke rij in
`clips.json` gestempeld; de stem is nu 169 MB (65 Nederlands, 104 Engels). Niet nagekeken: niemand
heeft Matilda of Ruth op v3 in de app gehoord, alleen in de proeven.

## 2026-11-08 — De voorpagina in rijen, en de vijf dingen die bleven liggen

De eigenaar vroeg om de vijf punten die de speelcontrole bewust had laten liggen alsnog "tot
professionele uitwerking" te brengen, met de voorpagina voorop.

**De voorpagina.** Zesendertig kaarten in één lijst was 6650 pixels hoog op een telefoon; een
kind dat iets zoekt scrolt langs alles. Nu acht rijen die zijwaarts schuiven, elk één soort ding:
dieren en natuur, muziek en maken, verhalen, ontdekreizen, letters en woorden, tellen en tijd,
bouwen en vormen, ruimte en aarde. De kop van een rij is een knop die de rij hardop benoemt, want
een kind van drie leest hem niet (regel 6). Een halve kaart aan de rechterrand plus een vervaging
die verdwijnt zodra de laatste kaart in beeld is, zeggen dat er meer is zonder iets te verbergen.
De kaarten tonen plaatje, naam, leeftijd en wat het oefent; de langere zin is van de winkel en het
ouderscherm gebleven. In de catalogus heeft elk ding nu een `kind` (spel, ontdekreis, verhaal) en
`shelves()` zet het op precies één rij: verhalen en reizen op hun eigen rij, een spel op de rij
van zijn eerste onderwerp. Daarom staat bij de Watermolen en Cloudhopper techniek nu voorop. De
rijen van de ouder blijven: te oud en ontgroeid staan in een eigen rij, uitgevinkt is weg. De
pagina is 2968 pixels hoog.

**Cloudhopper** zegt zijn uitleg vooraf nu regel voor regel, met een getekend plaatje per regel
en de knop pas na de laatste; een tik ervoor zegt "Nog even luisteren." Suri staat in zijn hoek
op het titelscherm en de uitleg, niet tijdens een dienst, waar de weerkaart van het geselecteerde
toestel staat. `speaks` is nu voor alles waar.

**Planetarium** zegt een rij uit de tabel in Verken als een zin met afgeronde getallen in woorden:
"Een dag op Jupiter duurt bijna tien uur." De afrondstappen (bijna, ruim, ongeveer) zijn een
productbeslissing en staan in `src/games/orbit/words.ts`. Honderdachttien zinnen per taal, die het
stemscript nu ook oogst, omdat ze geen letterlijke tekst in de bron zijn.

**De Watermolen** toont op een onbebouwd perceel het gebouw zelf, gedempt tot het gebouwd is, en
de prijs als een rijtje schoven. **Suri en het donker** zegt bij de jas "Kijk eens naast het
kastje" in plaats van "Draai je om", wat sinds de verplaatsing van de stoel niet meer klopte; bij
het raam, dat echt achter je is, blijft "Draai je om". **Het lichtje**: de schildpad begint net
buiten beeld vóór je en zwemt voorlangs, zoals de mammoet en de potvis.

**De stem.** Alle nieuwe regels (acht rijkoppen, "Nog even luisteren", de planeetzinnen, de twee
regels in het donker) vallen op de telefoonstem tot er weer ElevenLabs-tegoed is (reset
5 december). `render --dry` telt nu 84 nieuwe Nederlandse en 82 Engelse regels, naast de 1707
diernamen die op Ruth v2 wachten.

Nagekeken: tsc; 1807 tests (dertig nieuw: de rijen van de voorpagina, de planeetzinnen, de regel
in het donker); audit van de voorpagina in haar drie vormen plus Cloudhopper, Planetarium,
Watermolen, het donker en het lichtje, 0 fouten over 8 schermen x 5 maten; het speelscript op
dezelfde zes pagina's in beide talen zonder fout (één keer brak het script zelf af doordat een tik
op een kaart de pagina verliet terwijl het las; dat is het script, niet de app); de voorpagina
zelf gedreven op vier maten; elk van de vijf punten door de helper in een browser nagespeeld.
Niet nagekeken: een echte telefoon, en niemand heeft de nieuwe regels gehoord.

## 2026-12-02 — Eén aankoop van €4,99 in plaats van een abonnement

De eigenaar koos, na een vergelijking, voor één aankoop: **€4,99 / $4.99, één keer, alles open,
voor altijd**, met Family Sharing voor het hele gezin. Het besluit van 2026-11-04 (€3,99 per jaar,
drie dagen gratis) vervalt. Zes dingen blijven altijd gratis: Kiekeboe, Vingerverf, Opgraving,
Marktdag, Klokkijken en Suri en de reuzentand, zodat elke leeftijd van twee tot acht er minstens
één heeft (een test houdt dat vast).

**Waarom.** Drie redenen, alle drie van de eigenaar. Het abonnement levert bijna niets op: van
€3,99 per jaar blijft na 21% btw €3,30 over en na de 15% van Apple (het Small Business Program)
zo'n €2,80 per jaar. Ouders van jonge kinderen haken af op abonnementen; dat is een indruk van de
eigenaar, niet gemeten. En eenmalig past bij regel 2: niets dat elk jaar terugkomt, niets om op te
zeggen, niets dat dichtgaat als een betaling mislukt. Van €4,99 blijft op dezelfde manier €3,51
over, één keer.

**Wat er gebouwd is.** Een eigen Capacitor-plug-in, `native/suri-store/`, StoreKit 2 en verder
niets: geen RevenueCat, geen server, Apple controleert en de telefoon leest het (regel 1). Hij is
als npm-pakket gekoppeld (`file:native/suri-store`), zodat `npx cap sync ios` hem zelf in de
Podfile zet en registreert; een proef in een kopie van het project gaf precies `pod 'SuriStore'`
en `SuriStorePlugin` in `packageClassList`. iOS 15 is nu het minimum, want daar begint StoreKit 2.
`src/platform/store.ts` is het enige bestand dat van de aankoop weet; de catalogus heeft een veld
`free` en `open(e)`; het save-object onthoudt de laatst bekende stand (`full`), zodat een gekochte
app zonder internet open is, en de App Store corrigeert hem bij elke start.

Voor het kind: een dicht kaartje blijft op de plank, iets gedempt, met een slotje, en zegt bij een
tik "Deze staat nog dicht. Kies er een zonder slotje." Niets meer: geen prijs, geen knop naar de
winkel, geen "vraag het papa of mama". Een kind dat op een ouder wordt afgestuurd om iets te laten
kopen is precies wat regel 2 verbiedt, en Apple verbiedt het in kinderapps (richtlijn 1.3). Een
dichte pagina die toch direct geopend wordt gaat terug naar de voorpagina, op één plek:
`startClock()`, omdat elke pagina die aanroept. Voor de ouder: op het ouderscherm, achter de code,
een knop met de prijs zoals de App Store hem geeft, in de munt van het land, en *Aankoop
herstellen*.

**In de browser en op Android staat alles open, met opzet.** De webversie is de ontwikkel- en
auditversie, en op Android is er nog geen Google Play Billing; een slot zonder sleutel is erger
dan geen slot. `window.__locked = true` laat de browser zich gedragen als een iPhone zonder
aankoop, voor de audit en voor wie het wil zien.

Nagekeken: tsc; de tests (zestien nieuw: precies zes gratis, elke leeftijd iets gratis, open en
dicht met de debug-haak, de opschoner van `full`); in een browser met `__locked` de voorpagina met
slotjes, een tik op een dicht kaartje (de zin, geen pagina), drie dichte pagina's direct geopend
(terug naar de voorpagina), een gratis pagina direct geopend (blijft), het ouderscherm zonder
koopknop in beide talen; zonder `__locked` alles open; en met een nagebootste plug-in de koopknop
in beide talen, de bedankregel, de voorpagina zonder slotjes erna en een terugbetaling die ze
terugzet. **Niet nagekeken: de Swift is nooit gecompileerd**, want hier is geen Mac; dat gebeurt pas
op GitHub Actions. Ook niet: een echte aankoop in de sandbox, en niemand heeft de nieuwe zin
gehoord (hij valt op de telefoonstem tot `npm run voice` hem opneemt).

## 2026-12-02 — Geen robotstem meer, en alleen de verhalen praten

**Besluit van de eigenaar.** Nergens in de app nog de stem van de telefoon. En voortaan praten
alleen de ontdekreizen en de verhaalreizen; de spellen, de voorpagina en het ouderscherm zijn stil.
Twee redenen, allebei van de eigenaar: een kind moet niet altijd van geluid afhankelijk zijn, en elke
opgenomen zin kost geld bij ElevenLabs. Regel 6 in `CLAUDE.md` is daarop aangepast.

**Wat er gebouwd is.** Eén schakelaar, in `src/platform/voice.ts`: `SPEAKING_PAGES` is de lijst
van de elf pagina's die mogen praten (vier ontdekreizen, zeven verhalen), en `say()` en
`sayRecorded()` doen op elke andere pagina niets, wat een spel ook vraagt. Een test houdt die lijst
gelijk aan de rijen `ontdekreis` en `verhaal` in de catalogus, en het veld `speaks` staat nu alleen
bij die elf aan. De terugval op de telefoonstem is weg uit `voice.ts`, uit Letterbos' eigen
`speech.ts` en uit de radio van Cloudhopper; een test zoekt in heel `src/` naar `speechSynthesis`
en vindt niets. Een zin zonder opname is nu stilte, en `noteMiss()` noteert hem voor
`npm run voicecheck`.

De knop met Suri in de hoek (`src/hub/guidebtn.ts`, in 34 pagina's) zei de laatste zin nog eens.
Op een stille pagina doet hij dat nu in een tekstwolkje naast hem, een paar seconden lang, want een
knop die niets doet is regel 7. Letterbos laat de luidspreker op het plaatje en de knop *Hoor het
woord* weg zolang de pagina stil is, en de ondertitel zegt nu *Kijk naar het plaatje, en bouw het
woord.*

`scripts/voice.mjs` leest alleen nog de bronbestanden die de elf pratende pagina's echt gebruiken
(esbuild zegt welke). Wat er op 5 december nog opgenomen moet worden zakt daarmee van ongeveer 230
Engelse en 1790 Nederlandse regels naar 74 Engelse (4387 tekens) en 18 Nederlandse (530 tekens):
de diernamen, de woorden van Letterbos en de zinnen van het Planetarium horen bij spellen.

**Wat dit nog níét is.** Een stil spel is nog geen spel dat zonder stem te begrijpen is. Alleen
Stroomkring gebruikt de hand die het voordoet (`src/platform/coach.ts`); de andere spellen leunden
op Suri die de opdracht zei. Voor een kind dat nog niet leest moet elk spel één voor één worden
nagelopen en waar nodig een gebaar krijgen in plaats van een zin. Rijmbos is het lastigste: rijmen
is horen. De opnames van spellen die al gemaakt zijn blijven voorlopig in `public/voice/` staan en
gaan dus mee in de app, zonder dat iemand ze hoort; opruimen maakt de app kleiner.

## 2026-12-02 — De Wereldatlas begint in het Engels in Amerika

Een Amerikaans kind begon de Wereldatlas bij de twaalf Nederlandse provincies. Dat is waar een
Nederlands kind staat, en de hele ladder is gebouwd op "begin waar je staat en ga naar buiten".
De Engelse ladder (`LEVELS_EN` in `src/games/atlas/model.ts`) begint nu in de Verenigde Staten:
de staten, de rivieren en de Grote Meren, de steden, de hoofdsteden en de buren, en daarna dezelfde
wereld, Europa en vlaggen als de Nederlandse ladder. Die gedeelde levels zijn dezelfde levels met
hetzelfde id, dus wie van taal wisselt houdt zijn sterren daar.

De vijftig staten komen uit Natural Earth (publiek domein, 1:50m, de variant met de meren eruit),
vereenvoudigd door `scripts/usstates.mjs` en ingecheckt als `usstates.ts`; het bronbestand zelf
gaat niet mee. Alaska en Hawaii staan verkleind linksonder in een gestippeld kader, zoals op elke
Amerikaanse schoolkaart. De kleuren zijn zo gekozen dat buurstaten nooit dezelfde hebben; vier
kleuren bleken genoeg. Washington D.C. is geen staat maar een speld bij de steden. Rhode Island,
Delaware en Connecticut zijn te klein voor een vinger (`MIN_SPAN` 1,6 graad, ongeveer wat Europa
krijgt) en liggen wel op de kaart maar komen nooit in de hand. De rivieren, de Grote Meren en de
twaalf steden zijn met de hand ingetekend vanaf hun echte coördinaten. De buren zijn de vormen die
de wereldkaart al had: de Verenigde Staten, Canada, Mexico en Groenland.

Bij elke staat staat een feit dat een kind in elke encyclopedie kan nakijken. Waar er een getal
in staat is het een naam (de Indianapolis 500) of een jaartal.

**Wat nog niet af is.** De Amerikaanse kaarten hebben geen satellietfoto zoals de Nederlandse en
Europese; ze worden getekend, en de code vraagt ook niet om een foto die er niet is. Een foto
erbij is `scripts/atlasimg.mjs` met een nieuw kader, maar dat is een download van NASA die nog
niet gedaan is. De namen in het oosten staan in de kijkronde dicht op elkaar. De Nederlandse velden
van de Amerikaanse levels bevatten de Engelse tekst; ze worden alleen in het Engels gespeeld.

## 2026-12-02 — Alle stille spellen nagespeeld, en vijf spellen praten weer

**Wat er gedaan is.** Dezelfde middag zijn alle 25 spellen in een browser gespeeld als een kind
dat niet leest, op de jongste leeftijd van elk spel. Twee waren zonder stem te volgen (Kiekeboe,
Schaduwspel), twintig deels, drie niet (Rijmbos, Het jaar rond, Letterbos). Bijna overal ontbrak
hetzelfde: niets liet zien wat de eerste stap was, en het wolkje van Suri lag over de knoppen.

**Besluit van de eigenaar.** Rijmbos mag weer praten, met het Engels als eerste taal; elk spel
waar een stem echt nodig is ook; alles opnemen wat ontbreekt, ook als dat extra tegoed kost; en
het zo breed houden dat een jong kind dat er al aan toe is het ook kan oefenen.

**Welke spellen praten.** `SPEAKING_GAMES` in `src/platform/voice.ts`: Rijmbos (rijmen is horen),
Letterbos (je bouwt het woord dat je hoort), het Dierenboek (de naam van het dier is wat een foto
niet zegt), Het jaar rond (de namen van dagen en maanden zijn het onderwerp) en Klokkijken ("kwart
voor vier" is hoe je een tijd zegt). De lijst blijft met opzet kort: een spel komt erop als geen
plaatje en geen gebaar kan dragen wat het oefent. Het stemscript leest de woorden van Letterbos en
de namen van de dieren weer mee, omdat die als gegevens en niet als zinnen in de bron staan.

**De andere twintig** kregen per spel een hand die de eerste stap één keer voordoet (de coach of
`handCursor`), plaatjes op knoppen die alleen tekst waren, en een zichtbaar teken waar eerst een
zin het werk deed. Het wolkje staat nu boven Suri en gaat weg bij de volgende aanraking of als de
zin verandert. De coach kreeg `played()`, omdat de hulphand in Stroomkring terugkwam terwijl een
kind druk tekende.

## 2026-12-02 — De stem compleet, en zes nieuwe spellen: drie puzzels, een rover, memory en een weegschaal

**De stem.** Na het besluit dat vijf spellen weer praten is alles opgenomen wat de pratende pagina's
zeggen: 1.029 Engelse regels (Matilda) en 2.527 Nederlandse (Ruth), waarvan 1.707 opnieuw zodat het
Nederlands in één stem klinkt. Het tegoed had de eigenaar bijgekocht; de eerste sleutel mocht geen
spraak maken, en Node's fetch sloeg de proxy over tot `NODE_USE_ENV_PROXY=1` (beide staan nu in
`docs/prompt.md`). Daarna gingen de opnames van de twintig stille spellen eruit
(`scripts/voiceprune.mjs`): de stem ging van 198 naar 156 MB, onder de 200 MB die Google Play per
download toestaat.

**Zes nieuwe spellen.** De eigenaar wil uitbreiden met puzzels en andere dingen die iets oefenen,
en zei: niet voorstellen, doen. Gekozen op wat de plank mist: echte puzzels en memory waren er niet, de tegel
Bouwen en vormen had niets voor twee- en driejarigen, en Ruimte en aarde had niets onder de vier.

| | voor | tegel | oefent |
|---|---|---|---|
| Legpuzzel | 2-8 | Bouwen en vormen | een deel in een geheel passen op vorm en plaatje |
| Vormpuzzel | 3-8 | Bouwen en vormen | een vorm zien in een vorm, draaien in gedachten (tangram) |
| Marsrover | 3-8 | Ruimte en aarde | vooruit denken, stappen in volgorde, links en rechts (zoals een bee-bot) |
| Kralenketting | 3-7 | Tellen en tijd | patronen zien en voortzetten |
| Zoek de twee | 2-7 | Dieren en natuur | onthouden waar je iets zag, zien wat bij elkaar hoort (memory) |
| Weegschaal | 3-8 | Tellen en tijd | zwaarder, lichter, even zwaar; tellen en optellen met gewichten |

Alle zes zijn stil (regel 6) en betaald; de zes gratis dingen zijn het besluit van de eigenaar en
zijn niet veranderd. Elk is door een eigen agent gebouwd met één brief, met een model zonder browser
en tests (oplosbaarheid van elk niveau, een eenduidig antwoord), de coach-hand voor de eerste stap,
een eenvoudige vorm voor de jongsten, en een browsercheck. Het aansluiten (catalogus, Vite,
voorpagina, audit, geluidslijst) is hier gedaan. De coach dimde bij een rechthoekig doel alleen
het doel zelf; Marsrover vond het, het is in `coach.ts` hersteld.

**Wat nog niet goed is.** Niemand heeft deze spellen op een telefoon gespeeld of de geluiden
gehoord. Liggend met 24 of meer stukken liggen de stukjes van de Legpuzzel klein tot je ze oppakt.

## 2026-12-03 — Vier spellen terwijl versie 1.0 bij Apple ligt

Terwijl versie 1.0 in de keuring lag, vroeg de eigenaar om door te gaan met nieuwe spellen. Gekozen op
wat de plank nog mist: meer puzzels, ruimtelijk denken en iets bouwen met de handen.

| | voor | tegel | oefent |
|---|---|---|---|
| Schuifpuzzel | 4-8 | Bouwen en vormen | vooruit denken; de taferelen van de Legpuzzel, 2x2 tot 4x4 |
| Spiegelvlinder | 3-8 | Bouwen en vormen | symmetrie, links-rechts en boven-onder |
| Doolhof | 3-8 | Ruimte en aarde | een route vinden van bovenaf; gegenereerde doolhoven, sleutels, pijlen |
| Torenbouwer | 2-8 | Bouwen en vormen | evenwicht: een zwaartepunt boven de steun, een brug, een overhang |

Alle vier zijn stil, betaald, en door een eigen agent gebouwd met dezelfde brief; elk is als losse
commit binnengekomen met een testbestand dat alleen zijn eigen tests had, omdat de andere nog in de
maak waren. Ze gaan mee met de eerste update na de goedkeuring (versie 1.1.0); de build die bij
Apple ligt, verandert niet.

**Hoe een update gaat** (ook voor wie dit later leest): het versienummer staat in `package.json` en
de bouwstraat neemt het over; een update moet hoger zijn dan wat in de winkel staat. De eigenaar
bouwt, maakt in App Store Connect de nieuwe versie aan, kiest de build en stuurt hem in. Wie de
aankoop heeft, krijgt nieuwe spellen er gratis bij.

## 2026-12-04 — In elke soort iets gratis, en wat er dicht is laten zien aan de ouder

**Besluit van de eigenaar:** in elke soort op de plank moet een spel gratis zijn, en mensen moeten
uitgelokt worden om alles te kopen. Vier soorten hadden niets gratis; nu wel: De grote reis
(Ontdekreizen), Rijmbos (Letters en woorden), Torenbouwer (Bouwen en vormen) en Doolhof (Ruimte en
aarde). Daarmee zijn er tien gratis; een test houdt elke soort aan minstens één.

**Hoe het uitlokken gebeurt:** niet via het kind. Een kind krijgt nooit een prijs te zien of de
vraag om iets te kopen (regel 2, en Apple's richtlijn 1.3 voor kinderapps). Op het ouderscherm,
achter de code, staat boven de koopknop nu hoeveel er nog dicht is en hoe het allemaal heet, zodat
een ouder ziet wat de aankoop opent. Geen aftelling, geen korting, geen urgentie.

**Het geluid in TestFlight.** De eigenaar hoorde in build 109 niets, ook na de reparatie van
AVAudioSession. De geluidsmotor wordt nu in dezelfde tik hervat en speelt meteen een stil monster
af, wat WebKit op een iPhone soms vraagt voordat het de uitvoer opent; ook pointerup ontgrendelt nu.
Op het ouderscherm staat een knop *Geluid testen* die drie tonen en een opgenomen zin afspeelt en
eronder zegt wat de motor doet, zodat een volgend verslag de oorzaak noemt en niet alleen "stil".
Of dit het oplost, blijkt pas op de iPhone.

**De stem bleef stil, en het ouderscherm zei waarom.** In het logboek onder *Geluid testen* stond
bij elke zin van Suri "could not load or decode", terwijl de motor draaide en de lijst met opnames
geladen was. Een opname die de motor niet aanneemt, gaat nu alsnog via een `<audio>`-element, dat
op een iPhone anders decodeert; het logboek noemt voortaan de stap die faalde (ophalen, aantal
bytes of de decodeerfout). Op 4 december bevestigde de eigenaar in TestFlight dat Suri weer vertelt. Waarom de motor de bestanden weigerde, is niet uitgezocht; het logboek onder *Geluid testen* noemt het als iemand het wil weten.

## 2026-12-04 — Drie nieuwe spellen: Stippen verbinden, Opruimen, Patroontrein

| Spel | Leeftijd | Gebieden | Wat het oefent |
|---|---|---|---|
| Stippen verbinden | 3-7 | rekenen, vormen | in volgorde tellen tot vijf, tien en twintig; cijfers herkennen |
| Opruimen | 2-6 | vormen, spel | sorteren op kleur, vorm, soort en grootte |
| Patroontrein | 3-7 | rekenen, vormen | een herhalend patroon zien en afmaken |

Ze zijn stil, betaald, en net als de vorige vier elk door een eigen agent gebouwd; het aansluiten
(catalogus, bundel, hub, audit, tests) is daarna één voor één gedaan. De ladders en de lengte van
een rondje zijn productkeuzes, geen onderzoek. De hint van de coach bij een sleepbeweging zet zijn
regel nu het verst van beide uiteinden, omdat die bij Opruimen over de dozen viel. Ze gaan mee met
versie 1.1.0.

**Inzending opnieuw, met build 111.** Op 4 december zette Apple versie 1.0 op "Rejected" (2.1.0)
omdat het voor de Kids-categorie antwoord wilde op richtlijn 1.3: analytics, advertenties, delen
met derden, andere gegevens. Het antwoord: geen van alle; wat de app onthoudt staat op het toestel,
en de enige verzoeken naar buiten zijn foto's van Wikimedia Commons en StoreKit, met kopen alleen
achter het ouderslot. Bij het opnieuw insturen is build 108 vervangen door 111, waarin Suri weer
vertelt. De aankoop "Suri compleet" zit in dezelfde inzending. De drie spellen van 4 december zitten
niet in 111 en gaan mee met 1.1.0.

## 2026-12-22 — Kijken in het Engels, en verder dan het eerste scherm

De schermcontrole opende elke pagina in het Nederlands en keek één keer, naar het eerste scherm. De
hoofdmarkt is Engels en een spel speel je niet op zijn eerste scherm. De controle kan nu ook Engels
(`--lang=en`), tikt op elke pagina een paar knoppen aan (`--play`) en ziet tekst die afgekapt,
platgedrukt of onder een hoekknop geschreven is. Wat dat meteen vond, en wat eraan gedaan is:

- **Platgedrukte zinnen.** `fillText` met een maximumbreedte perst letters samen; op een scherm van
  320 punten tot op de helft. `fitText` in `src/render/look.ts` maakt de tekst iets kleiner of breekt
  hem in tweeën. De regel van de coach, die elk nieuw spel gebruikt, hoort daarbij.
- **De iPad.** Zeven niveauschermen telden hun kolommen in pixels terwijl de kaarten met het scherm
  meegroeien, dus een iPad kreeg vier kolommen dubbel grote kaarten met onleesbare namen.
- **Knoppen onder knoppen.** In de Wereldatlas viel de omlijnknop op een kleine iPhone onder de
  terugknop, op de markt hing het telbord onder de knop Dagen, en in Klankhuis lag een vakje van de
  liedjesmaker onder Suri.
- **Engels dat geen Amerikaans was.** "Which country has this capital?" bij de staten, "The Plough"
  (nu The Big Dipper), "Two colours", en in het Engelse Dierenboek de Nederlandse naam onder elk
  dier. Een test houdt de spelling voortaan vast.

**De Wereldatlas op een telefoon rechtop.** De kaart van Amerika was een strook van 210 punten hoog.
Een hoog scherm toont nu een deel ervan op ruim dubbele grootte, met de hele kaart klein erboven en
een kader om het deel dat je ziet; de landen van de wereld ook. De kaart staat op een paar vaste
standen die elkaar overlappen, nooit gecentreerd op het antwoord, want dan wijst de kaart het aan.
Dat hij wel de goede helft kiest is een hint, en die is een productkeuze: een staat die je niet kunt
raken oefent niets. De werelddelen en oceanen blijven heel; die zijn de hele aarde.

Dit zit niet in build 114, die bij Apple ligt, en gaat mee met de eerste update.

## 2026-12-23 — Afgewezen omdat de app crashte bij het openen

Apple opende build 114 op een iPad Air met iPadOS 27.3 en de app stopte meteen (richtlijn 2.1(a)). De
crashlogboeken van Apple zijn niet bekeken; de oorzaak volgt uit Apple's eigen technote TN3187: een
app die met de SDK van iOS 27 is gebouwd en zijn venster nog op de app delegate heeft, start niet
meer. Build 114 was de eerste met Xcode 27 en had geen scene.

**Gekozen:** de scene zelf toevoegen en op Capacitor 7 blijven. Capacitor kan het vanaf 8.5 zelf, maar
een sprong van een hoofdversie midden in een keuring raakt meer dan deze ene fout.

**Waarom niemand het zag:** alle controles draaien in een browser, en die kent de app om de pagina heen
niet. De bouwstraat start de app voortaan in een iPad- en een iPhone-simulator met iOS 27 en uploadt
niets als hij stopt. De beelden daarvan hangen als `suri-launch-…` aan de run. En een build gaat pas
naar Apple als iemand precies die build op een echt toestel heeft geopend.

**Dezelfde dag, voor de Duo.** De winkelpagina krijgt eigen beelden voor de iPhone Duo. Daarbij bleek dat
het binnenscherm 669 × 951 punten is en niet 626 × 890, de maat waarop de audit en `npm run fold` tot nu
toe keken: iOS tekent het op 2007 × 2853 en verkleint dat naar het paneel. Beide zijn aangepast. Op de
beelden was ook te zien dat in Kiekeboe een dier half achter het tekstvak uit de wolk kwam, op elk scherm
dat staand en niet lang is (de Duo, een iPad, een iPhone SE). Die schermen hebben nu een eigen indeling.

## 2026-12-23 — De eerste keer openen: Suri eerst, en dan pas de plank

De eigenaar koos voor een nieuwe start van de app. De belofte die Suri anders maakt dan de rest is dat
hij vanzelf stopt, zonder aftellen. Die belofte werkte bij bijna niemand: de klok doet niets voordat een
ouder een kind heeft ingevuld, en dat kon alleen achter een knop, een nieuwe code en nog een knop.

**Gekozen:** drie korte schermen, één keer. Suri vraagt de leeftijd, dan hoelang een dag duurt terwijl hij
slaapt (zo ziet de ouder hoe het afloopt), en dan is er één ding om te spelen in plaats van een plank vol.
Overslaan kan, en dan wordt er niet nog eens om gevraagd.

**Geen naam.** Die is nergens voor nodig. Wie er een wil, geeft hem op het ouderscherm.

**"Geen limiet" is een echte keuze.** Wie zijn leeftijd invult zou anders ongevraagd een limiet krijgen. Het
staat als eigen waarde bij het kind (`unlimited`) en niet als een heel groot getal, en het ouderscherm
heeft er een vinkje voor. Zonder limiet zegt het ouderscherm dat Suri niet vanzelf gaat slapen.

**De tijden.** De middelste knop is het getal uit `session.ts`: tot en met zes het advies van het NJi,
daarboven ons eigen getal, en dat staat er ook bij. De twee knoppen ernaast zijn een productkeuze.

**Het eerste ding is een gok.** Kiekeboe voor twee en drie, Opgraving voor vier en vijf, de Reuzentand
vanaf zes. Alle drie gratis en passend bij de leeftijd. Of het de beste eerste indruk is weten we pas als
kinderen ermee gespeeld hebben.

**Op de plank** staat Suri nu zelf bovenaan, bewegend, in plaats van het icoon. De tegel Verhalen toont de
Reuzentand, die gratis is, in plaats van een hengelaarsvis met tanden.

## 2026-12-23 — Suri en het donker opnieuw getekend: zijn gezicht dichtbij

De eigenaar liet een populair verhalenkanaal zien en koos daaruit de manier van tekenen, om die eerst op dit
ene verhaal te proberen. Overgenomen is het vakwerk: gezichten van dichtbij, wenkbrauwen die iets zeggen,
diepte en licht. Geen figuur, geen achtergrond en geen kleur komt van dat kanaal.

**De camera gaat naar zijn gezicht.** Het verhaal gaat over een gevoel, en Suri was op een telefoon een
kopje van een paar millimeter. Als een zin over hem gaat staat de camera nu dichtbij; als het kind iets
moet zoeken of aanwijzen staat hij weer op de hele kamer, en hij beweegt niet terwijl er gezocht wordt.
Waar hij terugkomt staat bij het script (`ABOUT_HIM`), en een test houdt die plek bij de juiste zin.

**Zijn mond beweegt alleen op zijn eigen zinnen.** Dat zijn er drie (`HIS_WORDS`). De rest zegt de
verteller, en een Suri die meepraat met een zin over zichzelf klopt niet.

**De strakke buik is een knoop van licht** die per hoofdstuk losser wordt en aan het eind nog flauw te zien
is. Kleiner, niet weg: hetzelfde besluit als in het script, nu ook in beeld.

**De schaduw is even groot gebleven** en staat nu achter het bed op de vloer in plaats van hoog op de muur.
Als het kind weet dat het de jas is, wordt hij lichter en blijft hij hangen als gewone schaduw. De kamer
kreeg wat er in een kinderkamer hoort: maanlicht door het raam, behang, een lappendeken, een konijn.

Tekst en stem zijn niet veranderd. Wat we niet weten: of een bang kind een gezicht zo dichtbij fijn vindt of
juist te veel. Dat hoort bij de lijst voor de pedagoog en bij de eerste kinderen die meekijken.

Tegelijk stond in het Schaduwspel op een liggende telefoon één Nederlandse zin platgedrukt; die wordt nu
kleiner gezet in plaats van samengeperst.

## 2026-12-23 — Een proefverhaal: Noach en de ark

De eigenaar wil een verhaal uit de Bijbel proberen, in dezelfde rijkere tekenstijl als Suri en het donker.
Er is niets besloten over wat er daarna mee gebeurt.

**Het hoort niet bij Suri.** Suri is van elk gezin en komt er niet in voor, en het verhaal staat niet op de
plank en niet in de catalogus. De pagina wordt alleen op het web gebouwd (`TRIALS` in `vite.config.ts`, op Vercel);
de build voor de telefoons heeft de pagina niet en haalt ook de opnames eruit, als die er zijn. Een test houdt dat
zo. Er is geen knop naar huis en geen meerkat in de hoek; op die plek zit een duif die de zin nog eens zegt.

**Het zegt waar het vandaan komt.** De eerste zin is dat het een verhaal uit de Bijbel is. Zo kan een ouder
kiezen, en zo beweert het niets als feit.

**Wat er niet in zit.** Dat iedereen buiten de ark sterft. Voor een kind van vier is dat te veel, en een verhaal
dat zegt dat iedereen veilig was zou onwaar zijn. Dus zegt het wie er in de ark is en dat het daar droog is.

**God wordt niet getekend.** Er is licht in de lucht en Noach kijkt omhoog. Voor een deel van de gezinnen die dit
verhaal vertellen is een afbeelding een bezwaar, en niemand mist hem in het beeld.

**Zes plaatjes in plaats van een wereld om in rond te kijken.** Elk hoofdstuk vraagt één gebaar: tikken om te
groeten en te bouwen, kiezen wie bij wie hoort, aaien, omhoog vegen, een boog trekken. Niets kan mis: het verkeerde dier
schudt zijn kop en blijft staan. Zes tikken voor de ark en drie aaien per dier zijn productkeuzes.

**De stem.** De zinnen staan als tekst in beeld tot ze zijn opgenomen: `npm run voice -- render <stem> --trial`
neemt alleen dit verhaal op, ongeveer 2200 tekens per taal.

Niet nagekeken: door niemand die dit verhaal kent van het vertellen, en door geen kind.
