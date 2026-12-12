export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.AUTH_FROM_EMAIL);
}

export async function sendVerifyCode(to: string, code: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.AUTH_FROM_EMAIL;
  if (!key || !from) return false;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Код подтверждения МойКадр",
        text: `Код подтверждения: ${code}\nОн действует 20 минут. Если вы не регистрировались, ничего делать не нужно.`,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
