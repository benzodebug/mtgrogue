// How strong each enemy is in a solo run. `life`: added to the life in its plane's file (the table shows twice the sum). `cut`: how many of its
// best cards are swapped for plain little creatures of its plane (easedDeck, run.ts). `first`: the same when it's the plane's first fight.
// Found with test/fit.ts, Ajani only (user, 2027-01-02: encounters are balanced around Ajani; the characters are the user's own work).
// Goals (user): ordinary fights 90% or more, elites and bosses about half. An ordinary enemy that isn't listed already reached its goal with its
// plane's ease. Never more than 10 cards (11 in the first fight) from an ordinary enemy: below that its deck has nothing of its own left.
// `late`: an elite's or boss's extra card and land a turn begin with its fourth turn (relics.ts ABUNDANCE_LATE), not with its first.
export interface Strength { life?: number; cut?: number }
export const BALANCE: Record<string, Strength & { first?: Strength; late?: boolean }> = {
  // Innistrad
  gisa: { life: -6, cut: 8, first: { life: -8, cut: 9 } },
  thalia: { life: -8, cut: 10, first: { life: -10, cut: 11 } },
  kessig_pack: { life: -9, cut: 10, first: { life: -10, cut: 11 } },
  olivia: { life: -7, cut: 6, late: true },
  mikaeus: { life: -7, cut: 6, late: true },
  griselbrand: { life: 6.5, cut: 0, late: true },
  // Theros
  siren_shoals: { life: -6, cut: 8, first: { life: -8, cut: 9 } },
  mogis_herd: { life: -7, cut: 10, first: { life: -9, cut: 11 } },
  nylea_hunt: { life: -6, cut: 8, first: { life: -8, cut: 9 } },
  hythonia: { life: -3.5, cut: 0, late: true },
  polukranos: { life: -6, cut: 5, late: true },
  xenagos: { life: -1, cut: 2, late: true },
  // Zendikar
  tuktuk: { life: -4, cut: 5, first: { life: -5, cut: 6 } },
  nahiri_kor: { life: -4, cut: 6, first: { life: -5, cut: 7 } },
  thada: { life: -6, cut: 9, first: { life: -7, cut: 10 } },
  expedition: { life: -7, cut: 10, first: { life: -8, cut: 11 } },
  ob_nixilis: { life: -3, cut: 2, late: true },
  omnath: { life: 0, cut: 0, late: true },
  ulamog: { life: -9, cut: 9, late: true },
  // Ixalan
  brazen_coalition: { life: -4, cut: 4, first: { life: -5, cut: 5 } },
  river_heralds: { life: -5, cut: 7, first: { life: -6, cut: 8 } },
  sun_empire: { life: -5, cut: 8, first: { life: -6, cut: 9 } },
  elenda: { life: -6, cut: 9, late: true },
  etali: { life: -4, cut: 3, late: true },
  gishath: { life: -7, cut: 5, late: true },
  // Ravnica
  gruul_clans: { life: -4, cut: 5, first: { life: -5, cut: 6 } },
  boros_legion: { life: -5, cut: 7, first: { life: -6, cut: 8 } },
  orzhov_church: { life: -5, cut: 7, first: { life: -6, cut: 8 } },
  simic_combine: { life: -4, cut: 7, first: { life: -5, cut: 8 } },
  szadek: { life: -2, cut: 0 },
  lyzolda: { life: 4, cut: 0 },
  niv_mizzet: { life: 1, cut: 0, late: true },
  // New Phyrexia
  mirran_resistance: { life: -3, cut: 6, first: { life: -4, cut: 7 } },
  infectors: { life: -3, cut: 6, first: { life: -4, cut: 7 } },
  lost_myr: { life: -1, cut: 2, first: { life: -2, cut: 3 } },
  sheoldred: { life: -1, cut: 1, late: true },
  vorinclex: { life: 1.5, cut: 0 },
  elesh_norn: { life: -5, cut: 6, late: true },
  // Lorwyn
  goldmeadow: { life: -11, cut: 10, first: { life: -12, cut: 11 } },
  merrow_school: { life: -10, cut: 10, first: { life: -12, cut: 11 } },
  aunties_warren: { life: -7, cut: 9, first: { life: -9, cut: 10 } },
  big_brothers: { life: -11, cut: 10, first: { life: -12, cut: 11 } },
  nath: { life: -7, cut: 8, late: true },
  ashling: { life: -5, cut: 2, late: true },
  doran: { life: -1, cut: 3, late: true },
  vendilion: { life: -2, cut: 4, late: true },
  // Tarkir
  abzan_houses: { life: -7, cut: 10, first: { life: -8, cut: 11 } },
  jeskai_way: { life: -5, cut: 8, first: { life: -6, cut: 9 } },
  temur_frontier: { life: -10, cut: 10, first: { life: -11, cut: 11 } },
  kolaghan_riders: { life: -6, cut: 9, first: { life: -7, cut: 10 } },
  zurgo: { life: -5, cut: 6, late: true },
  sidisi: { life: -4, cut: 4, late: true },
  atarka: { life: -7, cut: 5, late: true },
  ojutai: { life: -1, cut: 0 },
  // Amonkhet
  anointed: { life: -4, cut: 7, first: { life: -5, cut: 8 } },
  nehebs_herd: { life: -6, cut: 10, first: { life: -7, cut: 11 } },
  hapatras_nest: { life: -6, cut: 10, first: { life: -7, cut: 11 } },
  tah_crop: { life: -4, cut: 7, first: { life: -5, cut: 8 } },
  hazoret: { life: 4, cut: 0 },
  rhonas: { life: 3, cut: 0 },
  scarab: { life: 1.5, cut: 0 },
  locust: { life: 0, cut: 0 },
  // The older planes' second bosses
  gisela: { life: -7, cut: 9, late: true },
  erebos: { life: -2, cut: 5, late: true },
  lorthos: { life: -4, cut: 0 },
  kumena: { life: -8, cut: 7, late: true },
  savra: { life: 2, cut: 0 },
  urabrask: { life: 2, cut: 0 },
};
