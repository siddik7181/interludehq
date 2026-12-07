export type SessionMode = 'retro' | 'radar';

export const MAX_CARD_LENGTH = 2000;
export const MAX_ACTION_LENGTH = 500;
export const MAX_TITLE_LENGTH = 120;
export const MAX_SHORT_TEXT_LENGTH = 200;
export const MAX_TAG_LENGTH = 40;

export type RetroStep = 'icebreaker' | 'comments' | 'group' | 'vote' | 'discuss' | 'close';

export const RETRO_STEPS: { id: RetroStep; label: string }[] = [
  { id: 'icebreaker', label: 'Icebreaker' },
  { id: 'comments', label: 'Comments' },
  { id: 'group', label: 'Group' },
  { id: 'vote', label: 'Vote' },
  { id: 'discuss', label: 'Action Plan' },
  { id: 'close', label: 'Close' },
];

export interface IcebreakerState {
  speakerId: string | null;
  speakerName: string | null;
  speakerColor: string | null;
  speakerAvatarSeed?: string | null;
  question: string;
  askedIds: string[];
}

export type ColumnColor = 'emerald' | 'rose' | 'amber' | 'sky' | 'violet' | 'slate';

export const CARD_REACTION_EMOJIS = ['👍', '❤️', '🔥', '👏'] as const;
export type CardReactionEmoji = (typeof CARD_REACTION_EMOJIS)[number];

export type CheckInMood = 'sunny' | 'partly_cloudy' | 'rainy' | 'stormy';

export const CHECKIN_MOODS: ReadonlyArray<{
  id: CheckInMood;
  emoji: string;
  label: string;
}> = [
  { id: 'sunny', emoji: '☀️', label: 'Sunny' },
  { id: 'partly_cloudy', emoji: '⛅', label: 'Partly cloudy' },
  { id: 'rainy', emoji: '🌧️', label: 'Rainy' },
  { id: 'stormy', emoji: '⛈️', label: 'Stormy' },
];

export interface ColumnDef {
  id: string;
  title: string;
  prompt: string;
  color: ColumnColor;
}

export interface RetroCard {
  id: string;
  columnId: string;
  groupId: string | null;
  authorId: string;
  authorName: string;
  authorAvatarSeed?: string;
  content: string;
  createdAt: number;
}

export interface CardGroup {
  id: string;
  columnId: string;
  title: string;
  topic: string;
}

export interface ActionItem {
  id: string;
  title: string;
  assigneeName: string;
  done: boolean;
  createdAt: number;
  dueDate?: string;
  sourceId?: string;
  sourceLabel?: string;
}

export interface RadarAxis {
  id: string;
  label: string;
  description: string;
}

export interface RadarNote {
  authorId: string;
  authorName: string;
  authorAvatarSeed?: string;
  text: string;
  updatedAt: number;
}

export interface RoomConfig {
  maxVotes: number;
  blurOthers: boolean;
  timerEndsAt: number | null;
  timerPausedMs: number | null;
  spotlightId: string | null;
  handsClearedAt: number;
}

export interface Participant {
  clientId: number;
  id: string;
  name: string;
  color: string;
  avatarSeed?: string;
  avatarClaimedAt?: number;
  readyStep?: RetroStep | null;
  handRaisedAt?: number | null;
}

export interface RoomSnapshot {
  initialized: boolean;
  title: string;
  mode: SessionMode;
  step: RetroStep;
  facilitatorId: string;
  icebreaker: IcebreakerState;
  config: RoomConfig;
  columns: ColumnDef[];
  cards: RetroCard[];
  groups: CardGroup[];
  votes: Record<string, number>; // `${voterId}:${targetId}` -> count
  reactions: Record<string, Record<string, string[]>>; // cardId -> emoji -> userIds
  moods: Record<string, CheckInMood>; // participantId -> mood
  actions: ActionItem[];
  roti: Record<string, number>; // participantId -> 1..5
  radarAxes: RadarAxis[];
  radarScores: Record<string, Record<string, number>>; // participantId -> { axisId -> 1..5 }
  radarNotes: Record<string, RadarNote[]>; // axisId -> notes
}

export interface RetroTemplate {
  id: string;
  name: string;
  description: string;
  columns: Omit<ColumnDef, 'id'>[];
}

export interface RadarTemplate {
  id: string;
  name: string;
  description: string;
  axes: Omit<RadarAxis, 'id'>[];
}
