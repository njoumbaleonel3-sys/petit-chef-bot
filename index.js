const express = require('express');
const axios = require('axios');
const app = express();
app.use(express.json());

const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "petitchef123";
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('WEBHOOK VERIFIE');
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

app.post('/webhook', async (req, res) => {
  try {
    const entry = req.body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const message = value?.messages?.[0];
    if (!message || message.type !== 'text') return res.sendStatus(200);

    const from = message.from;
    const text = message.text.body;
    console.log('Message reçu de ' + from + ' : ' + text);

    console.log('Appel Gemini...');
    const geminiRes = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        contents: [{ parts: [{ text: `Tu es Petit Chef, l'assistant WhatsApp d'un restaurant international. Tu réponds court, gentil, en français simple. Tu aides à commander, donner le menu, les prix, les horaires. Message du client: ${text}` }] }]
      }
    );

    const reply = geminiRes.data.candidates[0].content.parts[0].text;
    console.log('Réponse Gemini : ' + reply);

    console.log('Envoi WhatsApp à ' + from + '...');
    await axios.post(
      `https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: "whatsapp",
        to: from,
        type: "text",
        text: { body: reply }
      },
      { headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' } }
    );

    console.log('Envoyé OK à ' + from);
    res.sendStatus(200);
  } catch (e) {
    console.error('ERREUR ENVOI :', e.response?.data || e.message);
    res.sendStatus(200);
  }
});

app.get('/', (req, res) => res.send('Petit Chef Bot est en ligne !'));

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log('Serveur Petit Chef Bot sur port ' + PORT));
