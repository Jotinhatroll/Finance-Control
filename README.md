# Finance Control 1.0
Sistema web pessoal em português (BRL). React, Vite, TypeScript, Tailwind CSS, Recharts, Supabase Auth e PostgreSQL. Responsivo, modo claro/escuro e instalação como PWA em navegadores compatíveis.

## 1. Testar imediatamente
Pré-requisito: Node.js 22 (LTS) e npm. Extraia o ZIP e abra a pasta `finance-control` no VS Code.
```bash
npm ci
npm run dev
```
Abra http://localhost:5173. Sem variáveis Supabase, a aplicação entra em **demonstração** com dados fictícios. É possível editar, cadastrar, excluir e testar importações; os dados ficam no armazenamento local do navegador. Não use esse modo para finanças reais: não tem login nem sincronização. A interface e os dados fictícios não usam dados pessoais de nenhum usuário.

## 2. Configurar o banco real
1. Crie um projeto próprio em https://supabase.com. Não reutilize projetos com dados existentes sem revisão.
2. Abra SQL Editor e execute integralmente `supabase/setup.sql` (schema e políticas RLS).
3. No projeto, copie a URL e a **chave publicável** (publishable key; nunca secret/service_role).
4. Copie `.env.example` para `.env.local` e preencha:
```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_SUA_CHAVE
```
5. Em Authentication > URL Configuration, configure Site URL e Redirect URLs para o domínio real e localhost (http://localhost:5173). Confirme que Email/Password está habilitado, configure confirmação de e-mail e, para produção, SMTP adequado.
6. Reinicie o Vite. Agora aparece login; crie sua conta, confirme o e-mail quando solicitado e crie a primeira conta bancária. A base real começa vazia. Não compartilha dados com a demonstração.

O frontend usa somente a chave publicável; a autenticação identifica o usuário e RLS restringe leitura/gravação/exclusão à sua linha. O registro contém um documento JSONB com todos os módulos e revisão otimista para impedir sobrescrita acidental de sincronizações concorrentes. A chave primária `user_id` é indexada. Não há tabela pública anônima. Não há API de banco, senha bancária ou serviço de Open Finance.

Referências oficiais:
- https://supabase.com/docs/guides/auth/quickstarts/react
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/api/api-keys

## 3. GitHub Codespaces
1. Crie um repositório privado no GitHub.
2. Envie o **conteúdo da pasta finance-control** à raiz (inclua arquivos ocultos `.devcontainer`, `.github`, `.gitignore` etc.; não envie arquivo .env.local).
3. Code > Codespaces > Create codespace. O devcontainer instala dependências com npm ci.
4. Crie .env.local com as variáveis, se desejar modo real; use npm run dev.
5. Abra a porta 5173 pelo painel Ports. Mantenha a porta privada. Adicione o endereço do Codespaces nos redirecionamentos de autenticação Supabase se testar login nele.

## 4. Publicar no GitHub Pages (gratuito)
1. No repositório, acesse **Settings > Pages** e selecione **GitHub Actions** em **Source**.
2. Na aba **Actions**, execute o workflow **Publicar Finance Control** (Run workflow) na branch main, caso não seja executado automaticamente.
3. Acesse https://jotinhatroll.github.io/Finance-Control/ após o deploy.
4. No Supabase, em **Authentication > URL Configuration**, configure **Site URL** como https://jotinhatroll.github.io/Finance-Control/ e inclua a mesma URL na lista de redirecionamentos. Isso permite confirmação de e-mail e recuperação de senha no caminho correto.

O workflow compila os assets com a base /Finance-Control/ e usa somente a URL e a chave publicável do projeto Finance Control. Nunca adicione uma chave secreta ou service_role.

## 4.1. Publicar na Vercel
1. Importe o repositório no painel da Vercel, framework Vite.
2. Root Directory: raiz do projeto; build: npm run build; output: dist.
3. Em Environment Variables, configure as duas variáveis VITE_SUPABASE_* para uso real. Sem elas, o deploy funcionará em demonstração.
4. Faça deploy. Atualize Site URL e Redirect URLs do Supabase para a URL HTTPS.
5. Teste login, cadastro, recuperação de senha e acesso com dois usuários antes de inserir informações reais.

## 5. Módulos e regras
- Visão geral: saldo confirmado até hoje, receitas e despesas confirmadas por mês, economia, patrimônio líquido estimado, evolução e categorias, metas, vencimentos.
- Movimentações: receitas, despesas, transferências, pendências e confirmação; filtro por mês, busca e status. Valores armazenados em centavos inteiros.
- Contas bancárias: saldo inicial + operações confirmadas até hoje; transferências não são receita nem despesa.
- Cartões: compras parceladas em centavos exatos; fechamento/vencimento ajustados ao último dia de meses curtos; fatura atribuída ao mês de vencimento. Compras são despesas no mês da fatura, pagamento reduz caixa e não é nova despesa. Limite disponível desconta parcelas abertas, inclusive futuras.
- Orçamentos: despesa prevista por categoria/mês, percentuais e alertas; metas: apontamento de saldo reservado (não retira dinheiro de contas). Dívidas: saldo devedor, juros e parcelas informados manualmente; investimentos: aportes e valor atual informados manualmente. Para movimentar o caixa, cadastre também a operação bancária correspondente; cuidado para não contabilizar valores duplicados.
- Recorrências: geração mensal de pendências para horizonte de 12 meses ao cadastrar/abrir o app ou clicar atualizar. Pausar ou excluir regra NÃO remove lançamentos já gerados; exclua os que não ocorrerão. Sem execução em segundo plano no servidor.
- Planejamento: projeção a partir do saldo atual; soma receitas e despesas pendentes/futuras registradas e faturas abertas por mês. Não é previsão garantida, não inclui automaticamente dívidas/investimentos cadastrados isoladamente nem atrasos de meses anteriores. Registre parcelas/receitas previstas como movimentações.
- Calendário: vencimentos e lançamentos; seleção de mês.
- Importação CSV com delimitador vírgula ou ponto e vírgula; cabeçalho data/descrição/valor; data ISO ou DD/MM/AAAA; valor negativo=saída. OFX bancário com blocos STMTTRN (texto UTF-8). Prévia, sugestões por palavras-chave e possíveis duplicatas por FITID ou combinação conta/data/nome/valor.
- Exportação: planilha Excel XML (aberta pelo Excel), PDF pelo diálogo de impressão do navegador, e backup JSON. Backup é exportação de dados, não há restauração automática pelo app. Não compartilhe arquivos com terceiros.
- PWA: manifesto e service worker apenas para arquivos estáticos. Nunca armazena respostas Supabase em cache; acesso aos dados reais requer internet. Compatibilidade de instalação depende do navegador.
- Alertas internos no app; não há push/e-mail, nem conexão bancária automática.

## 6. Verificar e testar
```bash
npm test
npm run build
npm run preview
```
Testes automatizados de domínio cobrem parcelas, fechamento, transferência, pagamento de fatura, recorrências, CSV/OFX e dados fictícios. Também foi realizado teste de navegação automatizado em Chromium, incluindo cadastro, recarga, todos os módulos, modo escuro e navegação mobile.
Teste adicional RLS em ambiente PostgreSQL emulado (PGlite):
```bash
npm install --no-save --package-lock=false @electric-sql/pglite
node tests/rls.mjs
```
Em ambiente Supabase real, crie usuários A e B e confirme que B não acessa a linha de A, inclusive pela API REST, e que acesso não autenticado falha. O teste PGlite valida SQL local e simula auth.uid(); não substitui o teste integrado com Auth/Data API no projeto real.

## 7. Limitações e decisões técnicas
Esta é uma primeira versão avançada, não um serviço financeiro auditado. O banco JSONB de documento único foi escolhido para simplicidade e atualização atômica, adequado a um único usuário por espaço; não há normalização relacional por transação, versionamento histórico dos registros, validação integral de domínio no servidor ou auditoria contábil. Limite de aproximadamente 10 MB por espaço. Não faz cotação de investimentos, amortização automática, conciliação bancária nem conta compartilhada. Relatórios consideram o período selecionado, série de 6 meses e resumo anual; o CSV/OFX não cobre todos os formatos proprietários de bancos. Teste o deploy com dados fictícios antes de inserir informação real; Foi criado um projeto Supabase independente com as políticas RLS instaladas e verificadas; a publicação no GitHub Pages exige a configuração de Source e URLs de autenticação. Nenhuma chave secreta ou senha foi incluída.

### Recorrências e dívidas vinculadas

- Em **Recorrências**, use o lápis para alterar valor, categoria, conta ou vencimento. Escolha o primeiro vencimento da alteração: somente ocorrências futuras pendentes da mesma série são substituídas; registros pagos e vencidos são preservados. Ao criar uma recorrência semelhante (mesmo nome normalizado, conta e tipo), a aplicação oferece atualizar a regra existente.
- A exclusão da regra pode remover parcelas futuras pendentes com confirmação, preservando histórico; recorrências vinculadas a dívidas precisam ser desvinculadas antes.
- Lançamentos manuais novos começam pendentes; marcar uma data futura como confirmada exige confirmação. Despesas de cartão mantêm sua contabilidade própria de fatura.
- Em **Configurações → Planejamento**, escolha o mês inicial. A visão abre nesse mês ou no mês atual, quando posterior.
- Em **Dívidas**, vincule uma recorrência de despesa já existente e informe primeiro mês e quantidade de parcelas do acompanhamento. A dívida não cria outra despesa; acompanha as parcelas da mesma série e calcula o total contratado restante, limitando a geração à última parcela. O saldo de quitação do banco é separado e opcional: não se presume que o valor integral de cada parcela amortize o principal.

Compras já divididas em parcelas podem ser vinculadas à dívida diretamente, sem criar uma regra de recorrência. Informe o total original de parcelas e quantas foram pagas antes do mês inicial registrado para preservar o histórico sem duplicar despesas.
