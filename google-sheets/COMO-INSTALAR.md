# Instalar o Plano Financeiro (GitHub Pages + Google Sheets)

- **App oficial:** `https://hraphael1815.github.io/plano-financeiro/`
- **Versão de teste:** `https://hraphael1815.github.io/plano-financeiro/teste/`. Tem dados e conexão separados do app oficial.
- **Dados:** ficam na sua planilha do Google. O app conversa com ela por uma "API" (Apps Script) protegida por chave secreta.

## 1. Planilha + API (Code.gs versão 3)
1. Abra a planilha **Plano Financeiro** (ou crie uma em **https://sheets.new**).
2. Menu **Extensões → Apps Script**.
3. No arquivo **Código.gs**, apague tudo e cole o conteúdo de `google-sheets/Code.gs`. Salve com **Ctrl+S**.
4. **Só na primeira vez:** escolha a função **gerarChave** e clique em **▶ Executar**.
   - Autorize: **Revisar permissões → Avançado → Acessar → Permitir**.
   - Copie a chave que aparece no registro.
   - Se você já tinha gerado uma chave, **não rode de novo**: a chave antiga continua valendo.
5. Para implantar:
   - **Primeira vez:** **Implantar → Nova implantação** → ⚙ **App da Web** → Executar como: **Eu** · Quem pode acessar: **Qualquer pessoa** → **Implantar**. Copie a URL que termina em `/exec`.
   - **Atualizando:** **Implantar → Gerenciar implantações → ✏ → Versão: Nova versão → Implantar**. A URL continua a mesma.

### O que acontece na primeira vez que a versão 3 é usada (automático)
- São criadas cópias de segurança das abas atuais: **"Backup Lançamentos …"** e **"Backup Categorias …"**, ocultas na planilha.
- A aba **Lançamentos** ganha colunas novas **no fim**: responsável, forma de pagamento, cartão, conta, fatura, recorrência, versão. As colunas antigas não mudam.
- Uma nova aba, **Cadastros**, guarda cartões, contas, pagamentos de fatura, orçamentos, metas, recorrências e responsáveis.
- O app converte a categoria antiga **"Cartão"**:
  - cada subitem (Nubank, Neon…) vira um **cartão cadastrado**;
  - as faturas antigas viram compras no crédito na categoria **"Fatura de cartão (histórico)"**;
  - as faturas que estavam pagas ganham um **pagamento de fatura**.
  - Os totais dos meses não mudam.
- A API nova continua aceitando o app oficial antigo. Dá para atualizar o Code.gs antes de atualizar o app.

## 2. Conectar o app
1. Abra o app no computador.
2. **Ajustes → Conectar à planilha do Google** → cole a **URL** e a **chave** → **Conectar**.

A versão de teste precisa ser conectada separadamente. Se ela for conectada **à mesma planilha**, o que você lançar no teste vai para a planilha real.

## 3. Instalar no celular
- **Android (Chrome):**
  1. No app do computador, vá em **Ajustes → Copiar link para outro celular** e envie para você.
  2. Abra o link no Chrome do celular.
  3. Menu **⋮ → Instalar app**.
- **iPhone (Safari):**
  1. Abra o app → **Compartilhar → Adicionar à Tela de Início**.
  2. Abra o app pelo ícone novo → **Ajustes** → cole a URL e a chave.

## Sua esposa
- **Android:** mande o "link para outro celular".
- **iPhone:** mande a URL e a chave separadamente.

## Sincronização entre os dois aparelhos
- **Versão de cada registro:** se os dois mudarem o mesmo lançamento quase ao mesmo tempo, a planilha **não sobrescreve**. O app mostra um **conflito** em Ajustes para você escolher qual versão fica.
- **Sem internet:** os lançamentos ficam guardados no aparelho ("Offline · N pendentes") e são enviados sozinhos quando a conexão volta, mesmo que o app tenha sido fechado.
- **Recorrências** criadas nos dois aparelhos não duplicam: cada lançamento recorrente tem um código fixo.

## Segurança
- A chave fica só nos aparelhos conectados. Ela nunca vai para o código publicado no GitHub.
- O link de configuração usa a parte depois do `#`, que não é enviada a nenhum servidor. Mesmo assim, ele dá acesso às finanças: envie só para quem pode ver.
- Se a chave vazar: rode **gerarChave** de novo. A antiga para de funcionar, e você reconecta os aparelhos com a nova.
- Mexa nos dados **pelo app**. Na planilha, as colunas escondidas (ids, versão) não devem ser alteradas.

## Voltar atrás, se precisar
- As abas **Backup …** guardam os dados como estavam antes da migração.
- No projeto, a marca `antes-atualizacao-completa` do git guarda o código anterior.
