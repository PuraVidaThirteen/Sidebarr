// Sidebarr — email support when someone reports a person, post, message or problem.
//
// Called by a database trigger on content_reports (see supabase/report-alert.sql),
// never by the app. The trigger sends a shared secret in x-alert-secret.
// Sends through the IONOS mailbox over SMTP on port 465 (Supabase blocks 25 and 587).
//
// Secrets: REPORT_ALERT_SECRET, IONOS_SMTP_PASSWORD.
// Optional: REPORT_ALERT_TO (defaults to support@puravidasoftware.tech).

import { createClient } from 'npm:@supabase/supabase-js';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const MAILBOX = 'support@puravidasoftware.tech';

type Report = {
  id: string;
  reporter_id: string | null;
  target_user_id: string | null;
  target_type: string;
  target_id: string;
  reason: string;
  created_at: string;
};

type Person = { id: string; name: string | null; email: string | null };

function line(label: string, person: Person | undefined, id: string | null): string {
  if (!id) return `${label}: unknown`;
  const who = [person?.name, person?.email].filter(Boolean).join(', ');
  return `${label}: ${who || 'no profile'} (${id})`;
}

Deno.serve(async (req: Request) => {
  try {
    return await handle(req);
  } catch (error) {
    console.error('report-alert failed', error);
    return new Response(`failed: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300), { status: 500 });
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('POST required', { status: 405 });

  const secret = Deno.env.get('REPORT_ALERT_SECRET');
  if (!secret || req.headers.get('x-alert-secret') !== secret) {
    return new Response('Forbidden', { status: 403 });
  }

  const password = Deno.env.get('IONOS_SMTP_PASSWORD');
  if (!password) return new Response('IONOS_SMTP_PASSWORD is not set', { status: 500 });

  const report = (await req.json().catch(() => null))?.record as Report | undefined;
  if (!report?.id) return new Response('No report', { status: 400 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const ids = [report.reporter_id, report.target_user_id].filter((id): id is string => !!id);
  const { data } = ids.length
    ? await db.from('profiles').select('id, name, email').in('id', ids)
    : { data: [] as Person[] };
  const people = new Map((data ?? []).map((p: Person) => [p.id, p]));

  const urgent = report.reason === 'Child safety';
  const subject = `${urgent ? 'URGENT child safety report' : 'Sidebarr report'}: ${report.reason} (${report.target_type})`;
  const body = [
    urgent
      ? 'CHILD SAFETY REPORT. Review now. If it shows child sexual abuse material, do not copy or forward it: remove it, suspend the account, and report to NCMEC at report.cybertip.org.'
      : 'Someone reported content on Sidebarr.',
    '',
    `Reason: ${report.reason}`,
    `What: ${report.target_type} ${report.target_id}`,
    line('Reported person', people.get(report.target_user_id ?? ''), report.target_user_id),
    line('Reported by', people.get(report.reporter_id ?? ''), report.reporter_id),
    `When: ${report.created_at}`,
    `Report id: ${report.id}`,
  ].join('\n');

  const client = new SMTPClient({
    connection: {
      hostname: 'smtp.ionos.com',
      port: 465,
      tls: true,
      auth: { username: MAILBOX, password },
    },
  });
  try {
    await client.send({
      from: `Sidebarr Reports <${MAILBOX}>`,
      to: Deno.env.get('REPORT_ALERT_TO') ?? MAILBOX,
      subject,
      content: body,
    });
  } catch (error) {
    console.error('report-alert send failed', error);
    return new Response(`send failed: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300), { status: 502 });
  } finally {
    try {
      await client.close();
    } catch {
      // already closed
    }
  }
  return new Response('sent');
}
