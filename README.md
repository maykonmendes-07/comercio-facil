# Comércio Fácil — Sistema Operacional de Frente de Caixa e Gestão Simples

> **"Troque o caderno e a calculadora por um caixa simples que mostra exatamente o que aconteceu no seu comércio."**

SaaS multi-tenant focado em micro e pequenos comércios populares (hortifrutis, padarias, mercadinhos e açougues), projetado com foco em velocidade de digitação/touch, suporte nativo a pesagem fracionada (3 casas decimais), conciliação cega de gaveta no fechamento de caixa e controle de fiado.

---

## 🏗️ Arquitetura do Sistema

O projeto é estruturado em monorepo com isolamento lógico multi-tenant rigoroso:

- **Frontend (`apps/frontend`):** React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons, Decimal.js, Vitest.
  - **Identidade Visual Mercado Fácil & Suporte a Tema Duplo (Modo Claro / Modo Escuro):** Identidade visual inspirada na logo 3D do **Mercado Fácil — Controle Financeiro**, com suporte completo a **Modo Claro** (fundo azul-celeste e ardósia claro `#f8fafc`/`#f0f7ff`, cards em branco translúcido, detalhes em Azul Royal `#0284c7`, Verde Esmeralda `#10b981` e Dourado `#f59e0b` com alto contraste) e **Modo Escuro** (fundo Azul Noite `#060b17` com degradês radiais e acabamento vítreo).
  - **Alternador de Tema Reativo:** Controle dinâmico e persistente no `localStorage` com botão de alternância de tema no cabeçalho e na tela de login.
  - Interface em tela cheia fixa (modo quiosque/POS), eliminando barras de rolagem globais da janela do navegador, com rolagens controladas exclusivamente nos painéis internos de dados.
  - Alvos de toque $\ge 48\text{px}$ para operação ágil em tablets/touchscreens.
  - Cupom digital com cálculo de troco automático.
  - **Interface Otimizada do Caixa & Fluxo Passo a Passo:** Fluxo guiado em 3 etapas com indicador visual de progresso (Passo 1: Selecionar Produto -> Passo 2: Informar Quantidade/Peso em modal focado com atalhos de toque, teclado numérico virtual e cálculo de subtotal em tempo real -> Passo 3: Pagamento e Conclusão com cupom). Remoção dos cards redundantes para maximizar o espaço útil e foco total na agilidade do operador.
  - **Cards de Vendas & Catálogo Zerados para Novos Comércios:** Os cards de vendas superiores (`MetricsBar`: Vendas Hoje, Faturamento Mês, Ticket Médio, Total em Fiado) e o catálogo de produtos iniciam estritamente zerados para comércios recém-criados, consumindo a API `/dashboard/summary` e atualizando-se de forma automática em tempo real a cada venda registrada ou produto cadastrado. Status do caixa sincronizado dinamicamente com o turno aberto/fechado.
  - **Identificação do Operador nas Vendas e Histórico:** Quando o Gerente realiza uma venda através do seu perfil (PDV), o registro é gravado e listado no Histórico de Vendas com seu nome e a identificação visual (`Gerente` ou `Caixa`), enriquecendo o relatório operacional, o comprovante fiscal e o resumo de vendas por operador. Possibilidade de customização imediata do nome de exibição no modal de Perfil.
  - **Gestão de Produtos no Painel do Gerenciador:** Aba dedicada "Produtos & Preços" no painel gerencial, permitindo ao Gerenciador cadastrar novos produtos, editar valores (preços de venda, unidades, estoque e código de barras) e desativar produtos com confirmação segura.
  - **Sincronização em Tempo Real de Produtos Multi-Perfil:** Propagação instantânea dos eventos `product.created`, `product.updated` e `product.deleted` via WebSockets entre o painel do DEV (atualização imediata de KPIs e contadores por estabelecimento), painel do GERENCIADOR e terminal do CAIXA (atualização instantânea do catálogo de vendas).
  - Remoção do botão "Árvore de Perfis" no navbar e footer, mantendo a navegação focada e direta com isolamento estrito de papéis.
- **Backend (`apps/backend`):** NestJS, Prisma ORM, PostgreSQL (ACID), Vitest.
  - Extração estrita de `tenantId` através do token JWT autenticado (proibido via query param ou body).
  - Vendas transacionais ACID (`prisma.$transaction`) com reversão total em caso de falha.
  - Precisão monetária absoluta utilizando colunas `Decimal(12,2)`.
  - Controle de perfis RBAC hierárquico: `DEV` (Administração global da plataforma), `GERENCIADOR` (Gestão administrativa da loja) e `CAIXA` (Operação de frente de caixa e vendas).
  - Autenticação global de plataforma: o perfil `DEV` opera em nível de plataforma e não depende de vínculo com um estabelecimento específico para autenticar e gerenciar a plataforma.
  - Sincronização em tempo real via WebSockets (Socket.IO): Notificação instantânea com isolamento por salas de tenant (`tenant:${tenantId}`) e canal global para DEV, com de-duplicação de eventos, revogação imediata de sessões inativas e re-sincronização autoritativa via REST.

---

## 🚀 Como Executar o Projeto

### Pré-requisitos
- Node.js $\ge 18$
- Docker (opcional para PostgreSQL local) ou instância PostgreSQL

### 1. Clonar e Instalar Dependências
```bash
# Na raiz do projeto:
npm install
```

### 2. Configurar Variáveis de Ambiente
Copie o arquivo `.env.example` para `.env`:
```bash
cp .env.example .env
```
> **Importante:** Defina uma chave secreta forte em `JWT_SECRET` (obrigatória fora do ambiente de testes) e, opcionalmente, configure `DEV_EMAIL` / `DEV_PASSWORD` para o provisionamento inicial do administrador `DEV`.

### 3. Iniciar o Banco de Dados (PostgreSQL)
```bash
docker compose up -d
```

### 4. Executar os Serviços em Desenvolvimento
```bash
# Executar simultaneamente Frontend e Backend:
npm run dev

# Ou executar individualmente:
npm run dev:backend   # API NestJS em http://localhost:3000
npm run dev:frontend  # Interface React em http://localhost:5173
```

### 5. Executar os Testes Automatizados
```bash
# Executar todos os testes da aplicação:
npm run test

# Executar testes específicos por workspace:
npm run test:backend   # 211 testes unitários e de integração (NestJS/Prisma/Vitest)
npm run test:frontend  # 72 testes de componentes e fluxo (React/Vitest)
```

---

## 📊 Entidades do Banco de Dados (Prisma)
- **Tenancy & Auth:** `Tenant`, `User`, `Membership` (Roles: `DEV`, `GERENCIADOR`, `CAIXA`, `OWNER`, `OPERATOR`)
- **Catálogo & Estoque:** `Product`, `StockMovement` (Unidades: `UN`, `KG`, `L`, `PACK`)
- **Caixa & Transações:** `CashSession`, `CashMovement`, `Sale`, `SaleItem`, `Payment`
- **Crédito & Fiado:** `Customer`, `Receivable`, `ReceivablePayment`
- **Auditoria de Conformidade:** `AuditLog` (registro ACID estruturado de ações administrativas)

---

## ⚡ Atualização Automática do Dashboard (Prompt 09)
O painel do **GERENCIADOR** atualiza automaticamente seus indicadores via Socket.IO sem necessidade de refresh manual:
- **Indicadores em Tempo Real:** Vendas de Hoje, Faturamento do Período, Ticket Médio, Vendas por Forma de Pagamento e Vendas por Operador/Caixa.
- **Curva de Saída & Estoque:** Lista dos produtos mais vendidos no mês e alertas proativos de estoque crítico/baixo.
- **De-duplicação & Consistência:** Identificadores únicos (`eventId`) previnem contagem duplicada; reconexão automática (`onReconnect`) efetua re-sincronização autoritativa via API.
- **Isolamento de Estabelecimentos:** Totais financeiros calculados estritamente pelo backend garantem segregação multi-tenant.

---

## 🛡️ Gestão de Acessos, IAM & Revogação Imediata (Prompt 10)
- **Revogação Instantânea de Sessões:** O registro `TokenRevocationRegistry` rejeita imediatamente (HTTP 401 `ACCESS_REVOKED`) tokens emitidos antes de alterações de credenciais ou desativações.
- **Desconexão Forçada de WebSockets:** Ao desativar um usuário ou suspender uma loja, conexões ativas do Socket.IO são desconectadas em tempo real.
- **Proteção do Administrador Único:** Bloqueio no backend impede que o único desenvolvedor master da plataforma seja desativado acidentalmente.
- **Criptografia Segura:** Senhas utilizam bcrypt com salt factor 12, nunca expostas em texto puro.

---

## 🔒 Auditoria, Hardening & Isolamento Multi-Tenant (Prompt 11)
- **Mitigação de Força Bruta:** Limite de 5 tentativas de login consecutivas incorretas com bloqueio temporário por 15 minutos.
- **Isolamento Estrito:** Proibição de injeção de `tenantId` via query params ou payload da requisição (HTTP 403); cabeçalho `x-tenant-id` restrito exclusivamente ao perfil DEV.
- **Segurança de Resposta & Logs:** Prevenção contra data leakage em falhas de autenticação e logs higienizados sem senhas ou tokens.

---

## 👥 Matriz de Permissões (RBAC) & Homologação (Prompt 12)

| Funcionalidade / Rota | DEV (Master) | GERENCIADOR / OWNER | CAIXA / OPERATOR |
| :--- | :---: | :---: | :---: |
| Painel Global & Gestão de Lojas | ✅ | ❌ | ❌ |
| Auditoria Global do Sistema | ✅ | ❌ | ❌ |
| Painel Gerencial da Loja | ✅ | ✅ | ❌ |
| Gestão de Produtos & Estoque | ✅ | ✅ | ❌ |
| Gestão de Operadores & Reset de Senhas | ✅ | ✅ | ❌ |
| Frente de Caixa (PDV) & Vendas | ✅ | ✅ | ✅ |
| Abertura e Fechamento de Caixa | ✅ | ✅ | ✅ |
| Consulta ao Caderno de Fiado | ✅ | ✅ | ✅ (Registros do Caixa) |

---

## 🚀 Otimizações de Desempenho & Índices (Prompt 13)
- **Índices de Banco (Prisma):**
  - `Product`: `@@index([tenantId, isActive])`, `@@index([tenantId, category])`, `@@index([barcode])`
  - `Sale`: `@@index([tenantId, createdAt])`, `@@index([tenantId, status])`
  - `SaleItem`: `@@index([productId])`, `@@index([tenantId])`
  - `CashSession`: `@@index([tenantId, status])`
- **Frontend Observável & Leve:** Cache eficiente, deduplicação de eventos WebSocket, re-renderizações minimizadas via `useCallback` e `useMemo`.
- **Sincronização Reativa do Dashboard DEV:** Cards de KPI calculados de forma reativa a qualquer edição de comércio, gerente, operador ou produto, com recarregamento autoritativo em tempo real e filtros estritos de produtos ativos (`isActive: true`), garantindo contagem exata e sincronizada sem contabilizar itens desativados ou excluídos tanto nos KPIs gerais quanto nos cartões e botões de cada estabelecimento.
- **Identidade Visual Mercado Fácil & Temas Claro/Escuro:** Interface moderna com suporte completo a alternância de Modo Claro e Modo Escuro persistente em `localStorage`, nova logomarca "Mercado Fácil - Controle Financeiro", contraste aprimorado com tipografia nítida (cinza grafite/preto no modo claro e textos iluminados no modo escuro) garantindo acessibilidade, legibilidade e elegância visual em todos os dashboards e terminais de caixa.
- **Caderno de Fiado Digital & Controle de Crédito:**
  - **Aba "Caderno de Fiado" no Painel do Gerenciador:**
    - Visualização consolidada de todos os clientes fiados da loja, com filtros por status (*Todos*, *Em Débito*, *Em Dia*), busca por nome/telefone e KPIs de Dívida Total e Clientes em Débito.
    - **Extrato Completo do Cliente:** Histórico detalhado de todas as compras realizadas, discriminando data e hora, itens comprados (nome do produto, quantidade, preço unitário e subtotal), além do histórico de quitações parciais ou totais.
    - **Abatimento e Quitação de Dívida:** Modal de recebimento com opção de quitação total com um clique ou abatimento parcial, múltiplos métodos de pagamento (Dinheiro, PIX, Débito, Crédito) e conciliação automática com a gaveta de dinheiro caso recebido em espécie.
    - **Cadastro de Clientes Fiado:** Formulário seguro com validações e minimização de dados conforme a LGPD (nome obrigatório, telefone/WhatsApp, CPF/documento opcional e limite de crédito).
  - **Integração no Perfil Caixa (Frente de Caixa / PDV):**
    - Na seleção da forma de pagamento "FIADO", o operador visualiza os clientes cadastrados com telefone e saldo devedor atual.
    - Botão integrado **"+ Novo Cliente"** diretamente na tela de finalização de venda, permitindo cadastrar um novo cliente fiado na hora e selecioná-lo automaticamente para a venda.
    - A cada nova venda a fiado, o valor total é somado imediatamente ao saldo devedor do cliente (`currentDebt`).
- **Vínculo Estrito e Isolamento de Caixas por Estabelecimento:**
  - Cada operador com perfil `CAIXA` pertence exclusivamente ao comércio do seu respectivo `GERENCIADOR`. O sistema impede reutilização de credenciais de operadores entre múltiplos comércios.
  - O modal de Gestão da Equipe (`TeamManagementModal`) opera de forma 100% autoritativa conectada ao backend, garantindo feedback de carregamento, estado vazio explicativo caso não haja caixas na loja e exclusão funcional com feedback instantâneo de erros e remoção de registros.
- **Edição de Perfil no Navbar & Ajustes do Painel DEV:**
  - **Remoção de "Auditoria Global":** Remoção do botão do painel administrativo DEV, simplificando a interface para focar exclusivamente no gerenciamento de comércios, gerenciadores e suporte operacional.
  - **Edição de Perfil no Navbar:** Botão dedicado "Editar Perfil" com modal interativo (`EditProfileModal`) permitindo ao usuário DEV atualizar seu e-mail e alterar sua senha com confirmação e alternância de visibilidade.
  - **Endpoint Autoritativo (`PATCH /users/me/profile`):** Atualização de credenciais com validação estrita de e-mail único, hash criptográfico de alta entropia (bcrypt salt 12) e revogação instantânea de sessões antigas (`TokenRevocationRegistry`), garantindo integridade de acessos e persistência imediata na sessão do usuário.
- **Usuário Master DEV & Vínculo Automático Multi-Tenant:**
  - **Administrador Master da Plataforma:** O usuário DEV Master é configurado via variáveis de ambiente (`DEV_EMAIL` e, opcionalmente, `DEV_PASSWORD` no bootstrap/seed) e identificado pelo papel `role: 'DEV'` no banco de dados, com proteção estrita contra desativação acidental.
  - **Vínculo Automático com Todos os Estabelecimentos:**
    - Rotina de bootstrap (`ensureMasterDevAndLinkAllTenants`, executada apenas quando `DEV_EMAIL` estiver configurada) garante que o usuário DEV Master existente possua membership ativa com `role: 'DEV'` para todos os comércios presentes no banco de dados.
    - Na criação de qualquer novo comércio (seja via painel administrativo ou cadastro protegido), o sistema vincula automaticamente o usuário configurado em `DEV_EMAIL` (caso já exista no banco) ao novo estabelecimento com papel `DEV` dentro da transação ACID.

---

## 📱 PWA (Progressive Web App) & Suporte Mobile Completo
O sistema possui suporte nativo a **PWA** e interface adaptada para dispositivos móveis:
- **Banner de Instalação em Tela (`PwaInstallPrompt`):**
  - **Android / Chrome / Edge:** Captura automática do evento nativo `beforeinstallprompt` com botão interativo "Instalar Agora" fixado na tela.
  - **iOS / Safari (iPhone e iPad):** Detecção inteligente com guia visual passo a passo instruindo o usuário a tocar no botão Compartilhar (⎋) e selecionar "Adicionar à Tela de Início" (⊞).
  - **Detecção Standalone:** Oculta automaticamente o banner caso o sistema já esteja sendo executado em modo instalado.
  - **Memória de Sessão:** Opção de dispensar temporariamente o banner sem incomodar o fluxo de trabalho da sessão atual.
- **Responsividade Mobile & Suporte a Viewport Dinâmico:**
  - Uso de unidades modernas `100dvh` para evitar rolagem indesejada causada pela barra de navegação retrátil dos navegadores mobile.
  - Alvos de toque $\ge 48\text{px}$ com feedback tátil e tipografia legível em telas pequenas.
  - Ajuste de cards de login e painéis para uso contínuo em celulares e tablets.
- **Service Worker Inteligente (`sw.js`):** Cache *Stale-While-Revalidate* para assets estáticos e fontes, e estratégia estrita *Network-First* para chamadas financeiras da API e WebSockets do Socket.IO.
- **Web App Manifest (`manifest.webmanifest`):** Configurado com tema `#0284c7`, fundo escuro e suporte a ícones adaptativos maskable.

---

## ⚡ Performance, Velocidade & Code-Splitting Inteligente
Para garantir carregamento ultrarrápido inclusive em conexões móveis (3G/4G) em celulares e tablets populares:
- **Code-Splitting com `React.lazy()` & `Suspense`:** Os módulos administrativos (`DevDashboard`, `ManagerDashboard`, `TeamManagementModal`, `StoreSettingsModal` e `EditProfileModal`) são carregados estritamente sob demanda.
- **Otimização de Chunks Rollup/Vite:** Separação automática de fornecedores (`vendor-react`, `vendor-icons`, `vendor-utils`, `vendor-socket`), reduzindo o tamanho do arquivo principal de entrada de **~605 kB para apenas 84 kB** (redução de mais de 85% no payload inicial).
- **Zero Hooks Violation:** Todos os modais seguem estritamente as regras de ciclo de vida do React 18, prevenindo congelamentos e garantindo estabilidade total.

---

## 🖨️ Impressão Térmica de Cupom (Bobinas 58mm / 80mm)
O terminal de frente de caixa (`PosTerminal`) possui integração para impressoras térmicas padrão de balcão:
- **Botão "Imprimir Cupom":** Dispara a rotina nativa de impressão do navegador com foco no comprovante.
- **Folha de Estilo Especializada (`@media print`):** Oculta toda a interface do sistema (navegação, métricas, botões e catálogo) e renderiza exclusivamente o cupom formatado em preto e branco com largura de 80mm/58mm, tipografia monoespaçada de alta legibilidade, identificação do comércio, operador, data/hora e cálculo de troco.

---

## 🔒 Conformidade com a LGPD (Lei Geral de Proteção de Dados)
Em cumprimento à Lei 13.709/2018 (Artigo 18 - Direito do Titular / Direito ao Esquecimento):
- **Anonimização Segura de Clientes:** Rota dedicada `POST /receivables/customers/:customerId/anonymize` (restrita aos perfis `GERENCIADOR`, `OWNER` e `DEV`).
- **Validação de Saldo Devedor:** Impede a anonimização caso o cliente possua fiado em aberto pendente de quitação.
- **Integridade Fiscal & Contábil Preservada:** Os dados pessoais sensíveis (`name`, `document` / CPF, `phone`, `creditLimit`) são limpos/substituídos por identificadores neutros (`Cliente Anonimizado #ID`), preservando o histórico financeiro e fiscal das transações passadas (`Sale`) para auditoria obrigatória.



