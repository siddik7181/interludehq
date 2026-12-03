import type { RadarTemplate, RetroTemplate } from './types';

export const RETRO_TEMPLATES: RetroTemplate[] = [
  {
    id: 'start-stop-continue',
    name: 'Start / Stop / Continue',
    description: 'Classic action-oriented retrospective to sharpen team habits.',
    columns: [
      { title: 'Start', prompt: 'What should we start doing?', color: 'emerald' },
      { title: 'Stop', prompt: 'What is holding us back?', color: 'rose' },
      { title: 'Continue', prompt: 'What is working well?', color: 'sky' },
    ],
  },
  {
    id: 'mad-sad-glad',
    name: 'Mad / Sad / Glad',
    description: 'Surface team emotions and morale from the past sprint.',
    columns: [
      { title: 'Mad', prompt: 'What frustrated or annoyed you?', color: 'rose' },
      { title: 'Sad', prompt: 'What disappointed you?', color: 'amber' },
      { title: 'Glad', prompt: 'What made you happy or proud?', color: 'emerald' },
    ],
  },
  {
    id: '4ls',
    name: '4Ls',
    description: 'Liked, Learned, Lacked, Longed For — balanced reflection.',
    columns: [
      { title: 'Liked', prompt: 'What did you really enjoy?', color: 'emerald' },
      { title: 'Learned', prompt: 'What new insight did you gain?', color: 'sky' },
      { title: 'Lacked', prompt: 'What was missing?', color: 'amber' },
      { title: 'Longed For', prompt: 'What do you wish we had?', color: 'violet' },
    ],
  },
  {
    id: 'sailboat',
    name: 'Sailboat',
    description: 'Visualize goals, tailwinds, anchors, and hidden rocks.',
    columns: [
      { title: 'Wind (Helps us)', prompt: 'What pushed us forward?', color: 'emerald' },
      { title: 'Anchor (Slows us)', prompt: 'What dragged us down?', color: 'amber' },
      { title: 'Rocks (Risks)', prompt: 'What risks lie ahead?', color: 'rose' },
      { title: 'Island (Goals)', prompt: 'Where are we heading?', color: 'sky' },
    ],
  },
  {
    id: 'kalm',
    name: 'KALM',
    description: 'Keep, Add, Less, More — fine-tune current practices.',
    columns: [
      { title: 'Keep', prompt: 'Valuable practices to keep', color: 'emerald' },
      { title: 'Add', prompt: 'New ideas to try', color: 'sky' },
      { title: 'Less', prompt: 'Things to scale back', color: 'rose' },
      { title: 'More', prompt: 'Things to double down on', color: 'violet' },
    ],
  },
  {
    id: 'starfish',
    name: 'Starfish',
    description: 'Five-lens retrospective for mature agile teams.',
    columns: [
      { title: 'Keep Doing', prompt: 'Keep as-is', color: 'emerald' },
      { title: 'More Of', prompt: 'Do more of this', color: 'sky' },
      { title: 'Less Of', prompt: 'Do less of this', color: 'amber' },
      { title: 'Stop Doing', prompt: 'Stop completely', color: 'rose' },
      { title: 'Start Doing', prompt: 'New experiments', color: 'violet' },
    ],
  },
];

export const RADAR_TEMPLATES: RadarTemplate[] = [
  {
    id: 'agile-health',
    name: 'Agile Team Health',
    description: 'Check core team dynamics across 6 dimensions.',
    axes: [
      { label: 'Speed', description: 'Delivering value at a sustainable pace' },
      { label: 'Quality', description: 'Pride in code, reliability, and low bugs' },
      { label: 'Clarity', description: 'Clear goals, priorities, and scope' },
      { label: 'Teamwork', description: 'Collaboration, trust, and psychological safety' },
      { label: 'Fun', description: 'Enjoying the work and team energy' },
      { label: 'Learning', description: 'Growing skills and sharing knowledge' },
    ],
  },
  {
    id: 'engineering-delivery',
    name: 'Engineering & Delivery',
    description: 'Assess engineering flow, tooling, and release confidence.',
    axes: [
      { label: 'Codebase Health', description: 'Ease of changing code safely' },
      { label: 'CI/CD & Tooling', description: 'Fast, reliable builds and deploys' },
      { label: 'Architecture', description: 'Clear boundaries and low friction' },
      { label: 'Observability', description: 'Confidence in production visibility' },
      { label: 'On-Call & Stability', description: 'Manageable operational load' },
      { label: 'Autonomy', description: 'Ability to ship without blockers' },
    ],
  },
];
