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
