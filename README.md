# Cardápio Pastelaria Rufatto — painel de edição

Painel para editar sabores, descrições e preços do cardápio e baixar PNG/PDF
(inclusive as versões para a gráfica). Fica na pasta
`Cardápio Pastelaria Rufatto — painel de edição/`.

## Publicar na Vercel

1. **Importar o repositório** na Vercel. Em *Settings → General → Root Directory*,
   escolha a pasta `Cardápio Pastelaria Rufatto — painel de edição`.
   Framework: *Other*, sem comando de build.
2. **Criar o Redis do limite de tentativas:** *Storage* (ou *Marketplace*) →
   **Upstash for Redis** → plano gratuito → conectar ao projeto. Isso cria
   `KV_REST_API_URL` e `KV_REST_API_TOKEN` sozinho.
3. **Variáveis de ambiente** (*Settings → Environment Variables*):
   - `PAINEL_PIN`: o PIN de 4 números.
   - `PAINEL_SEGREDO`: um texto longo e aleatório (32 caracteres ou mais).
     Para gerar um: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
4. Fazer um novo deploy depois de criar as variáveis.

Se faltar o PIN, o segredo ou o Redis, o painel fica bloqueado e mostra uma mensagem dizendo o que falta.

## Como o acesso é protegido

- Todo o painel (páginas, scripts e imagens) passa pelo `middleware.js`: sem
  sessão válida, vai para `login.html`.
- O PIN certo cria um cookie assinado (HMAC), que o JavaScript da página não lê, e vale 30 dias.
  Trocar o PIN ou o segredo encerra todas as sessões.
- **Limite de tentativas** (`lib/limite.js`): 5 por IP a cada 15 minutos e
  20 no total por hora. Cada tentativa é contada antes de o PIN ser conferido,
  então tentativas em paralelo não furam o limite. Acertar o PIN zera a contagem.
  Com isso, testar os 10 mil PINs levaria semanas. Se alguém tentar,
  novos logins ficam bloqueados por até 1 hora, mas quem já está logado continua usando.

## Testar no computador

O servidor simples (`node .claude/servidor.js`) mostra o painel sem o PIN.
Para testar o login, use `vercel dev` com as variáveis acima.
Para testar sem Redis, use `PAINEL_SEM_LIMITE=1`, só localmente.
