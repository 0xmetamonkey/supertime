export interface BookingIcsInput {
  bookingId: string;
  creatorUsername: string;
  visitorEmail?: string;
  creatorEmail?: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm (24h) */
  time: string;
  /** Duration in minutes for the calendar event */
  durationMinutes: number;
  /** Human-readable booking label (e.g. "3 Days", "30 Minutes") */
  durationLabel?: string;
  meetingUrl: string;
  meetingPlatform?: string;
  callType?: string;
}

function escapeIcsText(value: string): string {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIcsUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}T` +
    `${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

/**
 * Parse YYYY-MM-DD + HH:mm into UTC start/end Date objects.
 * Falls back cleanly if parsing fails.
 */
function resolveStartEnd(date: string, time: string, durationMinutes: number): { start: Date; end: Date } {
  const safeMinutes = Math.max(15, Math.min(480, Math.round(Number(durationMinutes) || 30)));
  const parsed = new Date(`${date}T${time}:00`);
  const start = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const end = new Date(start.getTime() + safeMinutes * 60 * 1000);
  return { start, end };
}

/**
 * Generate an RFC 5545 `.ics` calendar invite string that Gmail, Apple Mail,
 * Outlook, and Google Calendar all recognize automatically.
 */
export function generateBookingIcs(input: BookingIcsInput): string {
  const { start, end } = resolveStartEnd(input.date, input.time, input.durationMinutes);
  const now = new Date();
  const label = input.durationLabel || `${input.durationMinutes} min`;
  const kind = input.callType === 'audio' ? 'Audio' : 'Video';
  const platform = input.meetingPlatform || 'Supercalls';

  const summary = `Supertime ${kind} Session with @${input.creatorUsername} (${label})`;
  const descriptionLines = [
    `Scheduled 1:1 session booked on Supertime.`,
    `Duration: ${label}`,
    `Platform: ${platform}`,
    `Join link: ${input.meetingUrl}`,
  ];

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Supertime//Booking Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:supertime-${input.bookingId}@supertime.wtf`,
    `DTSTAMP:${toIcsUtc(now)}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
    `LOCATION:${escapeIcsText(input.meetingUrl)}`,
    `URL:${escapeIcsText(input.meetingUrl)}`,
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
  ];

  if (input.creatorEmail) {
    lines.push(`ORGANIZER;CN=@${escapeIcsText(input.creatorUsername)}:mailto:${input.creatorEmail}`);
  }
  if (input.visitorEmail) {
    lines.push(`ATTENDEE;RSVP=TRUE;ROLE=REQ-PARTICIPANT:mailto:${input.visitorEmail}`);
  }

  lines.push(
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Reminder: ${summary}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  );

  return lines.join('\r\n') + '\r\n';
}

/**
 * Build a direct "Add to Google Calendar" URL without requiring OAuth.
 */
export function buildGoogleCalendarUrl(input: BookingIcsInput): string {
  const { start, end } = resolveStartEnd(input.date, input.time, input.durationMinutes);
  const label = input.durationLabel || `${input.durationMinutes} min`;
  const kind = input.callType === 'audio' ? 'Audio' : 'Video';
  const title = `Supertime ${kind} Session with @${input.creatorUsername} (${label})`;
  const details = `Duration: ${label}\nJoin link: ${input.meetingUrl}`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${toIcsUtc(start)}/${toIcsUtc(end)}`,
    details,
    location: input.meetingUrl,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
