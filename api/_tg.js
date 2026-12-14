// Umumiy Telegram yordamchi funksiyalari
const crypto = require('crypto');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';

function appUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL_URL) return 'https://' + process.env.VERCEL_URL;
  return 'https://' + (req && req.headers.host);
}

// Webhook so'rovlarini tekshirish uchun maxfiy kalit (tokendan hosil qilinadi)
function webhookSecret() {
  return crypto.createHash('sha256').update('nvbank:' + TOKEN).digest('hex').slice(0, 48);
}

async function tg(method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  return r.json();
}

// Telegram WebApp initData imzosini tekshirish
function verifyInitData(initData, maxAgeSec = 86400) {
  if (!initData || !TOKEN) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  const calc = crypto.createHmac('sha256', secret).update(dataCheck).digest('hex');
  if (calc.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))) return null;
  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;
  try {
    return { user: JSON.parse(params.get('user') || 'null'), auth_date: authDate };
  } catch {
    return null;
  }
}

module.exports = { TOKEN, appUrl, webhookSecret, tg, verifyInitData };
