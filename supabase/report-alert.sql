-- Email support for every new report (content_reports insert).
-- Calls the report-alert edge function through pg_net. The shared secret lives
-- in Vault as report_alert_secret and in the function's REPORT_ALERT_SECRET.
-- Safe to run again.

create or replace function public.notify_report_alert()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  alert_secret text;
begin
  select decrypted_secret into alert_secret
  from vault.decrypted_secrets
  where name = 'report_alert_secret';

  if alert_secret is not null then
    perform net.http_post(
      url := 'https://tacegidsvguxbplwtxvj.supabase.co/functions/v1/report-alert',
      body := jsonb_build_object('record', to_jsonb(new)),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-secret', alert_secret)
    );
  end if;
  return new;
exception when others then
  -- Never block a report because the email failed.
  return new;
end;
$$;

revoke all on function public.notify_report_alert() from public, anon, authenticated;

drop trigger if exists content_reports_alert on public.content_reports;
create trigger content_reports_alert
  after insert on public.content_reports
  for each row execute function public.notify_report_alert();
