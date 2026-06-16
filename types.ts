export interface Phase {
  id: string;
  name: string;
  center: [number, number];
  zoom: number;
  description: string;
  icon: string;
  bannerQuote: string;
  bannerAuthor: string;
}

export interface HistoricalEvent {
  id: string;
  phaseId: string;
  title: string;
  arabicTitle: string;
  date: string;
  coordinates: [number, number];
  description: string;
  quote?: string;
  quoteAuthor?: string;
  emoji: string;
  tag: string; // "موقف" | "خطبة" | "وداع" | "نزول" | "معركة"
}

export interface RouteSegment {
  coords: [number, number][];
  color: string;
}
