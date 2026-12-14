// Markaziy bank (cbu.uz) valyuta kurslari: GET /api/rates
module.exports = async (req, res) => {
  try {
    const r = await fetch('https://cbu.uz/uz/arkhiv-kursov-valyut/json/', { headers: { Accept: 'application/json' } });
    const list = await r.json();
    const pick = (ccy) => {
      const x = list.find((e) => e.Ccy === ccy);
      return x ? { cb: parseFloat(x.Rate), diff: parseFloat(x.Diff), date: x.Date } : null;
    };
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    res.status(200).json({ ok: true, src: 'CBU', USD: pick('USD'), EUR: pick('EUR') });
  } catch (e) {
    res.status(200).json({ ok: false, error: 'Kurslarni olib bo\'lmadi' });
  }
};
