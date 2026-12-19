# Livro de receitas

App de receitas para celular (PWA instalável no Android e no iPhone):

- **Receitas próprias** com foto, porções, ingredientes e etapas com timer.
- **Porções ajustáveis**: as quantidades são recalculadas e mostradas sempre no sistema métrico (g/kg, ml/L).
  Na hora de cadastrar dá para usar xícara, colher, copo americano, oz, lb, cup… e o app converte
  (com densidade aproximada para farinha, açúcar, manteiga etc.).
- **Compartilhar / importar** por link ou código: quem abre vê a receita e importa uma cópia.
- **Modo cozinhando**: várias receitas ao mesmo tempo, um timer por etapa, alarme sonoro na tela,
  tela sempre acesa e **notificação push 1 min antes e quando o timer acaba** (mesmo com o app fechado).

Stack: Next.js 16 (Vercel) + Supabase (Auth, Postgres, Storage, pg_cron) + Web Push.

## Como funciona o aviso dos timers

1. Ao iniciar um timer, o app grava em `scheduled_notifications` os avisos (“falta 1 min” e “pronto”).
2. No Supabase, o `pg_cron` roda a cada 10 s uma função que **só quando há aviso vencido** chama
   `POST /api/push/dispatch` no Vercel.
3. A rota envia o Web Push para todos os aparelhos do usuário. Pausar/zerar/encerrar cancela os avisos.

## Como o Supabase nunca fica inativo

- Cron diário do Vercel (`vercel.json`) chama `/api/keepalive`, que faz uma consulta real no banco.
- Além disso, o `pg_cron` e o uso normal do app geram atividade.

---

## Passo a passo do deploy

### 1. Supabase

1. Crie um projeto em <https://supabase.com/dashboard>.
2. **SQL Editor** → cole e rode todo o arquivo [`supabase/schema.sql`](supabase/schema.sql).
3. **Authentication → Sign In / Providers**:
   - **Email**: deixe ativado.
   - **Google**: ative e cole o Client ID/Secret criados no Google Cloud Console
     (OAuth client “Web application”, redirect URI = `https://SEU-PROJETO.supabase.co/auth/v1/callback`).
4. **Authentication → Emails → Magic Link**: para o login por código funcionar dentro do app instalado
   no iPhone, inclua o código no e-mail. Exemplo de corpo:
   ```html
   <h2>Seu código do Livro de receitas</h2>
   <p style="font-size:28px;letter-spacing:6px"><strong>{{ .Token }}</strong></p>
   <p>Ou toque aqui para entrar: <a href="{{ .ConfirmationURL }}">entrar</a></p>
   ```
5. **Authentication → URL Configuration**: Site URL = `https://SEU-APP.vercel.app` e adicione
   `https://SEU-APP.vercel.app/auth/callback` (e `http://localhost:3000/auth/callback` para testes) em Redirect URLs.
6. **Project Settings → API Keys**: copie a *Publishable key* e a *Secret key*
   (as antigas *anon* e *service_role* também funcionam).

### 2. GitHub

```powershell
git remote add origin https://github.com/SEU-USUARIO/livro-de-receitas.git
git push -u origin main
```

### 3. Vercel

1. **Add New → Project** → importe o repositório.
2. Em **Environment Variables**, cadastre todas as variáveis do `.env.local`
   (os valores de VAPID e CRON_SECRET já foram gerados lá; troque as do Supabase pelas reais).
   `VAPID_SUBJECT` deve ser `mailto:` com um e-mail seu.
3. Deploy.

### 4. Ligar o disparo dos pushes (Supabase)

No SQL Editor, rode trocando os valores:

```sql
insert into private.app_config (key, value) values
  ('dispatch_url', 'https://SEU-APP.vercel.app/api/push/dispatch'),
  ('cron_secret',  'O-MESMO-CRON_SECRET-DO-VERCEL')
on conflict (key) do update set value = excluded.value;
```

### 5. Instalar no celular

- **iPhone (iOS 16.4+)**: abra o site no Safari → Compartilhar → *Adicionar à Tela de Início* →
  abra pelo ícone → Ajustes → *Ativar notificações*. (No iPhone, push só funciona com o app instalado.)
- **Android**: Chrome → menu ⋮ → *Instalar app* → Ajustes → *Ativar notificações*.

Em **Ajustes** há um botão “Enviar notificação de teste”.

## Rodar localmente

```powershell
npm install
npm run dev
```

As notificações push precisam de HTTPS e do cron do Supabase apontando para uma URL pública,
então o teste completo é feito no deploy do Vercel.
