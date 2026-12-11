// Hotel Meridian – servidor local (Express + SQLite).
const express = require('express'), Database = require('better-sqlite3'), path = require('path'), crypto = require('crypto'), fs = require('fs');
const PORT = process.env.PORT || 3000, ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';

/* ---------- Banco de dados: tabelas, chaves e restrições ---------- */
const db = new Database(path.join(__dirname, 'hotel.db'));
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS categorias(id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS quartos(id INTEGER PRIMARY KEY, numero TEXT NOT NULL UNIQUE,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id), capacidade INTEGER NOT NULL CHECK(capacidade > 0),
  preco REAL NOT NULL CHECK(preco > 0), descricao TEXT NOT NULL DEFAULT '', imagem TEXT NOT NULL DEFAULT '', ativo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS clientes(id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE, telefone TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS pedidos(id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  status TEXT NOT NULL DEFAULT 'Pendente' CHECK(status IN ('Pendente','Confirmado','Hospedado','Concluído','Cancelado')),
  total REAL NOT NULL DEFAULT 0, criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS itens_pedido(id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  quarto_id INTEGER NOT NULL REFERENCES quartos(id), entrada TEXT NOT NULL, saida TEXT NOT NULL, diaria REAL NOT NULL, CHECK(saida > entrada));`);

/* ---------- Utilidades de validação e regras ---------- */
const bad = (m, status = 400) => { throw Object.assign(new Error(m), { status }); };
const need = (o, ks) => ks.forEach(k => { if (o[k] == null || String(o[k]).trim() === '') bad('Preencha o campo obrigatório: ' + k + '.'); });
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s));
const nights = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10); // data local, não UTC
const same = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
const isMail = s => /^\S+@\S+\.\S+$/.test(s);
// Um quarto está ocupado se houver item de pedido não cancelado cujo período se sobrepõe.
const busy = (quarto, a, b, ign) => db.prepare(`SELECT 1 FROM itens_pedido i JOIN pedidos p ON p.id = i.pedido_id
  WHERE i.quarto_id = ? AND p.status != 'Cancelado' AND i.entrada < ? AND i.saida > ? AND p.id != ?`).get(quarto, b, a, ign || 0);

// Cria cliente (se novo), pedido e itens em uma única transação: ou grava tudo, ou nada.
const criar = (c, itens, cupom) => {
  need(c, ['nome', 'email']); if (!isMail(c.email)) bad('Informe um e-mail válido.');
  if (!Array.isArray(itens) || !itens.length) bad('O carrinho está vazio.');
  return db.transaction(() => {
    const email = String(c.email).trim().toLowerCase(), ex = db.prepare('SELECT id FROM clientes WHERE email = ?').get(email);
    const cid = ex ? ex.id : db.prepare('INSERT INTO clientes(nome,email,telefone) VALUES(?,?,?)').run(String(c.nome).trim(), email, String(c.telefone || '').trim()).lastInsertRowid;
    const pid = db.prepare('INSERT INTO pedidos(cliente_id) VALUES(?)').run(cid).lastInsertRowid; let total = 0;
    for (const it of itens) {
      if (!isDate(it.entrada) || !isDate(it.saida) || nights(it.entrada, it.saida) < 1) bad('Datas inválidas: a saída deve ser posterior à entrada.');
      if (it.entrada < today()) bad('A data de entrada não pode estar no passado.');
      const q = db.prepare('SELECT * FROM quartos WHERE id = ? AND ativo = 1').get(it.quarto_id); if (!q) bad('Quarto indisponível para venda.', 404);
      if (busy(q.id, it.entrada, it.saida)) bad(`O quarto ${q.numero} já está reservado nesse período.`, 409);
      total += nights(it.entrada, it.saida) * q.preco;
      db.prepare('INSERT INTO itens_pedido(pedido_id,quarto_id,entrada,saida,diaria) VALUES(?,?,?,?,?)').run(pid, q.id, it.entrada, it.saida, q.preco);
    }
    let desc = 0; // cupom opcional: validado e consumido na mesma transação do pedido
    if (cupom) { const cp = db.prepare('SELECT * FROM cupons WHERE codigo = ? AND ativo = 1').get(String(cupom).trim().toUpperCase());
      if (!cp || cp.validade < today() || cp.usos >= cp.usos_max) bad('Cupom inválido, vencido ou esgotado.');
      desc = Math.round(total * cp.percentual) / 100; db.prepare('UPDATE cupons SET usos = usos + 1 WHERE id = ?').run(cp.id);
      db.prepare('UPDATE pedidos SET cupom = ?, desconto = ? WHERE id = ?').run(cp.codigo, desc, pid); }
    db.prepare('UPDATE pedidos SET total = ? WHERE id = ?').run(total - desc, pid); return Number(pid);
  })();
};

/* ---------- Dados de demonstração (somente na primeira execução) ---------- */
if (!db.prepare('SELECT COUNT(*) n FROM categorias').get().n) {
  ['Standard', 'Superior', 'Deluxe', 'Suíte'].forEach(n => db.prepare('INSERT INTO categorias(nome) VALUES(?)').run(n));
  const desc = ['Cama queen, Wi-Fi e varanda com vista para o pátio.', 'Vista para o jardim, frigobar e mesa de trabalho.', 'Ambiente amplo, cama king e banheiro em mármore.', 'Sala de estar, banheira de hidromassagem e vista para o mar.'];
  for (let i = 0; i < 12; i++) { const c = i % 4;
    db.prepare('INSERT INTO quartos(numero,categoria_id,capacidade,preco,descricao,imagem) VALUES(?,?,?,?,?,?)')
      .run(`${Math.floor(i / 4) + 1}0${c + 1}`, c + 1, [2, 2, 3, 4][c], [220, 320, 480, 780][c] + Math.floor(i / 4) * 40, desc[c], `https://loremflickr.com/640/420/hotel,room?lock=${i + 1}`); }
  const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  criar({ nome: 'Ana Souza', email: 'ana@exemplo.com', telefone: '(11) 90000-0001' }, [{ quarto_id: 1, entrada: d(2), saida: d(5) }]);
  criar({ nome: 'Bruno Lima', email: 'bruno@exemplo.com', telefone: '(21) 90000-0002' }, [{ quarto_id: 6, entrada: d(1), saida: d(3) }, { quarto_id: 7, entrada: d(1), saida: d(3) }]);
  criar({ nome: 'Carla Mendes', email: 'carla@exemplo.com', telefone: '(31) 90000-0003' }, [{ quarto_id: 12, entrada: d(10), saida: d(14) }]);
  criar({ nome: 'Diego Rocha', email: 'diego@exemplo.com' }, [{ quarto_id: 3, entrada: d(0), saida: d(2) }]);
  db.prepare("UPDATE pedidos SET status='Confirmado' WHERE id IN (1,3)").run(); db.prepare("UPDATE pedidos SET status='Hospedado' WHERE id=4").run();
}

/* ---------- Migrações versionadas (PRAGMA user_version): o banco evolui sem perder dados ---------- */
const MIG = [
  () => {}, // v1: esquema base
  () => { // v2: comodidades (N:N), avaliações, cupons, auditoria, índices e desconto nos pedidos
    db.exec(`
    CREATE TABLE comodidades(id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE);
    CREATE TABLE quarto_comodidades(quarto_id INTEGER NOT NULL REFERENCES quartos(id) ON DELETE CASCADE, comodidade_id INTEGER NOT NULL REFERENCES comodidades(id) ON DELETE CASCADE, PRIMARY KEY(quarto_id, comodidade_id));
    CREATE TABLE avaliacoes(id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, quarto_id INTEGER NOT NULL REFERENCES quartos(id) ON DELETE CASCADE,
      cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE, nota INTEGER NOT NULL CHECK(nota BETWEEN 1 AND 5), comentario TEXT NOT NULL DEFAULT '', criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(pedido_id, quarto_id));
    CREATE TABLE cupons(id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, percentual INTEGER NOT NULL CHECK(percentual BETWEEN 1 AND 90), validade TEXT NOT NULL,
      usos_max INTEGER NOT NULL CHECK(usos_max > 0), usos INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE auditoria(id INTEGER PRIMARY KEY, quando TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, acao TEXT NOT NULL);
    ALTER TABLE pedidos ADD COLUMN cupom TEXT; ALTER TABLE pedidos ADD COLUMN desconto REAL NOT NULL DEFAULT 0;
    CREATE INDEX idx_itens_quarto ON itens_pedido(quarto_id, entrada, saida); CREATE INDEX idx_pedidos_cliente ON pedidos(cliente_id, status);`);
    ['Wi-Fi', 'Ar-condicionado', 'Café da manhã', 'Varanda', 'Banheira', 'Vista para o mar', 'Frigobar', 'TV 4K'].forEach(n => db.prepare('INSERT INTO comodidades(nome) VALUES(?)').run(n));
    db.prepare('SELECT id, categoria_id c FROM quartos').all().forEach(q => [1, 2, 7, ...(q.c >= 2 ? [3] : []), ...(q.c >= 3 ? [4, 8] : []), ...(q.c == 4 ? [5, 6] : [])]
      .forEach(a => db.prepare('INSERT INTO quarto_comodidades VALUES(?,?)').run(q.id, a)));
    db.prepare("INSERT INTO cupons(codigo,percentual,validade,usos_max) VALUES('BEMVINDO10',10,date('now','+365 days'),500),('VERAO15',15,date('now','+120 days'),100)").run();
    const cl = db.prepare('SELECT id FROM clientes ORDER BY id LIMIT 1').get(); // estadias concluídas e avaliações de exemplo
    if (cl) db.prepare('SELECT id, preco FROM quartos ORDER BY id LIMIT 4').all().forEach((q, i) => {
      const p = db.prepare("INSERT INTO pedidos(cliente_id,status,total) VALUES(?,'Concluído',?)").run(cl.id, q.preco * 2).lastInsertRowid;
      db.prepare("INSERT INTO itens_pedido(pedido_id,quarto_id,entrada,saida,diaria) VALUES(?,?,date('now',?),date('now',?),?)").run(p, q.id, `-${20 + i * 5} days`, `-${18 + i * 5} days`, q.preco);
      db.prepare('INSERT INTO avaliacoes(pedido_id,quarto_id,cliente_id,nota,comentario) VALUES(?,?,?,?,?)').run(p, q.id, cl.id, [5, 4, 5, 4][i],
        ['Quarto impecável e atendimento excelente.', 'Ótima localização e cama muito confortável.', 'Vista incrível, voltaremos com certeza.', 'Bom custo-benefício e café da manhã farto.'][i]);
    });
  }
];
let ver = db.pragma('user_version', { simple: true });
while (ver < MIG.length) { db.transaction(MIG[ver])(); ver++; db.pragma('user_version = ' + ver); }

/* ---------- API ---------- */
const app = express(); app.disable('x-powered-by'); app.use((rq, rs, next) => { rs.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin' }); next(); });
app.use(express.json({ limit: '50kb' })); app.use(express.static(path.join(__dirname, 'public')));
const fails = new Map(), tokens = new Map(), isAdm = rq => (tokens.get(rq.get('x-token')) || 0) > Date.now();
// Todo comando administrativo que altera dados (POST/PUT/DELETE) é registrado na tabela de auditoria.
const adm = (rq, rs, next) => { if (!isAdm(rq)) return rs.status(401).json({ erro: 'Acesso restrito: entre como administrador.' });
  if (rq.method !== 'GET') rs.on('finish', () => { if (rs.statusCode < 400) db.prepare('INSERT INTO auditoria(acao) VALUES(?)').run(rq.method + ' ' + rq.originalUrl); }); next(); };
const MSG = { SQLITE_CONSTRAINT_UNIQUE: [409, 'Já existe um registro com estes dados.'], SQLITE_CONSTRAINT_FOREIGNKEY: [409, 'Este registro está vinculado a reservas e não pode ser alterado ou excluído.'],
  SQLITE_CONSTRAINT_CHECK: [400, 'Valores inválidos.'], SQLITE_CONSTRAINT_NOTNULL: [400, 'Preencha todos os campos obrigatórios.'] };
// Trata erros sem expor detalhes técnicos ao usuário.
const h = f => (rq, rs) => { try { f(rq, rs); } catch (e) { const m = MSG[e.code] || (e.status ? [e.status, e.message] : [500, 'Erro interno. Tente novamente.']); if (m[0] === 500) console.error(e); rs.status(m[0]).json({ erro: m[1] }); } };
const gone = r => r.changes ? null : bad('Registro não encontrado.', 404);

app.post('/api/login', h((rq, rs) => { const ip = rq.ip, f = fails.get(ip) || { n: 0, t: 0 }; if (f.n >= 5 && Date.now() - f.t < 6e4) bad('Muitas tentativas. Aguarde 1 minuto.', 429);
  if (!same(rq.body.senha, ADMIN_PASS)) { fails.set(ip, { n: f.n + 1, t: Date.now() }); bad('Senha incorreta.', 401); } fails.delete(ip); const t = crypto.randomBytes(24).toString('hex'); tokens.set(t, Date.now() + 8 * 36e5); rs.json({ token: t }); }));
app.get('/api/categorias', h((rq, rs) => rs.json(db.prepare('SELECT * FROM categorias ORDER BY id').all())));

// Quartos (produtos): busca, filtro por categoria/capacidade, ordenação e disponibilidade por datas.
app.get('/api/quartos', h((rq, rs) => {
  const { q = '', categoria = '', ordem = '', capacidade = 0, entrada, saida, todos } = rq.query;
  const ord = { preco: 'qu.preco', preco_desc: 'qu.preco DESC', cap: 'qu.capacidade DESC', nota: 'nota DESC' }[ordem] || 'qu.numero';
  let L = db.prepare(`SELECT qu.*, c.nome categoria, (SELECT ROUND(AVG(nota), 1) FROM avaliacoes a WHERE a.quarto_id = qu.id) nota, (SELECT COUNT(*) FROM avaliacoes a WHERE a.quarto_id = qu.id) avaliacoes,
    (SELECT group_concat(co.nome, '|') FROM quarto_comodidades qc JOIN comodidades co ON co.id = qc.comodidade_id WHERE qc.quarto_id = qu.id) comodidades FROM quartos qu JOIN categorias c ON c.id = qu.categoria_id
    WHERE (qu.numero LIKE @s OR qu.descricao LIKE @s OR c.nome LIKE @s) AND (@c = '' OR qu.categoria_id = @c) AND qu.capacidade >= @k AND (@a = 1 OR qu.ativo = 1) ORDER BY ${ord}`)
    .all({ s: `%${q}%`, c: String(categoria), k: +capacidade || 0, a: isAdm(rq) && todos ? 1 : 0 });
  if (isDate(entrada) && isDate(saida) && saida > entrada) L = L.filter(r => !busy(r.id, entrada, saida));
  if (rq.query.comodidade) L = L.filter(r => (r.comodidades || '').split('|').includes(rq.query.comodidade));
  rs.json(L);
}));
const qv = b => { need(b, ['numero', 'categoria_id', 'capacidade', 'preco']); if (!(+b.capacidade > 0 && +b.preco > 0)) bad('Capacidade e diária devem ser maiores que zero.');
  return [String(b.numero).trim(), +b.categoria_id, Math.floor(+b.capacidade), +b.preco, String(b.descricao || '').trim(), String(b.imagem || '').trim(), b.ativo ? 1 : 0]; };
app.post('/api/quartos', adm, h((rq, rs) => rs.status(201).json({ id: db.prepare('INSERT INTO quartos(numero,categoria_id,capacidade,preco,descricao,imagem,ativo) VALUES(?,?,?,?,?,?,?)').run(...qv(rq.body)).lastInsertRowid })));
app.put('/api/quartos/:id', adm, h((rq, rs) => { gone(db.prepare('UPDATE quartos SET numero=?,categoria_id=?,capacidade=?,preco=?,descricao=?,imagem=?,ativo=? WHERE id=?').run(...qv(rq.body), rq.params.id)); rs.json({ ok: 1 }); }));
app.delete('/api/quartos/:id', adm, h((rq, rs) => { gone(db.prepare('DELETE FROM quartos WHERE id=?').run(rq.params.id)); rs.json({ ok: 1 }); }));

// Painel: indicadores para a administração.
app.get('/api/stats', adm, h((rq, rs) => {
  const one = s => db.prepare(s).get().v, ativa = "p.status != 'Cancelado'";
  rs.json({
    receita: one("SELECT COALESCE(SUM(total),0) v FROM pedidos WHERE status IN ('Confirmado','Hospedado','Concluído')"),
    reservas: one('SELECT COUNT(*) v FROM pedidos'), clientes: one('SELECT COUNT(*) v FROM clientes'), quartos: one('SELECT COUNT(*) v FROM quartos WHERE ativo = 1'),
    ocupados: one(`SELECT COUNT(DISTINCT i.quarto_id) v FROM itens_pedido i JOIN pedidos p ON p.id = i.pedido_id WHERE ${ativa} AND i.entrada <= date('now') AND i.saida > date('now')`),
    status: db.prepare('SELECT status, COUNT(*) n FROM pedidos GROUP BY status').all(),
    proximas: db.prepare(`SELECT p.id, c.nome, q.numero, i.entrada, i.saida FROM itens_pedido i JOIN pedidos p ON p.id = i.pedido_id JOIN clientes c ON c.id = p.cliente_id
      JOIN quartos q ON q.id = i.quarto_id WHERE ${ativa} AND i.entrada >= date('now') ORDER BY i.entrada LIMIT 5`).all()
  });
}));

// Clientes
app.get('/api/clientes', adm, h((rq, rs) => rs.json(db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM pedidos WHERE cliente_id = c.id) pedidos FROM clientes c
  WHERE c.nome LIKE @s OR c.email LIKE @s ORDER BY c.nome`).all({ s: `%${rq.query.q || ''}%` }))));
const cv = b => { need(b, ['nome', 'email']); if (!isMail(b.email)) bad('Informe um e-mail válido.'); return [String(b.nome).trim(), String(b.email).trim().toLowerCase(), String(b.telefone || '').trim()]; };
app.post('/api/clientes', adm, h((rq, rs) => rs.status(201).json({ id: db.prepare('INSERT INTO clientes(nome,email,telefone) VALUES(?,?,?)').run(...cv(rq.body)).lastInsertRowid })));
app.put('/api/clientes/:id', adm, h((rq, rs) => { gone(db.prepare('UPDATE clientes SET nome=?,email=?,telefone=? WHERE id=?').run(...cv(rq.body), rq.params.id)); rs.json({ ok: 1 }); }));
app.delete('/api/clientes/:id', adm, h((rq, rs) => { gone(db.prepare('DELETE FROM clientes WHERE id=?').run(rq.params.id)); rs.json({ ok: 1 }); }));

// Pedidos (reservas): checkout público, acompanhamento por código + e-mail e gestão administrativa.
app.post('/api/pedidos', h((rq, rs) => rs.status(201).json({ id: criar(rq.body.cliente || {}, rq.body.itens, rq.body.cupom) })));
// O hóspede cancela a própria reserva (código + e-mail) enquanto ela estiver Pendente ou Confirmada.
app.post('/api/cancelar', h((rq, rs) => {
  const p = db.prepare('SELECT p.id, p.status FROM pedidos p JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ? AND c.email = ?').get(+rq.body.id, String(rq.body.email || '').trim().toLowerCase());
  if (!p) bad('Reserva não encontrada.', 404);
  if (!['Pendente', 'Confirmado'].includes(p.status)) bad('Esta reserva não pode mais ser cancelada.', 409);
  db.prepare("UPDATE pedidos SET status = 'Cancelado' WHERE id = ?").run(p.id); rs.json({ ok: 1 });
}));
app.get('/api/acompanhar', h((rq, rs) => {
  const p = db.prepare('SELECT p.*, c.nome cliente FROM pedidos p JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ? AND c.email = ?').get(+rq.query.id, String(rq.query.email || '').trim().toLowerCase());
  if (!p) bad('Reserva não encontrada. Confira o código e o e-mail.', 404);
  p.itens = db.prepare('SELECT i.*, q.numero FROM itens_pedido i JOIN quartos q ON q.id = i.quarto_id WHERE i.pedido_id = ?').all(p.id); rs.json(p);
}));
app.get('/api/pedidos', adm, h((rq, rs) => { const s = rq.query.q || '';
  rs.json(db.prepare(`SELECT p.*, c.nome cliente, c.email, (SELECT group_concat(qu.numero, ', ') FROM itens_pedido i JOIN quartos qu ON qu.id = i.quarto_id WHERE i.pedido_id = p.id) quartos
    FROM pedidos p JOIN clientes c ON c.id = p.cliente_id WHERE (c.nome LIKE @s OR c.email LIKE @s OR CAST(p.id AS TEXT) = @e) AND (@t = '' OR p.status = @t) ORDER BY p.id DESC`)
    .all({ s: `%${s}%`, e: s, t: rq.query.status || '' })); }));
app.put('/api/pedidos/:id', adm, h((rq, rs) => {
  const st = String(rq.body.status); if (!['Pendente', 'Confirmado', 'Hospedado', 'Concluído', 'Cancelado'].includes(st)) bad('Status inválido.');
  const at = db.prepare('SELECT status FROM pedidos WHERE id = ?').get(rq.params.id); if (!at) bad('Registro não encontrado.', 404);
  // Reativar uma reserva cancelada exige que os quartos ainda estejam livres nas mesmas datas.
  if (at.status === 'Cancelado' && st !== 'Cancelado') db.prepare('SELECT i.quarto_id, i.entrada, i.saida, q.numero FROM itens_pedido i JOIN quartos q ON q.id = i.quarto_id WHERE i.pedido_id = ?').all(rq.params.id)
    .forEach(i => { if (busy(i.quarto_id, i.entrada, i.saida, +rq.params.id)) bad(`O quarto ${i.numero} já foi reservado por outra pessoa nesse período.`, 409); });
  gone(db.prepare('UPDATE pedidos SET status = ? WHERE id = ?').run(st, rq.params.id)); rs.json({ ok: 1 });
}));
app.delete('/api/pedidos/:id', adm, h((rq, rs) => { gone(db.prepare('DELETE FROM pedidos WHERE id=?').run(rq.params.id)); rs.json({ ok: 1 }); }));

// ----- v2: comodidades, avaliações, cupons, auditoria e backup -----
app.get('/api/comodidades', h((rq, rs) => rs.json(db.prepare('SELECT * FROM comodidades ORDER BY nome').all())));
app.get('/api/avaliacoes', h((rq, rs) => rs.json(db.prepare(`SELECT a.nota, a.comentario, a.criado_em, a.quarto_id, q.numero, substr(c.nome, 1, instr(c.nome || ' ', ' ') - 1) nome
  FROM avaliacoes a JOIN clientes c ON c.id = a.cliente_id JOIN quartos q ON q.id = a.quarto_id WHERE (@q = '' OR a.quarto_id = @q) ORDER BY a.id DESC LIMIT 12`).all({ q: String(rq.query.quarto || '') }))));
// Só quem concluiu a estadia (código + e-mail) pode avaliar, uma vez por quarto.
app.post('/api/avaliacoes', h((rq, rs) => {
  const b = rq.body, nota = +b.nota; if (!(nota >= 1 && nota <= 5)) bad('Escolha uma nota de 1 a 5.');
  const p = db.prepare('SELECT p.id, p.cliente_id, p.status FROM pedidos p JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ? AND c.email = ?').get(+b.id, String(b.email || '').trim().toLowerCase());
  if (!p) bad('Reserva não encontrada.', 404); if (p.status !== 'Concluído') bad('Você pode avaliar depois da conclusão da estadia.', 409);
  if (!db.prepare('SELECT 1 FROM itens_pedido WHERE pedido_id = ? AND quarto_id = ?').get(p.id, +b.quarto_id)) bad('Este quarto não pertence à reserva.');
  db.prepare('INSERT INTO avaliacoes(pedido_id,quarto_id,cliente_id,nota,comentario) VALUES(?,?,?,?,?)').run(p.id, +b.quarto_id, p.cliente_id, nota, String(b.comentario || '').trim().slice(0, 400)); rs.status(201).json({ ok: 1 });
}));
app.get('/api/cupom', h((rq, rs) => {
  const c = db.prepare('SELECT codigo, percentual, validade, usos, usos_max FROM cupons WHERE codigo = ? AND ativo = 1').get(String(rq.query.codigo || '').trim().toUpperCase());
  if (!c || c.validade < today() || c.usos >= c.usos_max) bad('Cupom inválido, vencido ou esgotado.', 404); rs.json({ codigo: c.codigo, percentual: c.percentual });
}));
const cpv = b => { need(b, ['codigo', 'percentual', 'validade', 'usos_max']); if (!isDate(b.validade)) bad('Validade inválida.'); return [String(b.codigo).trim().toUpperCase(), Math.floor(+b.percentual), b.validade, Math.floor(+b.usos_max), b.ativo ? 1 : 0]; };
app.get('/api/cupons', adm, h((rq, rs) => rs.json(db.prepare('SELECT * FROM cupons WHERE codigo LIKE ? ORDER BY id DESC').all(`%${rq.query.q || ''}%`))));
app.post('/api/cupons', adm, h((rq, rs) => rs.status(201).json({ id: db.prepare('INSERT INTO cupons(codigo,percentual,validade,usos_max,ativo) VALUES(?,?,?,?,?)').run(...cpv(rq.body)).lastInsertRowid })));
app.put('/api/cupons/:id', adm, h((rq, rs) => { gone(db.prepare('UPDATE cupons SET codigo=?,percentual=?,validade=?,usos_max=?,ativo=? WHERE id=?').run(...cpv(rq.body), rq.params.id)); rs.json({ ok: 1 }); }));
app.delete('/api/cupons/:id', adm, h((rq, rs) => { gone(db.prepare('DELETE FROM cupons WHERE id=?').run(rq.params.id)); rs.json({ ok: 1 }); }));
app.get('/api/auditoria', adm, h((rq, rs) => rs.json(db.prepare('SELECT * FROM auditoria ORDER BY id DESC LIMIT 100').all())));
app.get('/api/backup', adm, (rq, rs) => { const f = path.join(__dirname, 'backup-' + Date.now() + '.db');
  db.backup(f).then(() => rs.download(f, 'hotel-backup.db', () => fs.unlink(f, () => {}))).catch(() => rs.status(500).json({ erro: 'Não foi possível gerar o backup.' })); });

app.get('/api/config', (rq, rs) => rs.json({ demo: ADMIN_PASS === 'admin123' }));
app.use('/api', (rq, rs) => rs.status(404).json({ erro: 'Recurso não encontrado.' }));
app.listen(PORT, () => console.log(`Hotel Meridian em http://localhost:${PORT}`));
