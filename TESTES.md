# Verificação da versão 1.0
- Build Vite + TypeScript: aprovado em modo demonstração e com variáveis de configuração fictícias de Supabase.
- Testes de domínio: 7/7 aprovados (parcelamento, fechamento, transferência, fatura, recorrência, extratos, indicadores).
- Navegação automatizada Chromium: aprovado. Dashboard, criação de lançamento, persistência após recarga, abertura dos 18 módulos, tema escuro, menu mobile. Capturas de desktop/mobile inspecionadas.
- SQL/RLS: script executado em PGlite (PostgreSQL emulado), com auth.uid() simulado. Leitura pelo proprietário permitida; leitura/escrita cruzada e acesso anônimo bloqueados.
- npm audit --omit=dev: 0 vulnerabilidades conhecidas nas dependências de produção no momento do teste.
- Não testado: autenticação real, envio de e-mail, API do projeto Supabase real, publicação Vercel, instalação PWA em aparelhos reais e variações de todos os formatos bancários.

## Atualização GitHub Pages
- Build de produção com base /Finance-Control/ e credencial publicável: aprovado.
- Sete testes automatizados: aprovados.
- Supabase real: tabela criada; RLS habilitado e forçado, quatro políticas, SELECT anônimo negado, SELECT autenticado permitido conforme política, nenhum registro inicial e nenhum alerta do advisor de segurança.
- Publicação e confirmação por e-mail dependem da configuração do GitHub Pages e dos redirecionamentos do Supabase.
