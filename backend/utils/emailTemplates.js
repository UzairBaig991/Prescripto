export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const wrapEmailTemplate = (title, bodyHtml) => `
  <div style="font-family: Arial, Helvetica, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; color: #1f2937;">
    <div style="background: #5f6FFF; padding: 20px 24px; color: #ffffff;">
      <h2 style="margin: 0; font-size: 20px;">Prescripto Healthcare</h2>
      <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">${escapeHtml(title)}</p>
    </div>
    <div style="padding: 24px; line-height: 1.6; font-size: 14px;">
      ${bodyHtml}
    </div>
    <div style="background: #f9fafb; padding: 14px 24px; font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb;">
      This is an automated message from Prescripto Healthcare. Please do not share sensitive passwords over email.
    </div>
  </div>
`;
