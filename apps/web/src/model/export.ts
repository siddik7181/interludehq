import { computeRadarSummary, computeRotiSummary, getSortedDiscussionItems } from './store';
import type { RoomSnapshot } from './types';

function csvEscape(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRetroMarkdown(snapshot: RoomSnapshot): string {
  const lines: string[] = [];
  const colNames = new Map(snapshot.columns.map((c) => [c.id, c.title]));
  const items = getSortedDiscussionItems(snapshot);
  const roti = computeRotiSummary(snapshot.roti);

  lines.push(`# ${snapshot.title}`);
  lines.push('');
  lines.push(`- **Exported:** ${new Date().toISOString().slice(0, 10)}`);
  lines.push(`- **Cards:** ${snapshot.cards.length}`);
  lines.push(`- **Action Items:** ${snapshot.actions.length}`);
  if (roti.count > 0) {
    lines.push(`- **ROTI:** ${roti.average}/5 (${roti.count} responses)`);
  }
  lines.push('');

  lines.push('## Action Plan');
  if (snapshot.actions.length === 0) {
    lines.push('_No action items recorded._');
  } else {
    for (const act of snapshot.actions) {
      const check = act.done ? 'x' : ' ';
      const owner = act.assigneeName ? ` — **@${act.assigneeName}**` : '';
      lines.push(`- [${check}] ${act.title}${owner}`);
    }
  }
  lines.push('');

  lines.push('## Prioritized Topics & Comments');
  if (items.length === 0) {
    lines.push('_No comments recorded._');
  } else {
    for (const item of items) {
      const col = colNames.get(item.columnId) ?? 'Board';
      const topicTag = item.topic ? ` \`#${item.topic}\`` : '';
      if (item.kind === 'group') {
        lines.push(`### [${item.votes} votes] ${item.title}${topicTag} (${col})`);
        for (const c of item.cards) {
          lines.push(`- ${c.content} _(${c.authorName})_`);
        }
      } else {
        const c = item.cards[0];
        lines.push(`- **[${item.votes} votes]** (${col}) ${c.content} _(${c.authorName})_`);
      }
    }
  }

  return lines.join('\n') + '\n';
}

export function exportRetroCsv(snapshot: RoomSnapshot): string {
  const colNames = new Map(snapshot.columns.map((c) => [c.id, c.title]));
  const items = getSortedDiscussionItems(snapshot);
  const rows: string[] = ['Type,Column,Group,Topic,Votes,Author,Content,Done'];

  for (const item of items) {
    const col = colNames.get(item.columnId) ?? '';
    for (const card of item.cards) {
      rows.push(
        [
          'Comment',
          col,
          item.kind === 'group' ? item.title : '',
          item.topic,
          item.votes,
          card.authorName,
          card.content,
          '',
        ]
          .map(csvEscape)
          .join(','),
      );
    }
  }

  for (const act of snapshot.actions) {
    rows.push(
      ['Action', '', '', '', '', act.assigneeName, act.title, act.done ? 'Yes' : 'No']
        .map(csvEscape)
        .join(','),
    );
  }

  return rows.join('\n') + '\n';
}

export function exportRetroJson(snapshot: RoomSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function exportRadarMarkdown(snapshot: RoomSnapshot): string {
  const stats = computeRadarSummary(snapshot.radarAxes, snapshot.radarScores);
  const lines: string[] = [
    `# ${snapshot.title} (Team Radar)`,
    '',
    '| Dimension | Average | Min | Max | Responses |',
    '| --- | ---: | ---: | ---: | ---: |',
  ];
  for (const s of stats) {
    lines.push(
      `| ${s.axis.label} | ${s.count ? s.average : '-'} | ${s.count ? s.min : '-'} | ${s.count ? s.max : '-'} | ${s.count} |`,
    );
  }
  return lines.join('\n') + '\n';
}

export function exportRadarCsv(snapshot: RoomSnapshot): string {
  const stats = computeRadarSummary(snapshot.radarAxes, snapshot.radarScores);
  const rows = ['Dimension,Description,Average,Min,Max,Responses'];
  for (const s of stats) {
    rows.push(
      [s.axis.label, s.axis.description, s.average, s.min, s.max, s.count]
        .map(csvEscape)
        .join(','),
    );
  }
  return rows.join('\n') + '\n';
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
