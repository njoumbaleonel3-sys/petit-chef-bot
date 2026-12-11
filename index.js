const express = require('express');
const app = express();
app.use(express.json());

const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "petitchef123";
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN; // Ton Token temporaire Meta
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID; // Ton Phone Number ID
const GEMINI_KEY = process.env.GEMINI_KEY; // Ta clé Gemini

// 1. Meta vérifie ton serveur
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('WEBHOOK VÉRIFIÉ');
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// 2. Recevoir le message WhatsApp
app.post('/webhook', async (req, res) => {
  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const message = value?.messages?.[0];

    if (message && message.type === 'text') {
      const from = message.from; // Numéro du client
      const text = message.text.body;
      console.log('Message reçu de', from, ':', text);

      // RÈGLE : PRIVÉ OUI, GROUPE NON
      // Si c'est un groupe, Meta ne l'envoie pas ici en test, on ne répond pas.

      // 3. Demander à Gemini
      const reponseIA = await demanderAGemini(text, from);

      // 4. Renvoyer sur WhatsApp
      await envoyerWhatsApp(from, reponseIA);
    }
    res.sendStatus(200);
  } catch (e) {
    console.log('Erreur webhook', e);
    res.sendStatus(200);
  }
});

async function demanderAGemini(messageClient, nomClient) {
  try {
    const prompt = `Tu es Petit Chef Bot, sécuritaire WhatsApp Business, international. Réponds en français simple, poli, chaleureux. Tu réponds si c'est urgent quand la patronne n'est pas là. Client: ${nomClient}. Message: ${messageClient}. Réponds en 2-3 phrases max.`;
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    const data = await r.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "Merci, la patronne te répond très vite.";
  } catch (e) { return "Merci, j'ai bien reçu, la patronne te répond dans un instant."; }
}

async function envoyerWhatsApp(to, texte) {
  await fetch(`https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: to, type: 'text', text: { body: texte } })
  });
}

app.get('/', (req, res) => res.send('Petit Chef Bot - Serveur OK'));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Serveur Petit Chef Bot sur port', PORT));
