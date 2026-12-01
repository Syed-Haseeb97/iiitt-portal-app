interface DiscordEmbed {
  title: string;
  description?: string;
  color: number;
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
  footer?: { text: string };
  timestamp?: string;
}

async function postWebhook(embed: DiscordEmbed) {
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!url) return;

  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'IIITT Portal Telemetry',
        embeds: [{ ...embed, timestamp: new Date().toISOString() }],
      }),
    });
  } catch (err) {
    console.error('[discord-telemetry] Failed to send webhook:', err);
  }
}

export async function notifyDiscordLogin(params: {
  email: string;
  name: string;
  rollNumber: string;
  role: string;
  isNewMember: boolean;
  totalMembers: number;
  dauCount: number;
  activeNowCount: number;
}) {
  const { email, name, rollNumber, role, isNewMember, totalMembers, dauCount, activeNowCount } = params;
  await postWebhook({
    title: isNewMember ? 'New Member Registered & Signed In' : 'Member Signed In',
    color: isNewMember ? 0x1d6b52 : 0x16181d,
    fields: [
      { name: 'User', value: `${name} (${rollNumber})`, inline: true },
      { name: 'Role', value: role.toUpperCase(), inline: true },
      { name: 'Email', value: email, inline: false },
      { name: 'Total Members', value: String(totalMembers), inline: true },
      { name: 'Active Today (DAU)', value: String(dauCount), inline: true },
      { name: 'Active Now (15m)', value: String(activeNowCount), inline: true },
    ],
    footer: { text: 'IIITT Student Portal · Telemetry' },
  });
}

export async function notifyDiscordActivity(params: {
  eventType: 'NOTICE' | 'ATTENDANCE' | 'SESSION' | 'CORRECTION' | 'ROSTER' | 'STAFF';
  title: string;
  actor: string;
  details: string;
  totalMembers: number;
  dauCount: number;
}) {
  const colors: Record<string, number> = {
    NOTICE: 0x86560d,
    ATTENDANCE: 0x1d6b52,
    SESSION: 0x3b82f6,
    CORRECTION: 0xb53a26,
    ROSTER: 0x16181d,
    STAFF: 0x16181d,
  };

  await postWebhook({
    title: `[${params.eventType}] ${params.title}`,
    description: params.details,
    color: colors[params.eventType] ?? 0x16181d,
    fields: [
      { name: 'Actor', value: params.actor, inline: true },
      { name: 'Total Members', value: String(params.totalMembers), inline: true },
      { name: 'Active Today (DAU)', value: String(params.dauCount), inline: true },
    ],
    footer: { text: 'IIITT Student Portal · Activity' },
  });
}

export async function sendDiscordDailyDigest(params: {
  dayDate: string;
  totalMembers: number;
  dauCount: number;
  active7dCount: number;
  noticesToday: number;
  sessionsToday: number;
  pendingCorrections: number;
}) {
  await postWebhook({
    title: `Daily Telemetry Digest — ${params.dayDate}`,
    description: 'Automated 24-hour institutional usage & activity summary.',
    color: 0x1d6b52,
    fields: [
      { name: 'Total Registered', value: String(params.totalMembers), inline: true },
      { name: 'Daily Active (DAU)', value: String(params.dauCount), inline: true },
      { name: '7-Day Active (WAU)', value: String(params.active7dCount), inline: true },
      { name: 'Notices Today', value: String(params.noticesToday), inline: true },
      { name: 'Sessions Today', value: String(params.sessionsToday), inline: true },
      { name: 'Pending Corrections', value: String(params.pendingCorrections), inline: true },
    ],
    footer: { text: 'IIITT Student Portal · Daily Digest' },
  });
}
