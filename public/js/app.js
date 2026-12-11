/* Hotel Meridian – front-end (JavaScript puro). Consome a API em /api. */
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fd = s => s.split('-').reverse().join('/');
const nights = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), STS = ['Pendente', 'Confirmado', 'Hospedado', 'Concluído'];
let CFG = {}, COM = [], tok = sessionStorage.getItem('tk') || '', cart = JSON.parse(localStorage.getItem('cart') || '[]'), S = {}, cats = [], ROOMS = {}, ROWS = {}, TR = {}, tab = 'painel';

/* ---------- Preferências: tema, cor, texto, densidade, animações e favoritos (salvas no navegador) ---------- */
const ACC = { 'Latão': '#b8903a', Coral: '#d9644a', Esmeralda: '#2e9d6f', Violeta: '#8a6ad6', Oceano: '#2a8fc4' }, TH = ['auto', 'light', 'dark'], THL = { auto: 'Automático', light: 'Claro', dark: 'Escuro' };
const DEF = { theme: 'auto', acc: '#b8903a', fs: 100, dens: 'cozy', motion: 'on', fav: [] };
let P = { ...DEF, ...(() => { try { return JSON.parse(localStorage.getItem('prefs') || '{}'); } catch { return {}; } })() };
function applyP() {
  const r = document.documentElement;
  if (P.theme == 'auto') delete r.dataset.theme; else r.dataset.theme = P.theme;
  r.style.setProperty('--brass', P.acc); r.style.setProperty('--on', onC(P.acc)); r.style.setProperty('--fs', P.fs + '%'); r.dataset.density = P.dens; r.dataset.motion = P.motion;
  $('#themebtn').textContent = { auto: '◐', light: '☀', dark: '☾' }[P.theme]; localStorage.setItem('prefs', JSON.stringify(P));
}
function setP(k, v) { P[k] = v; applyP(); setBody(); }
function resetP() { P = { ...DEF, fav: P.fav }; applyP(); setBody(); }
const setBody = () => { const d = $('#dlg'); if (d.open && $('.set', d)) d.innerHTML = setHTML(); };
const onC = h => { const [a, b, c] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return .299 * a + .587 * b + .114 * c > .6 ? '#14100a' : '#fff'; };
function fav(id, b) { P.fav = P.fav.includes(id) ? P.fav.filter(x => x != id) : [...P.fav, id]; applyP(); b.classList.toggle('on'); if (S.fv) load(); }
const seg = (k, L) => `<div class="seg">${L.map(([v, l]) => `<button class="${P[k] == v ? 'on' : ''}" onclick="setP('${k}',${typeof v == 'number' ? v : `'${v}'`})">${l}</button>`).join('')}</div>`;
const setHTML = () => `<div class="dh"><h3>Personalizar</h3><button class="x" onclick="closeDlg()" aria-label="Fechar">×</button></div><div class="set">
  <b>Tema</b>${seg('theme', TH.map(t => [t, THL[t]]))}
  <b>Cor de destaque</b><div class="sw">${Object.entries(ACC).map(([n, c]) => `<button style="background:${c}" class="${P.acc == c ? 'on' : ''}" title="${n}" aria-label="${n}" onclick="setP('acc','${c}')"></button>`).join('')}<input type="color" value="${P.acc}" aria-label="Cor personalizada" onchange="setP('acc',this.value)"></div>
  <b>Tamanho do texto</b>${seg('fs', [[90, 'Pequeno'], [100, 'Normal'], [115, 'Grande'], [130, 'Maior']])}
  <b>Densidade dos cartões</b>${seg('dens', [['cozy', 'Confortável'], ['compact', 'Compacta']])}
  <b>Animações</b>${seg('motion', [['on', 'Ligadas'], ['off', 'Desligadas']])}
  <button class="btn alt full" onclick="resetP()">Restaurar padrão</button></div>`;
function settings() { dlg(setHTML()); }

/* ---------- Infraestrutura: API, toasts, diálogo e formulário genérico ---------- */
const OFF = 'O servidor da API não respondeu. Rode "npm start" na pasta do projeto e abra http://localhost:3000 (não abra o index.html direto nem por outro servidor).';
async function api(url, method = 'GET', body) {
  let r; try { r = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json', 'x-token': tok }, body: body ? JSON.stringify(body) : undefined }); } catch { throw new Error(OFF); }
  const isJson = (r.headers.get('content-type') || '').includes('json'), d = isJson ? await r.json().catch(() => ({})) : {};
  if (r.status === 401 && tok) { tok = ''; sessionStorage.removeItem('tk'); }
  if (!isJson) throw new Error(OFF);
  if (!r.ok) throw new Error(d.erro || 'Não foi possível concluir a operação (erro ' + r.status + ').');
  return d;
}
function toast(m, err) { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = m; $('#toasts').append(t); setTimeout(() => t.remove(), 3500); }
function dlg(html, cls = '') { const d = $('#dlg'); if (d.open) d.close(); d.className = cls; d.innerHTML = html; d.showModal(); }
const closeDlg = () => $('#dlg').close();
// Campos: [nome, rótulo, tipo, opções(select), obrigatório?]. Validação nativa do navegador + validação no servidor.
function form(title, F, v, save, label = 'Salvar') {
  dlg(`<div class="dh"><h3>${title}</h3><button class="x" type="button" onclick="closeDlg()" aria-label="Fechar">×</button></div><form id="f">${F.map(([k, l, ty, o, req]) => `<label>${l}${
    ty == 'select' ? `<select name="${k}">${o.map(([a, b]) => `<option value="${a}" ${a == v[k] ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`
    : ty == 'area' ? `<textarea name="${k}" rows="3">${esc(v[k])}</textarea>`
    : ty == 'check' ? `<input type="checkbox" name="${k}" ${v[k] ? 'checked' : ''}>`
    : `<input name="${k}" type="${ty}" value="${esc(v[k] ?? '')}" ${req === 0 ? '' : 'required'} ${ty == 'number' ? 'min="1" step="any"' : ''}>`}</label>`).join('')}<p class="ferr" id="fe"></p><button class="btn">${label}</button></form>`);
  $('#f').onsubmit = async e => {
    e.preventDefault(); const f = e.target, d = {};
    F.forEach(([k, , ty]) => d[k] = ty == 'check' ? +f[k].checked : ty == 'number' || k.endsWith('_id') ? +f[k].value : f[k].value.trim());
    try { if (await save(d) !== false) closeDlg(); } catch (x) { $('#fe').textContent = x.message; }
  };
}

/* ---------- Catálogo (home) ---------- */
async function home() {
  $('#view').innerHTML = `<section class="hero"><h1>Seu quarto, reservado em minutos</h1><p>Escolha as datas e veja somente os quartos livres no período. Sem taxas escondidas.</p>
  <form class="search stay-search" id="sf" onsubmit="return false">
    <label><span>Check-in</span><input type="date" id="en" min="${hoje}" value="${S.en || ''}"></label>
    <label><span>Check-out</span><input type="date" id="sa" min="${hoje}" value="${S.sa || ''}"></label>
    <label><span>Hóspedes</span><input type="number" id="cp" min="1" max="10" value="${S.cp || 1}"></label>
    <label><span>Categoria</span><select id="ct"><option value="">Todas</option>${cats.map(c => `<option value="${c.id}" ${c.id == S.ct ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
    <div class="stay-summary" id="stay-summary">Selecione suas datas para calcular a estadia</div>
  </form></section>
  <section class="wrap"><div class="bar"><input id="q" type="search" placeholder="Buscar por número, categoria ou descrição" value="${esc(S.q || '')}" aria-label="Buscar quartos">
  <select id="or" aria-label="Ordenar"><option value="">Ordenar por número</option><option value="preco">Menor preço</option><option value="preco_desc">Maior preço</option><option value="cap">Maior capacidade</option><option value="nota">Melhor avaliados</option></select><select id="cm" aria-label="Comodidade"><option value="">Qualquer comodidade</option>${COM.map(c => `<option ${c.nome == S.cm ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select><label class="chk"><input type="checkbox" id="fv" ${S.fv ? 'checked' : ''}>Só favoritos</label></div><div class="grid" id="grid"></div></section>`;
  $('#or').value = S.or || ''; $('#sf').oninput = $('.bar').oninput = load; $('#grid').innerHTML = '<div class="sk"></div>'.repeat(6); load(); reviews();
}
async function load() {
  S = { en: $('#en').value, sa: $('#sa').value, cp: $('#cp').value, ct: $('#ct').value, q: $('#q').value, or: $('#or').value, fv: $('#fv').checked, cm: ($('#cm') || {}).value || '' };
  const summary = $('#stay-summary');
  if (summary) {
    if (S.en && S.sa && S.sa > S.en) {
      const n = nights(S.en, S.sa);
      summary.innerHTML = `<span><b>${n}</b> ${n == 1 ? 'noite' : 'noites'} selecionadas</span><span>${fd(S.en)} <i>→</i> ${fd(S.sa)}</span>`;
    } else summary.textContent = 'Selecione suas datas para calcular a estadia';
  }
  if (S.en && S.sa && S.sa <= S.en) return toast('O check-out deve ser posterior ao check-in.', 1);
  try {
    let L = await api('/quartos?' + new URLSearchParams({ q: S.q, categoria: S.ct, ordem: S.or, capacidade: S.cp, entrada: S.en, saida: S.sa, comodidade: S.cm || '' }));
    L.forEach(r => ROOMS[r.id] = r); if (S.fv) L = L.filter(r => P.fav.includes(r.id));
    $('#grid').innerHTML = L.map(card).join('') || '<p class="empty">Nenhum quarto livre com esses filtros. Tente outras datas ou outra categoria.</p>';
  } catch (e) { toast(e.message, 1); }
}
function card(r) {
  const n = S.en && S.sa ? nights(S.en, S.sa) : 0;
  return `<article class="card"><div class="ph">${r.imagem ? `<img src="${esc(r.imagem)}" alt="Quarto ${esc(r.numero)}" loading="lazy" onerror="this.remove()">` : ''}<span class="tag">${esc(r.categoria)}</span><button class="fav${P.fav.includes(r.id) ? ' on' : ''}" onclick="fav(${r.id},this)" aria-label="Favoritar quarto ${esc(r.numero)}">♥</button></div>
  <div class="cb"><h3>Quarto ${esc(r.numero)}</h3><p>${esc(r.descricao)}</p><p>Até ${r.capacidade} hóspedes</p>
  <div class="foot"><div><b>${brl(r.preco)}</b><small>por noite${n > 0 ? `, ${n} noite(s): ${brl(n * r.preco)}` : ''}</small></div><button class="btn" onclick="add(${r.id})">Reservar</button></div></div></article>`;
}

/* ---------- Carrinho e checkout ---------- */
const sc = () => { localStorage.setItem('cart', JSON.stringify(cart)); $('#cc').textContent = cart.length; };
function add(id) {
  if (!S.en || !S.sa) return toast('Escolha as datas de check-in e check-out para reservar.', 1);
  const r = ROOMS[id];
  if (cart.some(i => i.quarto_id == id && i.entrada < S.sa && i.saida > S.en)) return toast('Este quarto já está no carrinho nessas datas.', 1);
  cart.push({ quarto_id: id, numero: r.numero, categoria: r.categoria, preco: r.preco, entrada: S.en, saida: S.sa }); sc(); toast('Quarto adicionado ao carrinho.');
}
const rmv = k => { cart.splice(k, 1); sc(); showCart(); };
function showCart() {
  const sub = i => nights(i.entrada, i.saida) * i.preco;
  dlg(`<div class="dh"><h3>Seu carrinho</h3><button class="x" onclick="closeDlg()" aria-label="Fechar">×</button></div>${cart.map((i, k) => `<div class="ci"><div><b>Quarto ${esc(i.numero)}</b> ${esc(i.categoria)}<small>${fd(i.entrada)} a ${fd(i.saida)}, ${nights(i.entrada, i.saida)} noite(s)</small></div>
  <div>${brl(sub(i))} <button class="x" onclick="rmv(${k})" aria-label="Remover">×</button></div></div>`).join('') || '<p class="empty">Seu carrinho está vazio. Escolha um quarto no catálogo.</p>'}
  <div class="tt"><span>Total</span><b>${brl(cart.reduce((s, i) => s + sub(i), 0))}</b></div><button class="btn full" ${cart.length ? '' : 'disabled'} onclick="checkout()">Continuar para os dados</button>`, 'drawer');
}
function checkout() {
  form('Dados do hóspede', [['nome', 'Nome completo', 'text'], ['email', 'E-mail', 'email'], ['telefone', 'Telefone (opcional)', 'tel', null, 0]], {}, async v => {
    const r = await api('/pedidos', 'POST', { cliente: v, itens: cart.map(({ quarto_id, entrada, saida }) => ({ quarto_id, entrada, saida })) });
    cart = []; sc();
    dlg(`<div class="ok"><h3>Reserva registrada!</h3><p>Seu código é <b>#${r.id}</b>. Use-o com o seu e-mail em “Minha reserva” para acompanhar o status.</p><button class="btn" onclick="closeDlg()">Fechar</button></div>`);
    return false;
  }, 'Confirmar reserva');
}

/* ---------- Acompanhamento do pedido ---------- */
function track() {
  $('#view').innerHTML = `<section class="wrap narrow track-page"><h2>Acompanhe sua reserva</h2><form class="track-search" id="tf"><label>Código da reserva<input name="id" type="number" min="1" placeholder="Ex.: 104" required aria-label="Código"></label><label>E-mail usado na reserva<input name="email" type="email" placeholder="voce@email.com" required aria-label="E-mail"></label><button class="btn">Consultar reserva</button></form><div id="tr"></div></section>`;
  $('#tf').onsubmit = async e => {
    e.preventDefault();
    try {
      const p = await api(`/acompanhar?id=${e.target.id.value}&email=${encodeURIComponent(e.target.email.value)}`), cn = p.status == 'Cancelado'; TR = { id: p.id, email: e.target.email.value.trim() };
      $('#tr').innerHTML = `<div class="steps ${cn ? 'cancel' : ''}">${(cn ? ['Cancelado'] : STS).map((s, i) => `<div class="${cn || i <= STS.indexOf(p.status) ? 'on' : ''}">${s}</div>`).join('')}</div>
      <div class="reservation-head"><div><small>Reserva</small><b>#${p.id}</b></div><div><small>Hóspede</small><b>${esc(p.cliente)}</b></div><div><small>Status</small><span class="reservation-status">${esc(p.status)}</span></div></div>
      <div class="stay-list">${p.itens.map(i => {
        const n = nights(i.entrada, i.saida);
        return `<article class="stay-item"><div class="stay-room"><small>Quarto</small><b>${esc(i.numero)}</b></div><div class="stay-dates"><div><span>Check-in</span><b>${fd(i.entrada)}</b><small>a partir das 14h</small></div><div class="stay-arrow">→</div><div><span>Check-out</span><b>${fd(i.saida)}</b><small>até às 12h</small></div></div><div class="stay-nights"><small>${n} ${n == 1 ? 'noite' : 'noites'}</small><b>${brl(i.diaria)}</b><small>por noite</small></div></article>`;
      }).join('')}</div>
      <div class="reservation-total"><span>Total da reserva</span><b>${brl(p.total)}</b></div>${['Pendente', 'Confirmado'].includes(p.status) ? '<button class="btn del" onclick="cancelar()">Cancelar reserva</button>' : ''}`;
    } catch (x) { $('#tr').innerHTML = ''; toast(x.message, 1); }
  };
}

async function cancelar() {
  if (!confirm('Cancelar esta reserva? O quarto volta a ficar disponível.')) return;
  try { await api('/cancelar', 'POST', TR); toast('Reserva cancelada.'); $('#tf').requestSubmit(); } catch (e) { toast(e.message, 1); }
}

/* ---------- Administração: painel, CRUD de quartos, clientes e pedidos ---------- */
const FQ = () => [['numero', 'Número do quarto', 'text'], ['categoria_id', 'Categoria', 'select', cats.map(c => [c.id, c.nome])], ['capacidade', 'Capacidade (hóspedes)', 'number'], ['preco', 'Diária (R$)', 'number'],
  ['descricao', 'Descrição', 'area'], ['imagem', 'URL da imagem (opcional)', 'url', null, 0], ['ativo', 'Disponível para venda', 'check']];
const FC = [['nome', 'Nome completo', 'text'], ['email', 'E-mail', 'email'], ['telefone', 'Telefone (opcional)', 'tel', null, 0]];
const COL = {
  quartos: [['Número', r => esc(r.numero)], ['Categoria', r => esc(r.categoria)], ['Capacidade', r => r.capacidade], ['Diária', r => brl(r.preco)], ['Situação', r => r.ativo ? 'Ativo' : 'Inativo']],
  clientes: [['Nome', r => esc(r.nome)], ['E-mail', r => esc(r.email)], ['Telefone', r => esc(r.telefone)], ['Reservas', r => r.pedidos]],
  pedidos: [['Código', r => '#' + r.id], ['Cliente', r => esc(r.cliente)], ['Quartos', r => esc(r.quartos)], ['Total', r => brl(r.total)],
    ['Status', r => `<select onchange="setSt(${r.id},this.value)" aria-label="Status">${[...STS, 'Cancelado'].map(s => `<option ${s == r.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`]]
};
function admin() {
  if (!tok) {
    $('#view').innerHTML = `<section class="wrap narrow"><h2>Área administrativa</h2><p>Gerencie quartos, clientes e reservas. ${CFG.demo ? 'Senha de demonstração: <b>admin123</b>' : 'Informe a senha de administrador.'}</p><form class="inline" id="lf"><input type="password" name="senha" placeholder="Senha" required aria-label="Senha"><button class="btn">Entrar</button></form></section>`;
    $('#lf').onsubmit = async e => { e.preventDefault(); try { tok = (await api('/login', 'POST', { senha: e.target.senha.value })).token; sessionStorage.setItem('tk', tok); admin(); } catch (x) { toast(x.message, 1); } };
    return;
  }
  $('#view').innerHTML = `<section class="wrap"><div class="tabs">${['painel', 'quartos', 'pedidos', 'clientes', 'cupons', 'auditoria'].map(t => `<button class="${t == tab ? 'on' : ''}" onclick="tab='${t}';admin()">${t}</button>`).join('')}<button class="out" onclick="logout()">Sair</button></div>
  <div class="bar"><input id="aq" type="search" placeholder="Buscar" aria-label="Buscar">${tab == 'pedidos' ? `<select id="as" aria-label="Filtrar por status"><option value="">Todos os status</option>${[...STS, 'Cancelado'].map(s => `<option>${s}</option>`).join('')}</select>` : `<button class="btn" onclick="edit('${tab}')">Novo registro</button>`}</div><div class="tw" id="at"></div></section>`;
  if (tab == 'painel') return painel(); $('.bar').oninput = tabela; tabela();
}
async function painel() {
  $('.bar').remove(); const t = $('#at'); t.className = 'dash';
  try {
    const d = await api('/stats'), pc = d.quartos ? Math.round(100 * d.ocupados / d.quartos) : 0;
    t.innerHTML = `<div class="stat"><small>Receita confirmada</small><b>${brl(d.receita)}</b></div><div class="stat"><small>Reservas</small><b>${d.reservas}</b></div><div class="stat"><small>Clientes</small><b>${d.clientes}</b></div>
    <div class="stat"><small>Ocupação hoje (${pc}%)</small><b>${d.ocupados}/${d.quartos}</b><div class="meter"><i style="width:${pc}%"></i></div></div>
    <div class="stat wide"><small>Reservas por status</small>${d.status.map(s => `<p>${esc(s.status)}: <b>${s.n}</b></p><div class="meter"><i style="width:${Math.round(100 * s.n / d.reservas)}%"></i></div>`).join('') || '<p>Nenhuma reserva ainda.</p>'}</div>
    <div class="stat wide"><small>Próximas chegadas</small>${d.proximas.map(p => `<p>#${p.id}, ${esc(p.nome)}, quarto ${esc(p.numero)}: check-in ${fd(p.entrada)} · check-out ${fd(p.saida)}</p>`).join('') || '<p>Nenhuma chegada prevista.</p>'}<p><button class="btn alt sm" onclick="csv()">Exportar reservas (CSV)</button> <button class="btn alt sm" onclick="backup()">Baixar backup do banco</button></p></div>`;
  } catch (e) { toast(e.message, 1); if (!tok) admin(); }
}
async function csv() {
  try {
    const L = await api('/pedidos'), q = c => `"${String(c ?? '').replace(/"/g, '""')}"`;
    const rows = [['Código', 'Cliente', 'E-mail', 'Quartos', 'Total', 'Status', 'Criado em'], ...L.map(r => [r.id, r.cliente, r.email, r.quartos, r.total, r.status, r.criado_em])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(';')).join('\n')], { type: 'text/csv' })); a.download = 'reservas.csv'; a.click();
  } catch (e) { toast(e.message, 1); }
}
async function tabela() {
  const T = tab, s = $('#as') ? $('#as').value : '';
  try {
    const L = await api(`/${T}?q=${encodeURIComponent($('#aq').value)}&status=${encodeURIComponent(s)}&todos=1`); ROWS[T] = Object.fromEntries(L.map(r => [r.id, r]));
    $('#at').innerHTML = `<table><tr>${COL[T].map(c => `<th>${c[0]}</th>`).join('')}<th>Ações</th></tr>${L.map(r => `<tr>${COL[T].map(c => `<td>${c[1](r)}</td>`).join('')}<td>${T != 'pedidos' && T != 'auditoria' ? `<button class="btn sm alt" onclick="edit('${T}',${r.id})">Editar</button>` : ''}${T == 'auditoria' ? '' : `<button class="btn sm del" onclick="rem('${T}',${r.id})">Excluir</button>`}</td></tr>`).join('') || `<tr><td colspan="9">Nenhum registro encontrado.</td></tr>`}</table>`;
  } catch (e) { toast(e.message, 1); if (!tok) admin(); }
}
function edit(T, id) {
  form(id ? 'Editar registro' : 'Novo registro', ({ quartos: FQ(), cupons: FCP }[T] || FC), id ? ROWS[T][id] : { ativo: 1 }, async d => { await api(`/${T}${id ? '/' + id : ''}`, id ? 'PUT' : 'POST', d); toast('Registro salvo.'); tabela(); });
}
async function rem(T, id) {
  if (!confirm('Excluir este registro? Esta ação não pode ser desfeita.')) return;
  try { await api(`/${T}/${id}`, 'DELETE'); toast('Registro excluído.'); tabela(); } catch (e) { toast(e.message, 1); }
}
async function setSt(id, status) { try { await api('/pedidos/' + id, 'PUT', { status }); toast('Status atualizado.'); } catch (e) { toast(e.message, 1); tabela(); } }
function logout() { tok = ''; sessionStorage.removeItem('tk'); admin(); }

/* ---------- Roteador por hash e inicialização ---------- */
function route() {
  const h = location.hash || '#/'; $$('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') == h));
  ({ '#/acompanhar': track, '#/admin': admin }[h] || home)(); window.scrollTo(0, 0);
}
addEventListener('hashchange', route); $('#cartbtn').onclick = showCart; $('#setbtn').onclick = settings;
$('#themebtn').onclick = () => { P.theme = TH[(TH.indexOf(P.theme) + 1) % 3]; applyP(); toast('Tema: ' + THL[P.theme]); };
(async () => { applyP(); sc(); try { cats = await api('/categorias'); COM = await api('/comodidades'); CFG = await api('/config').catch(() => ({})); } catch (e) { toast('Não foi possível carregar os dados. O servidor está em execução?', 1); } route(); })();
