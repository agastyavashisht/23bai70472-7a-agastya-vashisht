export function teacherCode(value) {
  return /^[A-Z2-9]{26}$/.test(value || "") ? value : "";
}
export function invitationMessage(result) {
  if (result.delivery === "demo") return "Preview only. No email was sent.";
  if (result.delivery === "sent") return "Invitation email sent to " + result.email + ".";
  if (result.delivery === "emailLink") return "Sign-in link sent to " + result.email + ".";
  return "Invitation saved. Email delivery could not be confirmed. Copy the link or try sending again.";
}
export async function completeDelivery(result, origin, sendLink) {
  if (result.delivery !== "firebase") return result;
  try {
    if (!teacherCode(result.code)) throw Error("Invalid invitation.");
    await sendLink(result.email, {
      url: origin + "/invite?invite=" + result.code,
      handleCodeInApp: true,
    });
    return { ...result, delivery: "emailLink" };
  } catch {
    return { ...result, delivery: "failed" };
  }
}

export function invitationCode(value) {
  return teacherCode(value) || (/^[A-Z2-9]{8}$/.test(value || "") ? value : "");
}

export function studentMessage(mail) {
  if (!mail) return "Student list saved. Email is unavailable. Copy and share the class link.";
  if (!mail.count) return "Access updated. These students have already joined.";
  const summary = "Email service accepted " + mail.accepted + " of " + mail.count + " invitations.";
  if (!mail.failed.length) return summary + " Ask students to check their inbox and spam folder.";
  return summary + (mail.limited ? " Email limit reached." : "") +
    " Copy the class link or resend to " + mail.failed.slice(0, 3).join(", ") +
    (mail.failed.length > 3 ? " and " + (mail.failed.length - 3) + " more." : ".");
}

export async function completeStudentDelivery(mail, origin, sendLink) {
  if (mail?.delivery !== "firebase") return mail;
  const { code, recipients } = mail;
  const failed = [];
  let limited = false;
  for (const email of recipients) {
    if (limited || !/^[A-Z2-9]{8}$/.test(code)) {
      failed.push(email);
      continue;
    }
    try {
      await sendLink(email, { url: origin + "/invite?invite=" + code, handleCodeInApp: true });
    } catch (err) {
      failed.push(email);
      limited = ["auth/too-many-requests", "auth/quota-exceeded"].includes(err?.code);
    }
  }
  return { count: recipients.length, accepted: recipients.length - failed.length, failed, limited };
}
