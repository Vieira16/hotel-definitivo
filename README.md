# Hotel Meridian – e-commerce de hospedagem

Tema: **E-commerce** (produtos = quartos, carrinho, pedidos = reservas, clientes e status de compra), aplicado a um hotel.
Pagamento real não está incluído. Todos os dados são fictícios.

## Objetivo
Permitir que o hóspede encontre quartos livres por período, monte um carrinho, finalize a reserva e acompanhe o status. A administração gerencia quartos, clientes e reservas.

## Funcionalidades
- Catálogo com **busca**, **filtro** (categoria, capacidade, disponibilidade por datas) e **ordenação** (preço, capacidade).
- Carrinho (salvo no navegador), checkout com validação e código da reserva.
- **Bloqueio de conflitos:** um quarto não pode ser reservado duas vezes no mesmo período (verificado no servidor, dentro de uma transação).
- Acompanhamento da reserva por código + e-mail.
- Painel administrativo (senha): **CRUD** de quartos e clientes, edição de status e exclusão de reservas, com busca e filtro por status.
- Interface responsiva (computador e celular).
- **Personalização** (botões ◐ e ⚙ no topo): tema automático/claro/escuro, cor de destaque, tamanho do texto, densidade dos cartões e animações; tudo salvo no navegador.
- **Favoritos** nos quartos, com filtro “Só favoritos”.
- **Cancelamento pelo hóspede** (código + e-mail) enquanto a reserva estiver Pendente ou Confirmada.
- **Painel administrativo** com receita, ocupação de hoje, reservas por status, próximas entradas e exportação de reservas em CSV.
- Proteção simples contra tentativas repetidas de login (5 erros = 1 minuto de espera).

## Tecnologias e justificativas
| Item | Escolha | Motivo |
|---|---|---|
| Front-end | HTML, CSS e JavaScript puro | Sem build; fácil de explicar e depurar |
| Back-end | Node.js + Express | API REST simples e amplamente documentada |
| Banco | SQLite (`better-sqlite3`) | Relacional, com chaves e restrições; não exige instalar servidor (arquivo `hotel.db` criado sozinho) |

> Confirme com o(a) docente a aprovação do tema, do escopo e das tecnologias antes de apresentar.

## Pré-requisitos
- Node.js 18 ou superior (`node -v`)
- Internet apenas para instalar dependências, fontes e fotos de exemplo

## Instalação e execução local
```bash
npm install
npm start
```
Abra **http://localhost:3000**. Na primeira execução o banco é criado e populado com dados de demonstração.
Para reiniciar os dados, pare o servidor, apague `hotel.db` e execute `npm start` novamente.

Variáveis opcionais: `PORT` (padrão 3000) e `ADMIN_PASS` (padrão `admin123`).

## Credenciais de demonstração
- Administração (`#/admin`): senha **admin123**
- Acompanhar reserva: código **1** com e-mail **ana@exemplo.com** (também `bruno@exemplo.com` código 2, `carla@exemplo.com` código 3, `diego@exemplo.com` código 4)

## Modelo do banco de dados
```mermaid
erDiagram
  categorias ||--o{ quartos : classifica
  clientes ||--o{ pedidos : faz
  pedidos ||--|{ itens_pedido : contem
  quartos ||--o{ itens_pedido : reservado_em
  categorias { int id PK  text nome UK }
  quartos { int id PK  text numero UK  int categoria_id FK  int capacidade  real preco  text descricao  text imagem  int ativo }
  clientes { int id PK  text nome  text email UK  text telefone }
  pedidos { int id PK  int cliente_id FK  text status  real total  text criado_em }
  itens_pedido { int id PK  int pedido_id FK  int quarto_id FK  text entrada  text saida  real diaria }
```
- `quartos.numero` e `clientes.email` são únicos; `capacidade` e `preco` têm `CHECK > 0`.
- `pedidos.status` aceita apenas: Pendente, Confirmado, Hospedado, Concluído, Cancelado.
- `itens_pedido` tem `CHECK (saida > entrada)`; excluir um pedido remove seus itens (`ON DELETE CASCADE`).
- Quarto ou cliente com reservas **não pode ser excluído** (chave estrangeira), e o sistema mostra uma mensagem clara.
- `diaria` guarda o preço no momento da compra (o histórico não muda se o preço do quarto mudar).

## Validação e segurança básica
- Validação no navegador (campos obrigatórios, e-mail, números) e no servidor (campos, e-mail, datas, capacidade, preço, conflito de datas).
- Consultas SQL parametrizadas (sem concatenar entradas do usuário) e saída HTML escapada.
- Erros internos retornam mensagem genérica; detalhes técnicos ficam apenas no console do servidor.
- Rotas administrativas exigem token obtido no login.

## API resumida
`GET /api/quartos`, `GET /api/categorias`, `POST /api/pedidos`, `GET /api/acompanhar` (públicas) · `POST /api/cancelar` (por código + e-mail) · `POST /api/login` · `GET /api/stats` (admin) · `/api/quartos`, `/api/clientes`, `/api/pedidos` (POST/PUT/DELETE/GET, administrativas).

## Estrutura
```
server.js        API, banco e dados de demonstração
public/index.html, css/style.css, js/app.js
```

## Uso de IA
Ferramenta: **Claude (Anthropic)**. Atividades: planejamento e geração do código inicial. *(Edite: descreva o que a equipe revisou, testou e alterou. Se não usou IA, escreva “IA não utilizada”.)*

## Limitações conhecidas
- Autenticação administrativa simples (uma senha, token em memória; reiniciar o servidor exige novo login).
- Sem pagamento real, sem e-mail de confirmação e sem contas de hóspede.
- Fotos de exemplo vêm de um serviço externo; sem internet o cartão exibe apenas um degradê.

## Contribuições da equipe
*(Preencha: nome de cada integrante e suas tarefas.)*

## Novidades da versão 2.0

### Banco de dados (migração automática)
O banco agora usa **migrações versionadas** (`PRAGMA user_version`): ao iniciar, o servidor aplica as melhorias sem apagar os dados existentes. Foram adicionadas:

```mermaid
erDiagram
  quartos ||--o{ quarto_comodidades : possui
  comodidades ||--o{ quarto_comodidades : descreve
  pedidos ||--o{ avaliacoes : recebe
  quartos ||--o{ avaliacoes : avaliado_em
  clientes ||--o{ avaliacoes : escreve
  cupons ||--o{ pedidos : desconta
  comodidades { int id PK  text nome UK }
  avaliacoes { int id PK  int pedido_id FK  int quarto_id FK  int cliente_id FK  int nota  text comentario }
  cupons { int id PK  text codigo UK  int percentual  text validade  int usos_max  int usos  int ativo }
  auditoria { int id PK  text quando  text acao }
```
- `quarto_comodidades`: relação N:N entre quartos e comodidades (filtro por comodidade no catálogo).
- `avaliacoes`: nota de 1 a 5, uma por quarto de cada reserva, só depois de a estadia estar **Concluída** (código + e-mail).
- `cupons`: percentual (1 a 90), validade, limite e contagem de usos; consumido na mesma transação do pedido (`pedidos.cupom` e `pedidos.desconto`).
- `auditoria`: registra automaticamente todo POST/PUT/DELETE feito na administração.
- Índices para acelerar a checagem de conflito de datas; backup do banco com um clique (painel).
- Cupons de teste: `BEMVINDO10` (10%) e `VERAO15` (15%).

### Qualidade de vida
Cupom com resumo de preço e esvaziar carrinho; dados do hóspede e código da última reserva lembrados; acompanhamento preenchido sozinho; adicionar ao calendário (.ics); imprimir comprovante; avaliar a estadia; detalhes do quarto com avaliações; filtro por comodidade e ordenação por nota; saída preenchida a partir da entrada; carregamento com esqueleto; atalhos `/` (buscar) e `c` (carrinho); administração com cupons, auditoria e backup.

## Versão 2.1 (refinamento)
- **Visual:** hero desenhado em CSS (sem foto externa), sombras e foco refinados, cartões com ilustração de reserva quando a foto não carrega, botão de reservar na cor de destaque, tabelas com cabeçalho fixo, rodapé em colunas, ícone e metadados da página, link “Ir para o conteúdo” (acessibilidade).
- **Correções:** datas “de hoje” agora usam o fuso local (antes, à noite no Brasil, o dia virava o seguinte); status de reserva é validado; reativar uma reserva cancelada verifica se o quarto ainda está livre; sessão administrativa expira em 8 horas; senha comparada em tempo constante; cabeçalhos básicos de segurança.
- **Demonstração:** a dica da senha `admin123` só aparece enquanto a senha padrão estiver em uso (defina `ADMIN_PASS` para esconder).
