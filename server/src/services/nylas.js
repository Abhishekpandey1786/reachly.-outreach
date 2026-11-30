import axios from 'axios';
const base = process.env.NYLAS_API_BASE || 'https://api.us.nylas.com/v3';
export async function sendNylasEmail({ grantId, to, subject, body }) {
  if (process.env.DRY_RUN !== 'false') return { simulated: true, id: `dry_${Date.now()}`, threadId: 'dry-run-thread' };
  if (!process.env.NYLAS_API_KEY || !grantId) throw new Error('Nylas API key or mailbox grant is missing');
  const { data } = await axios.post(`${base}/grants/${grantId}/messages/send`, { to: [{ email: to }], subject, body }, { headers: { Authorization: `Bearer ${process.env.NYLAS_API_KEY}`, 'Content-Type': 'application/json' } });
  return { simulated: false, id: data.data?.id, threadId: data.data?.thread_id };
}
export function nylasAuthUrl(state) {
  const params = new URLSearchParams({ client_id: process.env.NYLAS_CLIENT_ID || '', redirect_uri: process.env.NYLAS_CALLBACK_URI || '', response_type: 'code', access_type: 'offline', state });
  return `https://api.us.nylas.com/v3/connect/auth?${params}`;
}
