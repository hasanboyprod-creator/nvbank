// Telegram Mini App foydalanuvchisini tekshirish: POST /api/auth { initData }
const { verifyInitData } = require('./_tg');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const result = verifyInitData(body.initData);
  if (!result) return res.status(401).json({ ok: false, error: 'initData yaroqsiz' });
  res.status(200).json({ ok: true, user: result.user });
};
