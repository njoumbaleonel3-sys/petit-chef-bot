const express = require('express');
const app = express();
app.use(express.json());

// NE RIEN METTRE ICI - Render donne les secrets en arriere-plan
// Tu ne tapes jamais ton token ici, jamais dans GitHub, jamais dans le chat
const TOKEN_META = process.env.TOKEN_META;
const PHONE_ID = process.env.PHONE_ID;
const VERIFY_TOKEN = "petit-chef-123";

let connectes = {};
let conversations = [];
let totalMessages = 0;
let modeParNumero = {};

async function envoyerWhatsApp(numeroClient, texte) {
  try {
    await fetch("https://graph.facebook.com/v21.0/" + PHONE_ID + "/messages", {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + TOKEN_META, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: numeroClient, text: { body: texte } })
    });
  } catch(e) { console.log("Erreur envoi", e); }
}

app.get('/webhook', (req, res) => {
  if (req.query['hub.verify_token'] === VERIFY_TOKEN) return res.send(req.query['hub.challenge']);
  res.sendStatus(403);
});

app.post('/webhook', async (req, res) => {
  try {
    const value = req.body.entry?.[0]?.changes?.[0]?.value;
    const msg = value?.messages?.[0];
    if (msg && value?.messages) {
      const numeroClient = msg.from;
      const texte = msg.text?.body || "";
      totalMessages++;
      const mode = modeParNumero[msg.to] || 'bot';
      conversations.push({ nom: numeroClient, last: texte, statut: mode === 'bot' ? 'IA - Repondu' : 'Toi - Tu reponds' });
      if (mode === 'bot') {
        await envoyerWhatsApp(numeroClient, "Bonjour, ici Petit Chef Bot. Merci : " + texte + ". La patronne te repond tres vite.");
      }
    }
  } catch(e) { console.log(e); }
  res.sendStatus(200);
});

app.get('/auth/callback', async (req, res) => {
  const numero = req.query.state || "inconnu";
  connectes[numero] = true;
  res.send("<h1>WhatsApp Connecte ! Tu peux revenir dans l appli Petit Chef Bot.</h1>");
});

app.get('/status', (req, res) => {
  res.json({ connecte: !!connectes[req.query.numero] });
});

app.get('/conversations', (req, res) => {
  res.json({ conversations: conversations, stats: { total: totalMessages, auto: 100, temps: '2s' } });
});

app.post('/mode', (req, res) => {
  modeParNumero[req.body.numeroBot] = req.body.mode;
  res.json({ ok: true });
});

app.post('/send', async (req, res) => {
  await envoyerWhatsApp(req.body.numeroClient, req.body.message);
  res.json({ ok: true });
});

app.post('/chat', (req, res) => {
  res.json({ reponse: "Merci " + (req.body.nom || "") + ", j ai bien recu : " + req.body.message + ". La patronne te repond tres vite." });
});

app.get('/', (req, res) => res.send("Petit Chef Bot Serveur OK"));

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log("Serveur lance sur " + PORT));
