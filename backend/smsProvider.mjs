/**
 * Plug-and-play SMS OTP Gateway Dispatcher for RPM DScheduling.
 * Supports:
 *  - twilio    (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER)
 *  - fast2sms  (FAST2SMS_API_KEY — India)
 *  - msg91     (MSG91_AUTH_KEY, MSG91_TEMPLATE_ID — India DLT)
 *  - dev       (No external SMS call; uses dev testing OTP)
 */

export async function sendOtpSms(normalizedPhone, otpCode) {
  const provider = String(process.env.SMS_PROVIDER || 'dev').toLowerCase().trim();

  if (provider === 'dev' || !provider) {
    return { sent: true, provider: 'dev', simulated: true };
  }

  // 1. Twilio SMS API
  if (provider === 'twilio') {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER;
    if (!sid || !token || !from) {
      throw new Error('Twilio SMS is selected but TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, or TWILIO_FROM_NUMBER is missing in .env.');
    }
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const body = new URLSearchParams({
      To: normalizedPhone,
      From: from,
      Body: `Your RPM DScheduling verification OTP is ${otpCode}. Valid for 5 minutes. Do not share this code.`,
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || `Twilio SMS failed (HTTP ${res.status})`);
    }
    return { sent: true, provider: 'twilio', messageId: data.sid, simulated: false };
  }

  // 2. Fast2SMS (India)
  if (provider === 'fast2sms') {
    const apiKey = process.env.FAST2SMS_API_KEY;
    if (!apiKey) {
      throw new Error('Fast2SMS is selected but FAST2SMS_API_KEY is missing in .env.');
    }
    const tenDigit = normalizedPhone.replace(/^\+91/, '').replace(/[^\d]/g, '').slice(-10);
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: otpCode,
        numbers: tenDigit,
      }),
    });
    const data = await res.json();
    if (!res.ok || data?.return === false) {
      throw new Error(data?.message?.[0] || data?.message || `Fast2SMS failed (HTTP ${res.status})`);
    }
    return { sent: true, provider: 'fast2sms', messageId: data.request_id, simulated: false };
  }

  // 3. MSG91 (India DLT)
  if (provider === 'msg91') {
    const authKey = process.env.MSG91_AUTH_KEY;
    const templateId = process.env.MSG91_TEMPLATE_ID;
    if (!authKey || !templateId) {
      throw new Error('MSG91 is selected but MSG91_AUTH_KEY or MSG91_TEMPLATE_ID is missing in .env.');
    }
    const mobileNoPlus = normalizedPhone.replace(/^\+/, '');
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: authKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile: mobileNoPlus,
        otp: otpCode,
      }),
    });
    const data = await res.json();
    if (!res.ok || data?.type === 'error') {
      throw new Error(data?.message || `MSG91 failed (HTTP ${res.status})`);
    }
    return { sent: true, provider: 'msg91', messageId: data.request_id, simulated: false };
  }

  throw new Error(`Unsupported SMS_PROVIDER "${provider}". Use dev, twilio, fast2sms, or msg91.`);
}
