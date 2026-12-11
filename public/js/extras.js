/* Hotel Meridian v2 – extras de qualidade de vida (carregado depois de app.js). */
let CUP = null, PX = null;
const dl = (data, name, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; a.click(); };
const FCP = [['codigo', 'Código do cupom', 'text'], ['percentual', 'Desconto (%)', 'number'], ['validade', 'Válido até', 'date'], ['usos_max', 'Limite de usos', 'number'], ['ativo', 'Cupom ativo', 'check']];
COL.cupons = [['Código', r => esc(r.codigo)], ['Desconto', r => r.percentual + '%'], ['Validade', r => fd(r.validade)], ['Usos', r => `${r.usos}/${r.usos_max}`], ['Situação', r => r.ativo ? 'Ativo' : 'Inativo']];
COL.auditoria = [['Quando', r => esc(r.quando)], ['Ação administrativa', r => esc(r.acao)]];

/* Cartão do quarto: nota, comodidades e botão de detalhes */
card = function (r) {
  const n = S.en && S.sa ? nights(S.en, S.sa) : 0, am = (r.comodidades || '').split('|').filter(Boolean);
  return `<article class="card"><div class="ph">${r.imagem ? `<img src="${esc(r.imagem)}" alt="Quarto ${esc(r.numero)}" loading="lazy" onerror="this.remove()">` : ''}<span class="tag">${esc(r.categoria)}</span><button class="fav${P.fav.includes(r.id) ? ' on' : ''}" onclick="fav(${r.id},this)" aria-label="Favoritar quarto ${esc(r.numero)}">♥</button></div>
  <div class="cb"><div class="row"><h3>Quarto ${esc(r.numero)}</h3>${r.nota ? `<span class="star" title="${r.avaliacoes} avaliações">★ ${r.nota}</span>` : ''}</div><p>${esc(r.descricao)}</p>
  <div class="chips">${am.slice(0, 4).map(a => `<span>${esc(a)}</span>`).join('')}${am.length > 4 ? `<span>+${am.length - 4}</span>` : ''}</div>
  <div class="foot"><div><b>${brl(r.preco)}</b><small>por noite${n > 0 ? `, ${n} noite(s): ${brl(n * r.preco)}` : ''}</small></div><div class="acts"><button class="btn alt" onclick="detalhes(${r.id})">Detalhes</button><button class="btn" onclick="add(${r.id})">Reservar</button></div></div></div></article>`;
};
async function detalhes(id) {
  const r = ROOMS[id]; let a = []; try { a = await api('/avaliacoes?quarto=' + id); } catch { }
  dlg(`<div class="dh"><h3>Quarto ${esc(r.numero)}</h3><button class="x" onclick="closeDlg()" aria-label="Fechar">×</button></div>${r.imagem ? `<img class="big" src="${esc(r.imagem)}" alt="" onerror="this.remove()">` : ''}<p>${esc(r.descricao)}</p>
  <div class="chips">${(r.comodidades || '').split('|').filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}</div><p>Até ${r.capacidade} hóspedes. <b>${brl(r.preco)}</b> por noite.</p><h4>Avaliações dos hóspedes</h4>
  ${a.map(x => `<div class="rev"><b>${'★'.repeat(x.nota)}</b> ${esc(x.nome)}<p>${esc(x.comentario)}</p></div>`).join('') || '<p class="empty">Ainda sem avaliações.</p>'}<button class="btn full" onclick="closeDlg();add(${id})">Reservar este quarto</button>`, 'wide');
}
async function reviews() {
  let L = []; try { L = await api('/avaliacoes'); } catch { } if (!$('#grid')) return;
  $('#view').insertAdjacentHTML('beforeend', `<section class="wrap"><div class="promo"><div><h3>Primeira reserva com 10% de desconto</h3><p>Use o cupom <b>BEMVINDO10</b> no carrinho. Cancelamento gratuito enquanto a reserva estiver pendente ou confirmada.</p></div></div>
  ${L.length ? `<h2>O que os hóspedes dizem</h2><div class="revs">${L.slice(0, 6).map(a => `<div class="card"><b class="star">${'★'.repeat(a.nota)}</b><p>${esc(a.comentario)}</p><small>${esc(a.nome)}, quarto ${esc(a.numero)}</small></div>`).join('')}</div>` : ''}</section>`);
}

/* Carrinho com cupom, resumo de preço e esvaziar */
showCart = function () {
  const sub = i => nights(i.entrada, i.saida) * i.preco, tot = cart.reduce((s, i) => s + sub(i), 0), ds = CUP ? Math.round(tot * CUP.percentual) / 100 : 0;
  dlg(`<div class="dh"><h3>Seu carrinho</h3><button class="x" onclick="closeDlg()" aria-label="Fechar">×</button></div>${cart.map((i, k) => {
    const n = nights(i.entrada, i.saida);
    return `<div class="cart-stay"><div class="cart-stay-head"><div><small>Quarto ${esc(i.numero)}</small><b>${esc(i.categoria)}</b></div><button class="x" onclick="rmv(${k})" aria-label="Remover quarto">×</button></div><div class="cart-stay-dates"><div><span>Check-in</span><b>${fd(i.entrada)}</b></div><span class="stay-arrow">→</span><div><span>Check-out</span><b>${fd(i.saida)}</b></div></div><div class="cart-stay-foot"><span>${n} ${n == 1 ? 'noite' : 'noites'}</span><b>${brl(sub(i))}</b></div></div>`;
  }).join('') || '<p class="empty">Seu carrinho está vazio. Escolha um quarto no catálogo.</p>'}
  ${cart.length ? `<form class="inline" onsubmit="cupom(event);return false"><input id="cp2" placeholder="Cupom de desconto" value="${CUP ? esc(CUP.codigo) : ''}" aria-label="Cupom"><button class="btn alt">Aplicar</button></form>` : ''}
  ${CUP && cart.length ? `<div class="ci"><span>Desconto de ${CUP.percentual}%</span><b>- ${brl(ds)}</b></div>` : ''}<div class="tt"><span>Total</span><b>${brl(tot - ds)}</b></div>
  <button class="btn full" ${cart.length ? '' : 'disabled'} onclick="checkout()">Continuar para os dados</button>${cart.length ? '<button class="btn alt full" onclick="cart=[];CUP=null;sc();showCart()">Esvaziar carrinho</button>' : ''}`, 'drawer');
};
async function cupom(e) { try { CUP = await api('/cupom?codigo=' + encodeURIComponent($('#cp2').value)); toast('Cupom aplicado!'); } catch (x) { CUP = null; toast(x.message, 1); } showCart(); }
checkout = function () { // lembra os dados do hóspede e o código da última reserva neste navegador
  form('Dados do hóspede', [['nome', 'Nome completo', 'text'], ['email', 'E-mail', 'email'], ['telefone', 'Telefone (opcional)', 'tel', null, 0]], JSON.parse(localStorage.getItem('guest') || '{}'), async v => {
    const r = await api('/pedidos', 'POST', { cliente: v, cupom: CUP && CUP.codigo, itens: cart.map(({ quarto_id, entrada, saida }) => ({ quarto_id, entrada, saida })) });
    localStorage.setItem('guest', JSON.stringify(v)); localStorage.setItem('last', JSON.stringify({ id: r.id, email: v.email })); cart = []; CUP = null; sc();
    dlg(`<div class="ok"><h3>Reserva registrada!</h3><p>Seu código é <b>#${r.id}</b>. Guardamos o código neste navegador para acompanhar com um clique.</p><button class="btn alt" onclick="navigator.clipboard&&navigator.clipboard.writeText('${r.id}');toast('Código copiado.')">Copiar código</button> <a class="btn" href="#/acompanhar" onclick="closeDlg()">Acompanhar agora</a></div>`);
    return false;
  }, 'Confirmar reserva');
};

/* Acompanhamento: preenche sozinho, adiciona ao calendário (.ics) e permite avaliar estadias concluídas */
const _track = track; track = function () { _track(); const l = JSON.parse(localStorage.getItem('last') || 'null'), f = $('#tf'); if (l) { f.elements.id.value = l.id; f.elements.email.value = l.email; f.requestSubmit(); } };
const _api = api; api = async function (u, ...a) { const r = await _api(u, ...a); if (u.startsWith('/acompanhar')) setTimeout(() => trExtras(r), 0); return r; };
function ics() {
  const f = s => s.replace(/-/g, ''), p = PX;
  dl(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Meridian//PT\r\n${p.itens.map(i => `BEGIN:VEVENT\r\nUID:r${p.id}-${i.numero}@meridian\r\nDTSTAMP:${f(hoje)}T000000Z\r\nDTSTART;VALUE=DATE:${f(i.entrada)}\r\nDTEND;VALUE=DATE:${f(i.saida)}\r\nSUMMARY:Hotel Meridian - Quarto ${i.numero}\r\nEND:VEVENT`).join('\r\n')}\r\nEND:VCALENDAR`, `reserva-${p.id}.ics`, 'text/calendar');
}
function trExtras(p) {
  const t = $('#tr'); if (!t) return; PX = p;
  t.insertAdjacentHTML('beforeend', `<p class="acts"><button class="btn alt sm" onclick="ics()">Adicionar ao calendário</button><button class="btn alt sm" onclick="print()">Imprimir comprovante</button></p>`);
  if (p.status != 'Concluído') return;
  t.insertAdjacentHTML('beforeend', `<h4>Avalie sua estadia</h4><form class="inline" id="rf"><select name="q">${p.itens.map(i => `<option value="${i.quarto_id}">Quarto ${esc(i.numero)}</option>`).join('')}</select><select name="n">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)}</option>`).join('')}</select><input name="c" maxlength="400" placeholder="Conte como foi (opcional)"><button class="btn">Enviar</button></form>`);
  $('#rf').onsubmit = async e => { e.preventDefault(); const f = e.target; try { await api('/avaliacoes', 'POST', { id: p.id, email: TR.email, quarto_id: +f.q.value, nota: +f.n.value, comentario: f.c.value }); toast('Obrigado pela avaliação!'); f.reset(); } catch (x) { toast(x.message, 1); } };
}

/* Administração: backup do banco e aba de auditoria somente leitura */
async function backup() { try { const r = await fetch('/api/backup', { headers: { 'x-token': tok } }); if (!r.ok) throw 0; dl(await r.blob(), 'hotel-backup.db'); toast('Backup gerado.'); } catch { toast('Não foi possível gerar o backup.', 1); } }
const _admin = admin; admin = function () { _admin(); const b = $('.bar .btn'); if (tab == 'auditoria' && b) b.remove(); };

/* Atalhos e conforto: "/" busca, "c" carrinho; a saída acompanha a entrada automaticamente */
addEventListener('keydown', e => { if (/input|textarea|select/i.test(e.target.tagName) || e.ctrlKey || e.metaKey || $('#dlg').open) return; if (e.key == '/' && $('#q')) { e.preventDefault(); $('#q').focus(); } if (e.key == 'c') showCart(); });
addEventListener('change', e => {
  if (e.target.id != 'en' || !e.target.value) return; const sa = $('#sa'), d = new Date(e.target.value + 'T12:00'); d.setDate(d.getDate() + 1); const nx = d.toISOString().slice(0, 10);
  sa.min = nx; if (!sa.value || sa.value <= e.target.value) sa.value = nx; load();
});
