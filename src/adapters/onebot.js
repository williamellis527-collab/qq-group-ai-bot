const apiBase = (process.env.ONEBOT_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
async function callApi(action, params) {
  const response = await fetch(`${apiBase}/${action}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(process.env.ONEBOT_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.ONEBOT_ACCESS_TOKEN}` } : {})
    },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`OneBot API ${action} failed: HTTP ${response.status}`);
  const data = await response.json();
  if (data.status === 'failed') throw new Error(data.message || `OneBot API ${action} failed`);
  return data;
}
export const sendGroupMessage = (group_id, message) => callApi('send_group_msg', { group_id, message });
export const sendPrivateMessage = (user_id, message) => callApi('send_private_msg', { user_id, message });
