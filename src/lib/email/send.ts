import "server-only";

// Sends transactional emails through Brevo or Resend (plain HTTPS, works on
// Cloudflare Workers). Set ONE of these server-only secrets:
//   BREVO_API_KEY   (https://app.brevo.com -> SMTP & API -> API keys)
//   RESEND_API_KEY  (https://resend.com -> API keys; needs your own domain)
// and EMAIL_FROM, the verified sender, e.g. "U7 <you@gmail.com>".
// Without them, emails are skipped and the app works as before.

export type Email = { to: string; subject: string; html: string; text: string; replyTo?: string | null };

function from(): { name: string; email: string } | null {
  const raw = (process.env.EMAIL_FROM ?? "").trim();
  if (!raw) return null;
  const match = raw.match(/^(.*)<([^>]+)>$/);
  return match ? { name: match[1].trim() || "U7", email: match[2].trim() } : { name: "U7", email: raw };
}

export function isEmailConfigured(): boolean {
  return Boolean(from() && (process.env.BREVO_API_KEY || process.env.RESEND_API_KEY));
}

/** Sends one email. Never throws: a failed email must not break an order. */
export async function sendEmail(email: Email): Promise<boolean> {
  const sender = from();
  if (!sender || !email.to) return false;
  try {
    let res: Response;
    if (process.env.BREVO_API_KEY) {
      res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender,
          to: [{ email: email.to }],
          subject: email.subject,
          htmlContent: email.html,
          textContent: email.text,
          ...(email.replyTo ? { replyTo: { email: email.replyTo } } : {}),
        }),
      });
    } else if (process.env.RESEND_API_KEY) {
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: `${sender.name} <${sender.email}>`,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
          ...(email.replyTo ? { reply_to: email.replyTo } : {}),
        }),
      });
    } else {
      return false;
    }
    if (!res.ok) {
      console.error("Email not sent", res.status, (await res.text()).slice(0, 300));
      return false;
    }
    return true;
  } catch (error) {
    console.error("Email not sent", error);
    return false;
  }
}
