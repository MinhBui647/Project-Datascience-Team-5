export interface ClubVisualMeta {
  clubId: string;
  logoSlug: string | null;
  accent: string;
  crestBg: string;
  crestText: string;
  crestRing: string;
}

const CLUB_VISUALS: Record<string, ClubVisualMeta> = {
  Arsenal: { clubId: "ARS", logoSlug: "arsenal", accent: "#EF4444", crestBg: "#FEE2E2", crestText: "#B91C1C", crestRing: "#FCA5A5" },
  "Aston Villa": { clubId: "AVL", logoSlug: "aston_villa", accent: "#C026D3", crestBg: "#FCE7F3", crestText: "#831843", crestRing: "#F9A8D4" },
  Birmingham: { clubId: "BIR", logoSlug: "birmingham_city", accent: "#3B82F6", crestBg: "#DBEAFE", crestText: "#1E40AF", crestRing: "#93C5FD" },
  Blackburn: { clubId: "BLB", logoSlug: "blackburn_rovers", accent: "#2563EB", crestBg: "#DBEAFE", crestText: "#1D4ED8", crestRing: "#93C5FD" },
  Blackpool: { clubId: "BLP", logoSlug: "blackpool", accent: "#F97316", crestBg: "#FFEDD5", crestText: "#C2410C", crestRing: "#FDBA74" },
  Bolton: { clubId: "BOL", logoSlug: "bolton_wanderers", accent: "#64748B", crestBg: "#F1F5F9", crestText: "#1E293B", crestRing: "#CBD5E1" },
  Bournemouth: { clubId: "BOU", logoSlug: "bournemouth", accent: "#E11D48", crestBg: "#FFE4E6", crestText: "#9F1239", crestRing: "#FDA4AF" },
  Bradford: { clubId: "BRA", logoSlug: null, accent: "#D97706", crestBg: "#FEF3C7", crestText: "#92400E", crestRing: "#FCD34D" },
  Brentford: { clubId: "BRE", logoSlug: "brentford", accent: "#F43F5E", crestBg: "#FFE4E6", crestText: "#BE123C", crestRing: "#FDA4AF" },
  Brighton: { clubId: "BHA", logoSlug: "brighton_hove_albion", accent: "#3B82F6", crestBg: "#DBEAFE", crestText: "#1D4ED8", crestRing: "#93C5FD" },
  Burnley: { clubId: "BUR", logoSlug: "burnley", accent: "#A855F7", crestBg: "#F3E8FF", crestText: "#6B21A8", crestRing: "#D8B4FE" },
  Cardiff: { clubId: "CAR", logoSlug: "cardiff_city", accent: "#2563EB", crestBg: "#DBEAFE", crestText: "#1E40AF", crestRing: "#93C5FD" },
  Charlton: { clubId: "CHA", logoSlug: null, accent: "#EF4444", crestBg: "#FEE2E2", crestText: "#B91C1C", crestRing: "#FCA5A5" },
  Chelsea: { clubId: "CHE", logoSlug: "chelsea", accent: "#2563EB", crestBg: "#DBEAFE", crestText: "#1E40AF", crestRing: "#93C5FD" },
  Coventry: { clubId: "COV", logoSlug: "coventry_city", accent: "#38BDF8", crestBg: "#E0F2FE", crestText: "#0369A1", crestRing: "#7DD3FC" },
  "Crystal Palace": { clubId: "CRY", logoSlug: "crystal_palace", accent: "#60A5FA", crestBg: "#E0E7FF", crestText: "#3730A3", crestRing: "#A5B4FC" },
  Derby: { clubId: "DER", logoSlug: null, accent: "#64748B", crestBg: "#F1F5F9", crestText: "#1E293B", crestRing: "#CBD5E1" },
  Everton: { clubId: "EVE", logoSlug: "everton", accent: "#3B82F6", crestBg: "#DBEAFE", crestText: "#1D4ED8", crestRing: "#93C5FD" },
  Fulham: { clubId: "FUL", logoSlug: "fulham", accent: "#94A3B8", crestBg: "#F1F5F9", crestText: "#1E293B", crestRing: "#CBD5E1" },
  Huddersfield: { clubId: "HUD", logoSlug: "huddersfield_town", accent: "#38BDF8", crestBg: "#E0F2FE", crestText: "#0369A1", crestRing: "#7DD3FC" },
  Hull: { clubId: "HUL", logoSlug: "hull_city", accent: "#F59E0B", crestBg: "#FEF3C7", crestText: "#B45309", crestRing: "#FCD34D" },
  Ipswich: { clubId: "IPS", logoSlug: "ipswich_town", accent: "#3B82F6", crestBg: "#DBEAFE", crestText: "#1D4ED8", crestRing: "#93C5FD" },
  Leeds: { clubId: "LEE", logoSlug: "leeds_united", accent: "#FACC15", crestBg: "#FEF9C3", crestText: "#854D0E", crestRing: "#FDE047" },
  Leicester: { clubId: "LEI", logoSlug: "leicester_city", accent: "#2563EB", crestBg: "#DBEAFE", crestText: "#1E40AF", crestRing: "#93C5FD" },
  Liverpool: { clubId: "LIV", logoSlug: "liverpool", accent: "#E11D48", crestBg: "#FFE4E6", crestText: "#BE123C", crestRing: "#FDA4AF" },
  Luton: { clubId: "LUT", logoSlug: "luton_town", accent: "#F97316", crestBg: "#FFEDD5", crestText: "#C2410C", crestRing: "#FDBA74" },
  "Manchester City": { clubId: "MCI", logoSlug: "manchester_city", accent: "#38BDF8", crestBg: "#E0F2FE", crestText: "#0369A1", crestRing: "#7DD3FC" },
  "Manchester United": { clubId: "MUN", logoSlug: "manchester_united", accent: "#EF4444", crestBg: "#FEE2E2", crestText: "#B91C1C", crestRing: "#FCA5A5" },
  Middlesbrough: { clubId: "MID", logoSlug: "middlesbrough", accent: "#DC2626", crestBg: "#FEE2E2", crestText: "#B91C1C", crestRing: "#FCA5A5" },
  Newcastle: { clubId: "NEW", logoSlug: "newcastle_united", accent: "#94A3B8", crestBg: "#E2E8F0", crestText: "#0F172A", crestRing: "#94A3B8" },
  Norwich: { clubId: "NOR", logoSlug: "norwich_city", accent: "#22C55E", crestBg: "#DCFCE7", crestText: "#166534", crestRing: "#86EFAC" },
  "Nottingham Forest": { clubId: "NFO", logoSlug: "nottingham_forest", accent: "#F43F5E", crestBg: "#FFE4E6", crestText: "#BE123C", crestRing: "#FDA4AF" },
  Portsmouth: { clubId: "POR", logoSlug: null, accent: "#2563EB", crestBg: "#DBEAFE", crestText: "#1E40AF", crestRing: "#93C5FD" },
  QPR: { clubId: "QPR", logoSlug: "queens_park_rangers", accent: "#3B82F6", crestBg: "#DBEAFE", crestText: "#1D4ED8", crestRing: "#93C5FD" },
  Reading: { clubId: "REA", logoSlug: "reading", accent: "#2563EB", crestBg: "#DBEAFE", crestText: "#1E40AF", crestRing: "#93C5FD" },
  "Sheffield United": { clubId: "SHU", logoSlug: "sheffield_united", accent: "#FB7185", crestBg: "#FFE4E6", crestText: "#9F1239", crestRing: "#FDA4AF" },
  Southampton: { clubId: "SOU", logoSlug: "southampton", accent: "#EF4444", crestBg: "#FEE2E2", crestText: "#B91C1C", crestRing: "#FCA5A5" },
  Stoke: { clubId: "STK", logoSlug: "stoke_city", accent: "#EF4444", crestBg: "#FEE2E2", crestText: "#B91C1C", crestRing: "#FCA5A5" },
  Sunderland: { clubId: "SUN", logoSlug: "sunderland", accent: "#EF4444", crestBg: "#FEE2E2", crestText: "#B91C1C", crestRing: "#FCA5A5" },
  Swansea: { clubId: "SWA", logoSlug: "swansea_city", accent: "#64748B", crestBg: "#F1F5F9", crestText: "#1E293B", crestRing: "#CBD5E1" },
  Tottenham: { clubId: "TOT", logoSlug: "tottenham_hotspur", accent: "#94A3B8", crestBg: "#F1F5F9", crestText: "#0F172A", crestRing: "#CBD5E1" },
  Watford: { clubId: "WAT", logoSlug: "watford", accent: "#EAB308", crestBg: "#FEF9C3", crestText: "#854D0E", crestRing: "#FDE047" },
  "West Brom": { clubId: "WBA", logoSlug: "west_bromwich_albion", accent: "#1D4ED8", crestBg: "#DBEAFE", crestText: "#1E3A8A", crestRing: "#93C5FD" },
  "West Ham": { clubId: "WHU", logoSlug: "west_ham_united", accent: "#D946EF", crestBg: "#FCE7F3", crestText: "#831843", crestRing: "#F9A8D4" },
  Wigan: { clubId: "WIG", logoSlug: "wigan_athletic", accent: "#3B82F6", crestBg: "#DBEAFE", crestText: "#1D4ED8", crestRing: "#93C5FD" },
  Wolves: { clubId: "WOL", logoSlug: "wolverhampton_wanderers", accent: "#F59E0B", crestBg: "#FEF3C7", crestText: "#B45309", crestRing: "#FCD34D" },
};

const DEFAULT_VISUAL: ClubVisualMeta = {
  clubId: "EPL",
  logoSlug: null,
  accent: "#10B981",
  crestBg: "#E2E8F0",
  crestText: "#0F172A",
  crestRing: "#CBD5E1",
};

export function getClubVisual(teamName: string): ClubVisualMeta {
  return CLUB_VISUALS[teamName] ?? {
    ...DEFAULT_VISUAL,
    clubId: teamName.slice(0, 3).toUpperCase(),
  };
}
