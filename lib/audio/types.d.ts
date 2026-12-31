export type AudioLicense = "demo" | "user-owned" | "licensed" | "royalty-free" | "reuse";

export interface Track {
  id: string;
  mediaRef?: string;
  title: string;
  artist: string;
  url?: string;
  durationSec: number;
  source: "demo" | "upload" | "original" | "catalogue" | "library";
  license: AudioLicense;
  coverKey?: string;
  startSec?: number;
  clipSec?: number;
  volumeAdded?: number;
  volumeOriginal?: number;
  takedown?: boolean;
  audioTakedown?: boolean;
  trending?: boolean;
  usageCount?: number;
}
