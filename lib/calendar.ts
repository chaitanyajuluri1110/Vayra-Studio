// India is UTC+05:30 year round. Keep phone, customer name and note out of shared calendars.
export function reminder(id: string, slot: string) {
  const start = Date.parse(slot + ":00+05:30");
  const utc = (n: number) =>
    new Date(n).toISOString().replace(/[:-]|\.\d{3}/g, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vayra//Callbacks//EN",
    "BEGIN:VEVENT",
    "UID:" + id.replace(/[^a-zA-Z0-9-]/g, "") + "@vayra.local",
    "DTSTAMP:" + utc(Date.now()),
    "DTSTART:" + utc(start),
    "DTEND:" + utc(start + 900000),
    "SUMMARY:Vayra callback request",
    "DESCRIPTION:Open Leads to check the time with the customer.",
    "STATUS:TENTATIVE",
    "BEGIN:VALARM",
    "TRIGGER:-PT10M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Review the callback request in Vayra",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
