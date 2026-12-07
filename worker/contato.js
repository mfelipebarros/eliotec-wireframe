// Cloudflare Worker: recebe o formulário de contato do site e envia por e-mail via Resend.
// Segredo necessário (Settings > Variables and Secrets): RESEND_API_KEY
const ORIGENS = ["https://eliotec.com.br", "https://www.eliotec.com.br"];
const PARA = "contato@eliotec.com.br";
const DE = "Site Eliotec <site@send.eliotec.com.br>";

const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const cut = (s, n) => String(s || "").trim().slice(0, n);

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGENS.includes(origin) ? origin : ORIGENS[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };
    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return json({ ok: false }, 405);
    if (!ORIGENS.includes(origin)) return json({ ok: false }, 403);

    let d;
    try { d = await req.json(); } catch { return json({ ok: false }, 400); }

    // honeypot: robôs preenchem, pessoas não
    if (d.website) return json({ ok: true });

    const nome = cut(d.nome, 120), telefone = cut(d.telefone, 40), email = cut(d.email, 160);
    const cidade = cut(d.cidade, 120), tipo = cut(d.tipo, 120), mensagem = cut(d.mensagem, 4000);
    if (!nome || !telefone) return json({ ok: false, erro: "Informe nome e telefone." }, 422);
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    const html = `<h2>Novo contato pelo site</h2>
<p><b>Nome:</b> ${esc(nome)}<br><b>Telefone/WhatsApp:</b> ${esc(telefone)}<br><b>E-mail:</b> ${esc(email) || "—"}<br>
<b>Cidade/bairro:</b> ${esc(cidade) || "—"}<br><b>Atendimento:</b> ${esc(tipo) || "—"}</p>
<p><b>Mensagem:</b><br>${esc(mensagem).replace(/\n/g, "<br>") || "—"}</p>`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: DE,
        to: [PARA],
        subject: `Contato pelo site: ${nome} (${tipo || "geral"})`,
        html,
        ...(emailOk ? { reply_to: email } : {}),
      }),
    });
    if (!r.ok) return json({ ok: false, erro: "Falha ao enviar." }, 502);
    return json({ ok: true });
  },
};
