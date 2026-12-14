// Telegram bot webhook: /api/bot
const { TOKEN, appUrl, webhookSecret, tg } = require('./_tg');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(200).json({ ok: true, info: 'NV Bank bot webhook' });
  if (!TOKEN) return res.status(500).json({ ok: false, error: 'TELEGRAM_BOT_TOKEN sozlanmagan' });
  if (req.headers['x-telegram-bot-api-secret-token'] !== webhookSecret()) {
    return res.status(401).json({ ok: false });
  }

  const update = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  const msg = update.message;
  const url = appUrl(req);
  const openBtn = { text: '🏦 NV Bank ilovasini ochish', web_app: { url } };

  try {
    if (msg && msg.text) {
      const chatId = msg.chat.id;
      const name = (msg.from && msg.from.first_name) || 'mijoz';
      const cmd = msg.text.split(/[\s@]/)[0].toLowerCase();

      if (cmd === '/start' || cmd === '/app') {
        await tg('sendMessage', {
          chat_id: chatId,
          parse_mode: 'HTML',
          text:
            `✨ <b>Assalomu alaykum, ${escapeHtml(name)}!</b>\n\n` +
            `<b>NV Bank</b> — premium raqamli bank.\n\n` +
            `💳 Kartalar va balans\n` +
            `⚡️ Tezkor o'tkazmalar\n` +
            `🤖 Avtomatik to'lovlar va jamg'arma\n` +
            `📊 Xarajatlar tahlili\n` +
            `🧮 Kredit va depozit kalkulyatori\n\n` +
            `Pastdagi tugmani bosing 👇`,
          reply_markup: { inline_keyboard: [[openBtn]] },
        });
      } else if (cmd === '/help') {
        await tg('sendMessage', {
          chat_id: chatId,
          parse_mode: 'HTML',
          text:
            '<b>Buyruqlar:</b>\n/start — boshlash\n/app — ilovani ochish\n/help — yordam\n\n' +
            'Ilovani chap pastdagi <b>«Bank»</b> menyu tugmasi orqali ham ochishingiz mumkin.',
          reply_markup: { inline_keyboard: [[openBtn]] },
        });
      } else {
        await tg('sendMessage', {
          chat_id: chatId,
          text: 'Barcha bank amallari ilova ichida 👇',
          reply_markup: { inline_keyboard: [[openBtn]] },
        });
      }
    }
  } catch (e) {
    console.error(e);
  }
  return res.status(200).json({ ok: true });
};

function escapeHtml(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
