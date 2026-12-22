import { frontendOrigins } from "./frontendOrigins.js";

// Use the stored invitation, never an address, redirect or HTML supplied by the client.
export async function deliverInvitation(invite, env, send = fetch) {
  if (!env.RESEND_API_KEY && !env.INVITE_FROM) return "firebase";
  const origins = frontendOrigins(env);
  const origin = env.INVITE_ORIGIN || (Array.isArray(origins) && origins.find((s) => s.startsWith("https://")));
  if (!env.RESEND_API_KEY || !env.INVITE_FROM || !Array.isArray(origins) ||
      !origins.includes(origin) || !/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin) ||
      !/^[A-Z2-9]{26}$/.test(invite.code)) return "failed";
  const link = origin + "/invite#" + invite.code;
  const name = invite.workspace.replace(/\s+/g, " ").trim();
  const safe = name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const details = "Use this email address to create an account or sign in. The invitation works once and expires in seven days.";
  const footer = "If you didn’t expect this invitation, you can ignore it.";
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": "edcue-teacher-" + invite.code,
      },
      body: JSON.stringify({
        from: env.INVITE_FROM, to: [invite.email],
        subject: "Your EdCue teacher invitation",
        text: ["Join " + name + " as a teacher", details, "Accept invitation", link, footer].join("\n\n"),
        html: '<div style="font:16px/1.6 Arial,sans-serif;color:#183c32;max-width:520px;margin:auto;padding:24px">' +
          '<strong style="color:#13745e;font-size:22px">EdCue</strong>' +
          '<h1 style="font-size:24px">Join ' + safe + ' as a teacher</h1><p>' + details +
          '</p><p style="margin:26px 0"><a href="' + link +
          '" style="background:#205e4d;color:white;padding:13px 20px;text-decoration:none;border-radius:8px">Accept invitation</a></p>' +
          '<p style="font-size:13px;color:#52675f">' + footer + '</p></div>',
      }),
    });
    return response.ok && (await response.json()).id ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
