export type Mode = 'METRO' | 'TRAM' | 'BUS';
export type Filter = 'ALL' | Mode;

export interface Stop {
  id: string;
  name: string;
  code: string; // one or more comma-separated 8-digit OVapi TimingPointCodes (one per platform/direction)
  walk: number; // walking minutes
}

export interface Departure {
  id: string;
  line: string;
  mode: Mode;
  dest: string;
  scheduled: Date;
  expected: Date;
  cancelled: boolean;
}
