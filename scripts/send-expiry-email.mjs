/**
 * Daily digest of pantry lots in the clamped 20% remaining window.
 *
 * Default sender is FormSubmit (no API key). The first run emails
 * amber.gunther@usu.edu an Activate Form link — click that once.
 * Optional: set RESEND_API_KEY to send through Resend instead.
 *
 *   node scripts/send-expiry-email.mjs
 *   node scripts/send-expiry-email.mjs --activate
 */

const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://icmozzozwkmkcfanpmkf.supabase.co';
const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_JZZinmRoATn2Is7iNTOmgA__i3-vhW5';
const TO = process.env.EXPIRY_ALERT_EMAIL || 'amber.gunther@usu.edu';
const FROM = process.env.RESEND_FROM || 'FreshTrack <onboarding@resend.dev>';
const RESEND_KEY = process.env.RESEND_API_KEY || '';
const ACTIVATE = process.argv.includes('--activate');
const SITE = 'https://freshtrack.expo.app';

const MS_DAY = 24 * 60 * 60 * 1000;

function startOfDay(value) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
}

function daysUntil(expiry, today) {
  if (!expiry) {
    return null;
  }
  const stamp = Date.parse(`${expiry}T00:00:00`);
  if (!Number.isFinite(stamp)) {
    return null;
  }
  return Math.round((stamp - startOfDay(today)) / MS_DAY);
}

function alertWindowDays(lifespanDays) {
  const span = Number.isFinite(lifespanDays) && lifespanDays > 0 ? lifespanDays : 14;
  return Math.min(5, Math.max(1, Math.round(span * 0.2)));
}

function lifespanDays(item) {
  if (item.bought_on && item.expiry_date) {
    const bought = Date.parse(`${item.bought_on}T00:00:00`);
    const expiry = Date.parse(`${item.expiry_date}T00:00:00`);
    if (Number.isFinite(bought) && Number.isFinite(expiry) && expiry >= bought) {
      return Math.max(1, Math.round((expiry - bought) / MS_DAY));
    }
  }
  return 14;
}

function shouldEmail(item, today) {
  if (item.status && item.status !== 'active') {
    return false;
  }
  const daysLeft = daysUntil(item.expiry_date, today);
  if (daysLeft === null) {
    return false;
  }
  if (daysLeft < 0) {
    return true;
  }
  return daysLeft <= alertWindowDays(lifespanDays(item));
}

async function main() {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/pantry?select=*`, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Pantry fetch failed (${res.status})`);
  }
  const items = await res.json();
  const today = new Date();
  const due = items
    .filter((item) => shouldEmail(item, today))
    .sort((a, b) => (daysUntil(a.expiry_date, today) ?? 99) - (daysUntil(b.expiry_date, today) ?? 99));

  if (due.length === 0 && !ACTIVATE) {
    console.log('No lots in the expiry window.');
    return;
  }

  const lines = due.map((item) => {
    const left = daysUntil(item.expiry_date, today);
    const when = left < 0 ? `expired ${-left} day(s) ago` : `${left} day(s) left`;
    return `• ${item.name} (${item.quantity} ${item.unit}) — ${when}, expires ${item.expiry_date}`;
  });
  const text =
    due.length === 0
      ? 'FreshTrack expiry alerts are on. You will get a digest when a lot has about 20% of its life left (clamped to 1–5 days).'
      : `These pantry lots are in the use-soon window (about 20% of each item’s life, clamped to 1–5 days):\n\n${lines.join('\n')}\n`;
  const subject =
    due.length === 0
      ? 'FreshTrack expiry alerts are on'
      : `FreshTrack: ${due.length} item(s) going soon`;

  if (RESEND_KEY) {
    const send = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM,
        to: [TO],
        subject,
        text,
      }),
    });
    if (!send.ok) {
      throw new Error(`Resend failed (${send.status}): ${await send.text()}`);
    }
    console.log(`Sent digest via Resend to ${TO}`);
    return;
  }

  const send = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(TO)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: SITE,
      Referer: SITE,
    },
    body: JSON.stringify({
      _subject: subject,
      name: 'FreshTrack',
      message: text,
    }),
  });
  const raw = await send.text();
  let body = {};
  try {
    body = JSON.parse(raw);
  } catch {
    body = { message: raw };
  }
  if (String(body.success) !== 'true') {
    throw new Error(`FormSubmit did not send: ${body.message || raw || send.status}`);
  }
  console.log(`Sent digest via FormSubmit to ${TO}`);
  if (String(body.message || '').toLowerCase().includes('activ')) {
    console.log('Check that inbox for an Activate Form link and click it once.');
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
