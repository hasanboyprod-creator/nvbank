// Bir martalik sozlash: /api/setup
// Webhook, menyu tugmasi (Mini App), buyruqlar va tavsifni o'rnatadi.
const { TOKEN, appUrl, webhookSecret, tg } = require('./_tg');

module.exports = async (req, res) => {
  if (!TOKEN) return res.status(500).json({ ok: false, error: 'TELEGRAM_BOT_TOKEN sozlanmagan' });
  const url = appUrl(req);

  const results = {};
  results.webhook = await tg('setWebhook', {
    url: `${url}/api/bot`,
    secret_token: webhookSecret(),
    allowed_updates: ['message'],
    drop_pending_updates: true,
  });
  results.menuButton = await tg('setChatMenuButton', {
    menu_button: { type: 'web_app', text: 'Bank', web_app: { url } },
  });
  results.commands = await tg('setMyCommands', {
    commands: [
      { command: 'start', description: 'Boshlash' },
      { command: 'app', description: 'Ilovani ochish' },
      { command: 'help', description: 'Yordam' },
    ],
  });
  results.description = await tg('setMyDescription', {
    description: "NV Bank — premium raqamli bank. Kartalar, o'tkazmalar, avtomatik to'lovlar va tahlil bitta Mini App'da.",
  });
  results.shortDescription = await tg('setMyShortDescription', {
    short_description: 'Premium raqamli bank — Telegram ichida',
  });

  const ok = Object.values(results).every((r) => r && r.ok);
  res.status(ok ? 200 : 500).json({ ok, appUrl: url, results });
};
