import { useEffect, useRef, useState } from "react";

export function verificationError(err) {
  return err?.code === "auth/too-many-requests"
    ? "Too many requests. Please wait a few minutes before trying again."
    : "Could not send the verification email. Check your connection and try again.";
}

export function useVerificationCooldown() {
  const until = useRef(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => {
      setSeconds(Math.max(0, Math.ceil((until.current - Date.now()) / 1000)));
    }, 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  function reserve() {
    if (Date.now() < until.current) return false;
    until.current = Date.now() + 60000;
    setSeconds(60);
    return true;
  }
  return { seconds, reserve };
}
