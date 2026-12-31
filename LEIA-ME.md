# Combinado

Tarefas divididas de um jeito que todo mundo vê: grupos, rodízio, tarefas livres para pegar, conversas, calendário, pastas e pontos. Funciona sem internet e sincroniza sozinho.

| Pasta | O que é |
|---|---|
| `app/` | O aplicativo (React Native + Expo). O mesmo código vira APK e site instalável |
| `servidor/` | O servidor (Cloudflare Workers, Durable Objects e D1) |
| `docs/` | Banco de dados, segurança, como atualizar e relatório de testes |

## Colocar no ar

Precisa de um repositório no GitHub só para o Combinado. Nada aqui encosta nos seus outros projetos.

1. Crie um repositório **vazio e privado** e envie esta pasta para ele.
2. No painel da Cloudflare: **Workers & Pages > Create application > GitHub**, escolha o repositório.
3. Preencha:
   - Nome do projeto: `combinado` (tem que ser esse)
   - Root directory: `servidor`
   - Build command: `npm run montar`
   - Deploy command: `npx wrangler deploy`
4. Salve. O banco e as tabelas são criados sozinhos. O endereço será `https://combinado.SEU-SUBDOMINIO.workers.dev`.
5. Se o endereço não for `combinado.nickszxc.workers.dev`, troque em `app/app.json` (aparece em `extra.servidor` e em `intentFilters`).

No Chrome do Android, abra o endereço, toque nos três pontos e em **Instalar app**. Em Configurações > Avisos, toque em **Ligar avisos**: chegam com o app fechado, sem precisar de Firebase.

Pelo computador, sem GitHub: `cd servidor && npm ci && npx wrangler login && npm run publicar`.

## Gerar o APK

A cada mudança em `app/`, o GitHub compila sozinho e publica em **Releases** (`combinado.apk`). Para compilar na hora: **Actions > APK > Run workflow**.

Para assinar com a sua chave (faça uma vez e **guarde o arquivo e a senha**: sem eles não dá para atualizar o app de quem já instalou):

```
keytool -genkeypair -v -keystore combinado.jks -alias combinado -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 combinado.jks > combinado.b64
```

Em **Settings > Secrets and variables > Actions**, crie `CHAVE_B64` (o conteúdo de `combinado.b64`) e `CHAVE_SENHA`.

## Ligar o que depende de conta sua

Tudo já está programado. Sem a configuração, o app esconde o botão ou explica o que falta. Os segredos vão em **Cloudflare > combinado > Settings > Variables and Secrets**, nunca dentro do app.

| Recurso | O que fazer | Sem isso |
|---|---|---|
| Entrar com Google | No Google Cloud, crie um ID de cliente OAuth do tipo *Aplicativo da Web* com o retorno `https://SEU-ENDERECO/auth/google/volta`. Segredos: `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` | O botão não aparece |
| E-mail para trocar senha | Conta no Resend com um domínio verificado. Segredos: `RESEND_API_KEY` e `EMAIL_FROM` | Use o código de recuperação mostrado no cadastro |
| Avisos de mensagem no **APK** fechado | Projeto no Firebase com o pacote `com.nickszxc.combinado`. O `google-services.json` vai no segredo `GOOGLE_SERVICES_JSON` do GitHub; a conta de serviço (JSON inteiro) no segredo `FCM_SERVICE_ACCOUNT` da Cloudflare | No APK, só os lembretes de prazo chegam com ele fechado. No app instalado pelo Chrome, tudo chega |
| Convite abrir direto no APK | Segredo `ANDROID_SHA256` com a impressão digital da sua chave (`keytool -list -v -keystore combinado.jks`) | O link abre no navegador e funciona por lá |

## Custo

Cabe no plano gratuito para família, turma ou time. Os limites diários são **da conta inteira**, divididos com seus outros projetos: 100 mil linhas gravadas e 5 milhões lidas por dia nos Durable Objects, e 5 GB guardados. Se um dia estourar, os Durable Objects da conta param até a meia-noite UTC (21h em Brasília). Para uso grande, ponha o Combinado numa conta Cloudflare separada.

## Rodar no computador

```
cd app && npm ci && npm run web:montar
cd ../servidor && npm ci && npm run dev      # http://localhost:8787
npm test                                     # testes do servidor
node test/ligar.mjs 8800                     # servidor limpo para o teste de tela
cd ../app && npm run teste:tela              # duas pessoas usando o app (Python + Playwright)
```
