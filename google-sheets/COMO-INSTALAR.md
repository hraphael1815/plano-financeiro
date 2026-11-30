# Instalar o Plano Financeiro (GitHub Pages + Google Sheets)

- **App:** fica no GitHub Pages, em `https://hraphael1815.github.io/plano-financeiro/`. As atualizações chegam sozinhas.
- **Dados:** ficam na sua planilha do Google. O app conversa com ela por uma "API" protegida por uma chave secreta.

Você só faz a parte do Google **uma vez**.

## 1. Planilha + API (uma vez só)
1. Abra **https://sheets.new** e dê o nome **Plano Financeiro** à planilha.
   Se você já criou a planilha antes, use a mesma.
2. Menu **Extensões → Apps Script**.
3. No arquivo **Código.gs**: apague tudo e cole o conteúdo de `google-sheets/Code.gs`.
   Se existir um arquivo **index.html** de antes, pode excluí-lo (⋮ → Excluir).
4. Salve com **Ctrl+S**.
5. Na barra de cima, escolha a função **gerarChave** e clique em **▶ Executar**.
   - Na primeira vez ele pede autorização: **Revisar permissões** → sua conta → **Avançado → Acessar (não seguro) → Permitir**. É o seu próprio script.
   - No **Registro de execução** aparece `SUA CHAVE ...`. Copie essa chave.
6. **Implantar → Nova implantação** → engrenagem ⚙ → **App da Web**:
   - **Executar como:** Eu
   - **Quem pode acessar:** **Qualquer pessoa**. Isso é necessário para o app acessar a planilha, e os dados continuam protegidos pela chave.
   - **Implantar** e copie a **URL** (termina em `/exec`).
   - Se você já tinha implantado antes, use **Implantar → Gerenciar implantações → ✏ → Versão: Nova versão**, troque o acesso para "Qualquer pessoa" e implante. A URL continua a mesma.

## 2. Conectar o app
1. Abra o app no computador: `https://hraphael1815.github.io/plano-financeiro/`
2. **Ajustes → Conectar à planilha do Google** → cole a **URL** e a **chave** → **Conectar**.

## 3. Instalar no celular
- **Android (Chrome):**
  1. No app do computador, vá em **Ajustes → Copiar link para outro celular** e mande para você mesmo (WhatsApp, e-mail).
  2. Abra o link no Chrome do celular: o app já entra conectado.
  3. Menu **⋮ → Instalar app** (ou "Adicionar à tela inicial").
- **iPhone (Safari):**
  1. Abra `https://hraphael1815.github.io/plano-financeiro/` → **Compartilhar → Adicionar à Tela de Início**.
  2. Abra o app pelo ícone novo → **Ajustes** → cole a URL e a chave.
  3. No iPhone, o app instalado não enxerga o que foi salvo no Safari. Por isso é preciso colar a URL e a chave dentro do app.

## Sua esposa
- **Android:** mande para ela o mesmo "link para outro celular".
- **iPhone:** mande a URL e a chave separadamente.

O link e a chave dão acesso às finanças: envie só para ela.

## Levar dados que já estão no PC
1. No app antigo (o `index.html` aberto direto do computador): **Ajustes → Exportar backup**.
2. No app novo, já conectado: **Ajustes → Importar backup**.

## Segurança
- A chave fica só nos aparelhos conectados, nunca no código publicado no GitHub.
- Se a chave vazar, rode **gerarChave** de novo no Apps Script. A chave antiga para de funcionar, e você conecta os aparelhos com a nova.
- Mexa nos dados pelo app. Na planilha você pode olhar e filtrar, mas não altere as colunas escondidas (ids).
