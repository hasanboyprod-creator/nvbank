# NV Bank — Telegram Mini App

Bank amallarini avtomatlashtiruvchi premium web ilova (qora · tillo · to'q ko'k).
Build talab qilmaydi: toza HTML/CSS/JS + Vercel serverless funksiyalar.

Bot: **@nvbankk_bot**

## Imkoniyatlar
- Animatsion splash va PIN-kod bilan kirish (PIN yaratish, 5 ta xato urinishda bloklash, Telegram biometriyasi)
- Kartalar (3D egilish effekti), umumiy balans, kartani muzlatish, yangi virtual karta
- Kartadan kartaga o'tkazma (komissiya hisobi, chek), 12 ta xizmatga to'lov
- **Avtomatlashtirish dvigateli**:
  - Rejalashtirilgan to'lovlar (kunlik / haftalik / oylik)
  - Yaxlitlash jamg'armasi (har xariddagi qoldiq jamg'armaga)
  - Kirimdan foiz ajratish
  - Balans nazorati va kategoriya bo'yicha oylik limit
  - Avtomatika jurnali va bildirishnomalar
- Valyuta: alohida **VISA Dollar (USD)** va **VISA Euro (EUR)** kartalar, Markaziy bank kurslari (`/api/rates`), kartalar orasida ayirboshlash
- 6 ta mavzu: Gavhar (standart), Bordo, Yarim tun, Zumrad, Grafit, Arktika (yorug')
- Yangi yil nashri (1-dekabr — 15-yanvar): qor, gulchambar, countdown, sovg'a yuborish, 2% keshbek
- **AI yordamchi** (Google Gemini): faqat ilova doirasidagi savollarga javob beradi, foydalanuvchi ma'lumotlarini hisobga oladi; AI ishlamasa — oflayn javoblar
- Tahlil: xarajatlar grafigi, kategoriyalar donut diagrammasi, tarix va qidiruv
- Kredit va depozit kalkulyatori, jamg'arma maqsadi
- Telegram: foydalanuvchi ismi/rasmi, `initData` server tomonida HMAC bilan tekshiriladi, haptic, BackButton

## Tuzilma
```
index.html            — ilova
assets/css/style.css  — dizayn va animatsiyalar
assets/js/app.js      — ilova logikasi va avtomatlashtirish
api/bot.js            — Telegram webhook (/start, /app, /help)
api/setup.js          — webhook + menyu tugmasi + buyruqlarni o'rnatish
api/auth.js           — Mini App initData tekshiruvi
api/rates.js          — Markaziy bank valyuta kurslari
api/ai.js             — AI yordamchi (Gemini)
api/_tg.js            — umumiy yordamchilar
```

## Vercel'ga joylash
1. Loyihani GitHub'ga yuklang va [vercel.com/new](https://vercel.com/new) orqali import qiling
   (yoki `npm i -g vercel && vercel --prod`).
2. **Settings → Environment Variables**:
   - `TELEGRAM_BOT_TOKEN` = BotFather bergan token
   - `GEMINI_API_KEY` = Google AI Studio kaliti (AI yordamchi uchun)
   - `APP_URL` (ixtiyoriy) = `https://sizning-domen.vercel.app`
3. Qayta deploy qiling (Redeploy).
4. Brauzerda bir marta oching: `https://sizning-domen.vercel.app/api/setup`
   — `"ok": true` chiqsa, bot ulandi: webhook, «Bank» menyu tugmasi va buyruqlar o'rnatiladi.
5. Telegram'da @nvbankk_bot → `/start` → **«NV Bank ilovasini ochish»**.

> Token kodda saqlanmaydi — faqat Vercel muhit o'zgaruvchisida.

## Eslatma
Ma'lumotlar (kartalar, tranzaksiyalar, qoidalar) hozircha foydalanuvchi qurilmasida `localStorage`da
saqlanadigan demo ma'lumotlardir. Haqiqiy bank bilan ishlash uchun backend, ma'lumotlar bazasi va
bank/protsessing (UZCARD/HUMO) API integratsiyasi kerak bo'ladi.
