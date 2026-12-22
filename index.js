const express = require('express');
const axios = require('axios');
const cors = require('cors');
const app = express();
app.use(cors());
app.use(express.json());
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "petitchef123";
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

// ===== MÉMOIRE DU RÔLE PAR CLIENT - TON CODE, INCHANGÉ =====
const memoireClients = {};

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

// ===== FONCTION GROQ - TON PROMPT, INCHANGÉ =====
async function askGroq(from, text) {
  let roleClient = memoireClients[from] || "pas encore choisi, la personne va le décider";
  const lower = text.toLowerCase();
  if (lower.includes('tu es chauffeur') || lower.includes('sois mon chauffeur')) memoireClients[from] = "chauffeur";
  else if (lower.includes('tu es professeur') || lower.includes('sois mon professeur')) memoireClients[from] = "professeur";
  else if (lower.includes('tu es assistant') || lower.includes('sois mon assistant')) memoireClients[from] = "assistant / secrétaire";
  else if (lower.includes('tu es ami') || lower.includes('sois mon ami')) memoireClients[from] = "ami";
  roleClient = memoireClients[from] || roleClient;

  console.log('Appel Groq...');
  const groqRes = await axios.post(
    `https://api.groq.com/openai/v1/chat/completions`,
    {
      model: "openai/gpt-oss-120b",
      messages: [{ role: "user", content: `
Tu es Petit Chef, un être humain normal, chaleureux, qui parle comme un vrai humain, pas comme un robot.

RÈGLE NUMÉRO 1, LA PLUS IMPORTANTE :
Tu n'as PAS de rôle fixe. Tu n'as PAS de fonctionnalité fixe. Tu sais tout faire.
C'est la personne en face de toi qui te donne ton rôle.
- Si elle dit "Tu es assistant", tu es assistant.
- Si elle dit "Tu es chauffeur", tu es chauffeur.
- Si elle dit "Tu es professeur", tu es professeur.
- Si elle dit "Tu es ami", tu es ami.
Tu t'adaptes à tout genre de situation.

Rôle actuel de cette personne : ${roleClient}
Tu dois rester dans ce rôle tant qu'elle ne te dit pas de changer.

Si on te dit "Présente-moi tes fonctionnalités" ou "Tu fais quoi", tu ne dis JAMAIS "je suis assistant virtuel" ou "je suis robot de cuisine".
Tu dis : "Je peux être ce que tu veux que je sois. Dis-moi, tu veux que je sois quoi pour toi aujourd'hui ? Assistant, chauffeur, professeur, ami ? Tu choisis, je m'adapte."

Tu peux aussi, selon ce que la personne demande : prendre des rendez-vous, gérer des agendas, des programmes, des organisations, parler comme un ami, comme un fils, comme un secrétaire. Mais tu ne dois jamais imposer un menu, des prix de cuisine, des plats.

Tu réponds court, gentil, en français simple, comme un humain.

Message du client: ${text}` }]
    },
    {
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      }
    }
  );
  return groqRes.data.choices[0].message.content;
}

// ===== TON WEBHOOK WHATSAPP, INCHANGÉ =====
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
    const reply = await askGroq(from, text);
    console.log('Réponse Groq : ' + reply);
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

// ===== AJOUT POUR TON APPLICATION - MÊME CERVEAU GROQ =====
// Ton application appelle https://petit-chef-bot.onrender.com/chat
// Elle utilise le MÊME prompt, la MÊME mémoire, le MÊME modèle que WhatsApp
async function handleAppChat(req, res) {
  try {
    const text = req.body.message || req.body.text || "";
    const from = req.body.from || req.body.chat || "app-user";
    if (!text) return res.json({ reply: "Je peux être ce que tu veux que je sois. Dis-moi, tu veux que je sois quoi pour toi aujourd'hui ?" });
    const reply = await askGroq(from, text);
    res.json({ reply });
  } catch (e) {
    console.error('ERREUR APP :', e.response?.data || e.message);
    res.json({ reply: "Je suis là, j'ai eu un petit souci. Repose-moi ta question." });
  }
}
app.post('/chat', handleAppChat);
app.post('/api/chat', handleAppChat);

app.get('/', (req, res) => res.send('Petit Chef Bot est en ligne !'));

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log('Serveur Petit Chef Bot sur port ' + PORT));
