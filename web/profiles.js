// Aircraft profiles. One line each:
//   name | kind | features | title pattern | ICAO type codes
//
// The first line whose pattern matches the aircraft's title wins; if none
// does, the type code the aircraft reports to air traffic control is tried.
// Titles are lower-cased and everything except letters and digits becomes a
// space before matching. Add your own aircraft by adding a line.
//
// kind: piston turboprop jet airliner heli glider evtol balloon airship
// features: a autothrottle    b Airbus managed modes   c cowl flaps
//           f water or retardant drops   h tail hook and folding wings
//           m mixture   o tow release   p propeller lever   r reverse thrust
//           t tail wheel   u auxiliary power unit   w water rudder
//           x no autopilot
const PROFILES = `
Airbus Beluga XL|airliner|abru|beluga|A337
Airbus A310-300|airliner|aru|\\ba ?310|A310
Airbus A320neo|airliner|abru|\\ba ?320|A20N A320
Airbus A321LR|airliner|abru|\\ba ?321|A21N A321
Airbus A330-200|airliner|abru|\\ba ?330 ?200|A332
Airbus A330-300|airliner|abru|\\ba ?330|A333
Airbus A400M Atlas|airliner|abru|\\ba ?400 ?m|A400
Boeing 737 MAX 8|airliner|aru|737(?! ?[1-9]00)|B38M
Boeing 747-400 Global Supertanker|airliner|arfu|supertanker|
Boeing 747-400 LCF Dreamlifter|airliner|aru|dreamlifter|747 ?(400 ?)?lcf|BLCF
Boeing 747-8 Intercontinental|airliner|aru|747|B748 B744
Boeing 787-10 Dreamliner|airliner|aru|787|B78X
Boeing C-17 Globemaster III|airliner|aru|\\bc ?17a?\\b|globemaster|C17
Antonov An-225 Mriya|airliner|aru|\\ban ?225|mriya|A225
Saab 340B|airliner|rpu|saab ?340|\\bsf ?340|SF34
ATR 42 and 72|airliner|rpu|\\batr ?(42|72)|AT76 AT46 AT45 AT75
Douglas DC-3|piston|cmpt|\\bdc ?3|DC3
Junkers Ju 52|piston|mt|\\bju ?52|junkers ?ju|JU52
Ford Tri-Motor|piston|mtx|tri ?motor|
Beechcraft Model 18|piston|cmpt|beech(craft)?( model)? ?18\\b|twin beech|\\bd18s?\\b|BE18
Beechcraft Model 17 Staggerwing|piston|cmptx|stagger ?wing|BE17
Latecoere 631|piston|cmpwx|latecoere|late ?631|
Dornier Do J Wal|piston|mwx|do ?j\\b|\\bwal\\b|
Savoia-Marchetti S.55|piston|mwx|savoia|\\bs ?55x?\\b|
Fokker F.VII|piston|mtx|fokker ?f ?(vii|7)|
Dornier Do 31|jet|x|do ?31\\b|
Antonov An-2|piston|cmpt|\\ban ?2\\b|AN2
Cessna Citation CJ4|jet|r|\\bcj ?4|citation cj|525c|C25C
Cessna Citation Longitude|jet|aru|longitude|C700
Learjet 35A|jet|r|lear ?(jet)?|LJ35
Pilatus PC-24|jet|r|\\bpc ?24|PC24
Cirrus Vision SF50|jet|a|\\bsf ?50|vision ?jet|cirrus vision|SF50
Beechcraft King Air 350i|turboprop|apr|king ?air ?(b)?350|\\bb350|B350
Beechcraft King Air C90 GTX|turboprop|pr|\\bc ?90|BE9L
Daher TBM 930|turboprop|apr|\\btbm|TBM9
Pilatus PC-12 NGX|turboprop|ar|\\bpc ?12|PC12
Pilatus PC-6 Porter|turboprop|prt|\\bpc ?6|turbo ?porter|PC6T
Cessna 208B Grand Caravan EX|turboprop|pr|\\bc?(essna)? ?208|grand ?caravan|C208
Cessna 408 SkyCourier|turboprop|pr|\\bc?(essna)? ?408|sky ?courier|C408
De Havilland Canada DHC-6 Twin Otter|turboprop|pr|twin ?otter|dhc ?6|DHC6
De Havilland Canada CL-415|turboprop|fprx|\\bcl ?415|CL4T
De Havilland Canada DHC-2 Beaver|piston|mptwx|beaver|dhc ?2\\b|DHC2
Dornier Seastar|turboprop|prw|sea ?star|DO24
Air Tractor AT-802|turboprop|fprtx|\\bat ?802|air ?tractor|AT8T
Wilga Draco X|turboprop|prtx|draco|
Grumman Albatross|piston|cmpw|albatross|\\bhu ?16|\\bg ?111|U16
Grumman G-21 Goose|piston|cmptwx|goose|\\bg ?21|G21
Hughes H-4 Hercules|piston|mpwx|\\bh ?4\\b|spruce|hercules|
ICON A5|piston|wx|\\bicon\\b|\\ba5\\b|ICA5
Cessna 152 Aerobat|piston|mx|aerobat|
Cessna 152|piston|mx|\\bc?(essna)? ?152|C152
Cessna 172 Skyhawk|piston|m|\\bc? ?172|skyhawk|C172
Cessna 185 Skywagon|piston|cmptx|\\bc? ?185|skywagon|C185
Cessna 188 AGtruck|piston|mptx|\\bc? ?188|ag ?truck|C188
Cessna 400 Corvalis TT|piston|mp|corvalis|\\bttx\\b|\\bc? ?400\\b|COL4
Cessna 404 Titan|piston|cmp|\\bc? ?404|titan|C404
Beechcraft Baron G58|piston|cmp|baron|\\bg ?58|BE58
Beechcraft Bonanza G36|piston|cmp|bonanza|\\bg ?36|BE36
Cirrus SR22|piston|m|\\bsr ?22|SR22 S22T
Diamond DA40 TDI|piston||\\bda ?40.*tdi|
Diamond DA40 NG|piston||\\bda ?40|DA40
Diamond DA62|piston||\\bda ?62|DA62
Diamond DV20 Katana|piston|px|\\bdv ?20|katana|DV20
Tecnam P2006T|piston|cp|p ?2006|P06T
Robin DR400|piston|mx|\\bdr ?400|DR40
Robin Cap 10|piston|mptx|\\bcap ?10|CP10
JMB VL-3|piston|p|\\bvl ?3|VL3
Flight Design CTSL|piston||\\bct ?(sl|ls)|flight ?design|CTSL
Pipistrel Virus SW 121|piston|px|virus|\\bsw ?121|PIVI
Pipistrel Taurus M|glider|mox|taurus|PITA
CubCrafters NXCub|piston|mp|nx ?cub|
CubCrafters XCub|piston|mptx|x ?cub|CC19
Zlin Savage Norden|piston|tx|norden|
Zlin Savage Shock Ultra|piston|tx|shock ?ultra|
Zlin Savage Cub|piston|tx|savage|SAVG
Aviat Pitts S-1S|piston|mtx|pitts.*s ?1|\\bs ?1s\\b|PTS1
Aviat Pitts S-2S|piston|mptx|pitts|\\bs ?2s\\b|PTS2
Aviat Husky|piston|mptx|husky|HUSK
Extra 330LT|piston|mptx|extra|\\be? ?330 ?lt|E300
Zivko Edge 540|piston|mptx|edge ?540|\\bedge\\b|
Edgley Optica|piston|mx|optica|
North American P-51D Mustang|piston|cmptx|p ?51|mustang|P51
North American T-6 Texan|piston|cmptx|\\bt ?6|texan|T6
Aero Vodochody L-39 Albatros|jet|x|\\bl ?39|L39
Aero Vertigo|jet|x|vertigo|
Boeing F/A-18E Super Hornet|jet|ahu|f ?a? ?18|hornet|F18S F18
Fairchild A-10C Thunderbolt II|jet|u|\\ba ?10c?\\b|warthog|thunderbolt|A10
Curtiss JN-4 Jenny|piston|tx|\\bjn ?4|jenny|
Ryan NYP Spirit of St. Louis|piston|mtx|spirit of|ryan ?nyp|\\bnyp\\b|
Wright Flyer|piston|x|wright|
Airbus Helicopters H125|heli|x|\\bh ?125|AS50
Airbus Helicopters H135 and EC135|heli||\\bec ?135|\\bh ?135|EC35
Airbus Helicopters H225|heli||\\bh ?225|EC25
Bell 407|heli||\\b(bell )?407|B407
Bell 47J Ranger|heli|mx|bell ?47|47 ?j|B47J
Boeing CH-47D Chinook|heli|u|\\bch ?47|chinook|H47
Erickson S-64F Aircrane|heli|fux|\\bs ?64|air ?crane|S64
Guimbal Cabri G2|heli|mx|cabri|G2CA
Robinson R66|heli||\\br ?66|R66
Westland Scout and Wasp|heli|x|westland|scout|\\bwasp|
Magni M-24 Orion|piston|x|magni|\\bm ?24|M24
DG Flugzeugbau DG-1001E neo|glider|ox|\\bdg ?1001|DG1T
DG Flugzeugbau LS8-18|glider|ox|\\bls ?8|LS8
Stemme S12-G|glider|px|stemme|S12
Archer Midnight|evtol|x|archer|midnight|
Joby S4|evtol|x|joby|
Jetson One|evtol|x|jetson|
Volocopter VoloCity|evtol|x|volo|
Powrachute Sky Rascal|piston|x|powrachute|rascal|
Hot air balloon|balloon|x|balloon|fly ?doo|BALL
Airship|airship|x|airship|sky ?ship|blimp|zeppelin|goodyear|SHIP
`.trim().split('\n').map(l => {
  // The pattern itself may contain "|", so take fields from both ends.
  const f = l.split('|');
  return { name: f[0], kind: f[1], f: f[2], re: new RegExp(f.slice(3, -1).join('|')), icao: f.at(-1).split(' ').filter(Boolean) };
});

function findProfile(title, atc, override) {
  const byName = PROFILES.find(p => p.name === override);
  if (byName) return byName;
  const clean = s => ' ' + (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const t = clean(title);
  const byTitle = PROFILES.find(p => p.re.test(t));
  if (byTitle) return byTitle;
  const codes = clean(atc).toUpperCase().split(' ');
  return PROFILES.find(p => p.icao.some(c => codes.includes(c))) || null;
}

// For aircraft without a profile: work out the layout from what the aircraft
// says about itself.
function basicProfile(d, category) {
  const c = (category || '').toLowerCase();
  const kind = c.includes('heli') ? 'heli' : d.engines === 0 ? 'glider' :
    ({ 0: 'piston', 1: 'jet', 3: 'heli', 5: 'turboprop' })[d.engType] || 'piston';
  return { name: 'Basic', kind, basic: true, f: (kind === 'piston' ? 'mp' : kind === 'turboprop' ? 'p' : '') + (kind === 'glider' ? 'o' : '') + (kind === 'jet' || kind === 'turboprop' ? 'r' : '') + (d.tail ? 't' : '') + (d.apOk === 0 ? 'x' : '') };
}

if (typeof module !== 'undefined') module.exports = { PROFILES, findProfile, basicProfile };
