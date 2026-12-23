# Een iOS-app naar de App Store zonder Mac

Het draaiboek dat Suri in november en december 2026 heeft opgeleverd, voor de volgende app. Alles
hieronder is zo gedaan en gezien, of komt van Apple zelf; waar het een keuze van ons is, staat dat
erbij. Een nieuwe app volgt dit van boven naar beneden.

## Wat Xcode is, en wat wij ervan gebruiken

Xcode is Apple's enige gereedschap om een app te bouwen, te ondertekenen en in te sturen, en het
draait alleen op een Mac. De huidige versie is Xcode 27 (developer.apple.com/xcode, gelezen
2026-12-07). Wat Apple erin aanprijst, en wat dat voor ons betekent:

| In Xcode 27 | Voor ons, zonder Mac |
|---|---|
| Coding agents (ook Anthropic's) en MCP in Xcode | niet nodig; het werk gebeurt in de repository |
| Previews en Device Hub (simulators) | niet beschikbaar; wij testen in een browser (audit) en op de iPhone via TestFlight |
| Swift Testing en XCTest | niet gebruikt; onze logica is TypeScript met `npm test` |
| Instruments (prestaties) en de debugger | niet beschikbaar; prestaties alleen te zien op een echte iPhone |
| Xcode Cloud | vraagt één keer een Mac om in te stellen, dus niet voor ons |
| Lokalisatie via catalogi | niet gebruikt; onze teksten staan als `T(en, nl)` in de code |

Wat wél telt, is de versie waarmee gebouwd wordt, want Apple weigert anders de upload:

- **Sinds 28 april 2026**: alles moet gebouwd zijn met Xcode 26 en de iOS 26-SDK.
- **Vanaf april 2027**: Xcode 27 en de iOS 27-SDK, en minimaal iOS 15 als doel. Apple waarschuwde
  hier al voor bij build 106 (mails ITMS-90725 en ITMS-90068, 2026-12-02). Suri's minimum staat sinds
  de aankoop op iOS 15. De bouwstraat staat sinds 2026-12-07 op Xcode 27 (de runner `xcode-27`);
  de eerste run daarop moet nog laten zien dat hij bouwt.
- **De iPhone Duo** (oktober 2026, opvouwbaar): een app die met Xcode 26 is gebouwd loopt daar niet
  door onder de statusbalk en de camera. Nog een reden voor Xcode 27.

## De route: GitHub huurt de Mac

`.github/workflows/ios.yml` is het sjabloon. Hij draait op `xcode-27` van GitHub (tot 2026-12-07 `macos-26`). Dat kost niets
zolang de repository openbaar is. Hij doet het volgende:

1. de webbouw en de tests;
2. `npx cap sync ios`;
3. een **ongetekend** archief;
4. een export die ondertekent met **cloud signing** (alleen een App Store Connect API-sleutel,
   geen certificaat van een Mac);
5. de upload naar App Store Connect.

De eigenaar start hem met *Run workflow*. Een Claude-sessie mag dat niet zelf, en mag ook geen
versielabel pushen.

## Van niets naar TestFlight, in deze volgorde

1. **Apple Developer Program**: $99 per jaar, via de app Apple Developer op een iPhone, tot 48 uur.
2. **API-toegang aanvragen** als Account Holder (App Store Connect → Users and Access →
   Integrations → Request Access). Apple keurt dat apart goed; doe het meteen.
3. **API-sleutel** met rol **Admin** (cloud signing maakt certificaten aan). Het `.p8`-bestand kan
   maar één keer gedownload worden.
4. **Vier geheimen in GitHub**:
   - `APPLE_API_KEY_BASE64`: de inhoud van het `.p8`-bestand, mét de regels `-----BEGIN PRIVATE
     KEY-----` en `-----END PRIVATE KEY-----`;
   - `APPLE_API_KEY_ID`;
   - `APPLE_API_ISSUER_ID`;
   - `APPLE_TEAM_ID`.
5. **De app aanmaken** in App Store Connect:
   - Bundle ID uit de lijst;
   - eerste taal English (U.S.) voor de Amerikaanse markt;
   - SKU;
   - Full Access.
   De naam is een zoekwoord. Suri werd *Suri: Kids Games & Stories*, omdat op het merk alleen
   niemand zoekt. "Kids" mag alleen in de Kinderen-categorie.
6. **Info.plist** schoon en compleet:
   - geen advertentie-ID of trackingtekst uit een sjabloon;
   - `ITSAppUsesNonExemptEncryption` op `false` (alleen https), anders blokkeert elke build op
     *Missing Compliance*;
   - `arm64` in plaats van `armv7`.
7. **Bouwen**, en dan in TestFlight een interne testgroep met *Automatic Distribution*.

## Voor er iets verkocht wordt

- **Digital Services Act**: wie in de EU verkoopt, is *trader*. Het adres, telefoonnummer en
  e-mailadres worden openbaar op de winkelpagina. Gebruik zakelijke gegevens.
- **Paid Apps Agreement**, met bank- en belastinggegevens. Zolang die niet *Active* is, bestaat
  een aankoop niet voor de app, ook niet voor de keurder.
- **Small Business Program**: 15% in plaats van 30%. Dit moet je apart aanvragen.
- **De eerste aankoop** (non-consumable) moet samen met een app-versie ter keuring.
- **Kinderen-categorie** (richtlijn 1.3):
  - geen analytics of reclame van derden;
  - aankopen en links naar buiten alleen achter een ouderpoort;
  - geen tekst die een kind aanzet om te kopen;
  - geen RevenueCat of vergelijkbare diensten: StoreKit 2 alleen, op het toestel.
  Wat Apple bij Suri over 1.3 vroeg en hoe dat is opgelost, staat in `docs/decisions.md`.
- **Leeftijdsband** (*Made for Kids*): kan na goedkeuring niet meer terug.

## Opnieuw indienen na een afwijzing

De workflow **App Store submit** (`.github/workflows/asc-submit.yml`, `scripts/asc-submit.mjs`) doet het
met dezelfde sleutel als de bouwstraat: hij kiest de build, schrijft de uitleg in de notitie voor de
keurder, zet de beelden uit `docs/store/appstore/` op de winkelpagina (alleen voor talen die daar bestaan) en dient de afgewezen inzending
opnieuw in. Hij kijkt eerst of alles klopt en stopt anders zonder iets te veranderen; met *Really submit*
uit kijkt hij alleen. Antwoorden op het bericht van de keurder kan Apple's API niet. De uitleg van de
crash staat vast in het script: pas `NOTE` aan voor een volgende afwijzing.

## Fouten die we tegenkwamen, met de oplossing

| Melding | Oorzaak | Oplossing |
|---|---|---|
| `Invalid authentication key credential ... keyPathInvalid` | het geplakte `.p8`-bestand was verminkt (Windows-regeleindes, of zonder kop en voet) | de bouwstraat bouwt de sleutel opnieuw op en controleert hem met openssl; plak het hele bestand |
| `Your team has no devices from which to generate a provisioning profile` | een getekend archief vraagt eerst een ontwikkelprofiel, en dat kan alleen met een geregistreerde iPhone | archief ongetekend (`CODE_SIGNING_ALLOWED=NO`), tekenen bij de export met `method app-store-connect` |
| `exportArchive Error Downloading App Information` | er bestaat nog geen app in App Store Connect voor die Bundle ID | de app aanmaken (stap 5) |
| Bundle ID "is not available" bij registreren | cloud signing had hem al aangemaakt ("XC …") | overslaan, hij staat al in de lijst |
| `The job was not acquired by Runner ... after multiple attempts` | GitHub had geen vrije Mac | opnieuw starten |
| Geen stem op de iPhone, wel in de browser | met de schakelaar op stil dempt iOS Web Audio | `AVAudioSession` op `.playback` in `AppDelegate.swift`, plus `navigator.audioSession.type = 'playback'` in de pagina |
| Afgewezen: *crashed on launch* (2.1(a)), build 114 | gebouwd met Xcode 27 zonder scene; iOS 27 stopt zo'n app (TN3187) | `UIApplicationSceneManifest` in `Info.plist` en een `SceneDelegate`; de bouwstraat start de app nu eerst in een simulator |
| "App niet beschikbaar in jouw land" in de App Store | de app is nog niet goedgekeurd | wachten; de keuring duurde bij Suri dagen, niet uren |

## Een nieuwe app, kort

- Kopieer `ios.yml`, de manier waarop de geheimen gelezen worden, en `native/suri-store` (de
  aankoop met StoreKit 2).
- Kies het app-ID één keer en goed: het staat na de eerste upload voor altijd vast.
- Doe stap 1 tot 3 en de overeenkomsten op de eerste dag, want daar wacht je op Apple.
- Bouw en test op TestFlight vanaf de eerste week, niet aan het eind. Elke fout in de tabel kwam
  pas aan het licht bij een echte bouw.
