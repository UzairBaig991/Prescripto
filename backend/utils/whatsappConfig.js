const DEFAULT_COUNTRY_CODE = '92';

export const normalizeWhatsAppPhone = (rawPhone, defaultCountryCode = DEFAULT_COUNTRY_CODE) => {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/[^\d]/g, '');
  if (!digits || /^0+$/.test(digits)) return '';

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length >= 10 && digits.length <= 12) {
    digits = `${defaultCountryCode}${digits.slice(1)}`;
  }

  if (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits)) {
    return '';
  }
  return digits;
};

export const isWhatsAppCloudConfigured = () =>
  Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN);

export const buildWhatsAppDeepLink = (phone, message) => {
  const normalized = normalizeWhatsAppPhone(phone, process.env.DEFAULT_COUNTRY_CODE || DEFAULT_COUNTRY_CODE);
  const encoded = encodeURIComponent(String(message || '').trim());
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
};

export const sendWhatsAppMessage = async (rawPhone, message) => {
  const normalized = normalizeWhatsAppPhone(rawPhone, process.env.DEFAULT_COUNTRY_CODE || DEFAULT_COUNTRY_CODE);
  const deepLink = buildWhatsAppDeepLink(normalized, message);

  if (!normalized || !isWhatsAppCloudConfigured()) {
    return {
      sent: false,
      mode: 'deep_link',
      phone: normalized,
      deepLink,
    };
  }

  try {
    const endpoint = `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: normalized,
        type: 'text',
        text: { body: String(message || '').slice(0, 1000) },
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error('WhatsApp Cloud API error:', errorBody);
      return { sent: false, mode: 'deep_link', phone: normalized, deepLink, reason: errorBody };
    }

    return { sent: true, mode: 'cloud_api', phone: normalized, deepLink };
  } catch (error) {
    console.error('WhatsApp Cloud API request failed:', error.message);
    return { sent: false, mode: 'deep_link', phone: normalized, deepLink, reason: error.message };
  }
};
