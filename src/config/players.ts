export interface Player {
  id: number;
  name: string;
  team: string;
  role: string;
  instagram?: string;
}

export const PSL_PLAYERS: Player[] = [
  { id: 1, name: "Babar Azam",         team: "PSZ", role: "Batsman",    instagram: "7M+" },
  { id: 2, name: "Mohammad Rizwan",    team: "KKR", role: "WK-Batsman", instagram: "4M+" },
  { id: 3, name: "Fakhar Zaman",       team: "LQT", role: "Batsman",    instagram: "3M+" },
  { id: 4, name: "Shaheen Afridi",     team: "LQT", role: "Bowler",     instagram: "5M+" },
  { id: 5, name: "Naseem Shah",        team: "QGT", role: "Bowler",     instagram: "2M+" },
  { id: 6, name: "Imad Wasim",         team: "KKR", role: "All-rounder" },
  { id: 7, name: "Shadab Khan",        team: "ISU", role: "All-rounder" },
  { id: 8, name: "Azam Khan",          team: "QGT", role: "WK-Batsman" },
  { id: 9, name: "Mohammad Hafeez",    team: "LHQ", role: "All-rounder" },
  { id: 10, name: "Haris Rauf",        team: "LHQ", role: "Bowler"      },
];

export function getPlayerById(id: number): Player | undefined {
  return PSL_PLAYERS.find((p) => p.id === id);
}

export function getPlayerName(id: number): string {
  return getPlayerById(id)?.name ?? `Player #${id}`;
}

export const TEAMS = ["PSZ", "KKR", "LQT", "QGT", "ISU", "LHQ"];
