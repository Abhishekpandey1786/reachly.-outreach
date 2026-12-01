import axios from 'axios';

const BASE_URL = (
  process.env.NYLAS_API_BASE || 'https://api.us.nylas.com/v3'
).replace(/\/+$/, '');

export async function sendNylasEmail({
  grantId,
  to,
  subject,
  body
}) {
  // Simulation mode: no actual email is sent.
  if (process.env.DRY_RUN !== 'false') {
    console.log(`[DRY RUN] Email to ${to}`);

    return {
      simulated: true,
      id: `dry_${Date.now()}`,
      threadId: 'dry-run-thread'
    };
  }

  if (!process.env.NYLAS_API_KEY) {
    throw new Error('NYLAS_API_KEY is missing');
  }

  if (!grantId) {
    throw new Error('Mailbox grantId is missing');
  }

  if (!to || !subject || !body) {
    throw new Error('Recipient, subject and body are required');
  }

  try {
    const response = await axios.post(
      `${BASE_URL}/grants/${grantId}/messages/send`,
      {
        to: [{ email: to }],
        subject,
        body
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.NYLAS_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 30000
      }
    );

    const message = response.data?.data;

    if (!message?.id) {
      throw new Error('Nylas returned no message ID');
    }

    console.log(`Email sent successfully to ${to}`);

    return {
      simulated: false,
      id: message.id,
      threadId: message.thread_id || null
    };
  } catch (error) {
    console.error(
      'NYLAS SEND ERROR:',
      error.response?.data || error.message
    );

    throw new Error(
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Nylas email send failed'
    );
  }
}