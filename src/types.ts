export type ConversionStatus = 'pending' | 'decoding' | 'converting' | 'completed' | 'failed';

export interface AudioMetadata {
  duration: number; // in seconds
  sampleRate: number;
  channels: number;
}

export interface ConversionFile {
  id: string;
  file: File;
  name: string;
  size: number;
  status: ConversionStatus;
  progress: number;
  metadata?: AudioMetadata;
  mp3Blob?: Blob;
  mp3Size?: number;
  error?: string;
  startTime?: number; // timestamp
  elapsedTime?: number; // in seconds
  speedMultiplier?: number; // e.g. 45x
}

export interface ConversionOptions {
  bitrate: number; // 128 | 192 | 256 | 320
  channelMode: 'auto' | 'mono' | 'stereo';
  namingPattern: string; // e.g. '{name}' or '{name}-converted'
}

export interface MeetingActionItem {
  task: string;
  assignee: string;
}

export interface MeetingSummaryData {
  title: string;
  overview: string;
  decisions: string[];
  actionItems: MeetingActionItem[];
  notes: string[];
}

export interface MeetingRecord {
  id: string;
  title: string;
  date: string;
  duration?: number; // in seconds, if recorded
  audioUrl?: string; // local preview url if recorded or uploaded
  transcript: string;
  summary: MeetingSummaryData;
  fileSize?: number;
}

