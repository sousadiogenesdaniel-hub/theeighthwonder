# The Eighth Wonder

App pessoal de finanças. Abre no navegador, instala como aplicativo no celular e funciona sem internet. Nenhum banco é conectado:
tudo é registrado à mão ou lido de um arquivo que a própria pessoa escolhe.

## O que faz (versão 2)

- **Contas:** lista com check. Cada conta é *fixa* (repete o valor), *variável* (todo mês tem, com outro valor) ou *só neste mês*. As parcelas das dívidas aparecem sozinhas e somem quando acabam.
- **Anotar compra:** também pelo atalho no ícone do app. No cartão, consome o valor já reservado para a fatura e mostra quanto ainda cabe, também no topo de Contas e da Previsão; sugere os locais de sempre; ao importar a fatura, a compra real toma o lugar da anotada. No Pix ou débito, sai do placar do mês na hora.
- **Categorias e pizza:** cada conta ou dívida tem uma categoria, as mesmas de Faturas. A pizza de Contas mostra o mês inteiro, e a fatura importada se divide pelas categorias das compras.
- **Investimentos, doações e outros:** segunda lista com check. O app reconhece cada um pelo nome, dá para corrigir, e o total de investimentos fica sempre no topo de Contas e da Previsão.
- **Placar do mês:** receitas líquidas menos tudo o que já tem check, nas duas listas.
- **Receitas:** salário (um ou mais), 13º, férias, diárias ou outra com nome livre. Impostos e taxas saem do bruto. O salário pode ser repetido no mês seguinte com um toque.
- **Dívidas:** quanto falta, parcelas de cada mês e quitação de uma vez.
- **Faturas:** Nubank e Banco do Brasil, em abas separadas, só para consulta. Lê fatura do cartão ou extrato da conta em OFX ou CSV e estuda os gastos por categoria.
- **Previsão:** os próximos 12 meses, com setas para passar de um para o outro, com o que já está comprometido, o que é estimativa e quanto deve sobrar. Tocar em um mês abre os valores dele, para simular cortes até fechar a conta.
- **Cartão por categoria:** cada categoria tem um limite no cartão, e Contas mostra quanto já foi gasto em cada uma. A fatura é a soma das parcelas e dos limites, com um check só. "Conferir com o banco" mostra quanto falta anotar, e Faturas compara limite, anotado e o que veio.
- **Modo oculto:** o olho ao lado do número principal troca todos os valores por "R$ ••••". Fica guardado só no aparelho.
- **Dois aparelhos:** sincroniza por um repositório privado do próprio dono, com tudo criptografado antes de sair do aparelho.

## Regras

- O mês é o do **calendário**, e cada mês tem o seu placar: a sobra de um não passa para o outro.
- Conta variável ainda sem valor mostra o último como referência (≈) e pergunta o valor na hora do check.
- Mudar o valor de uma fixa vale daquele mês em diante ou só naquele mês. Os meses anteriores não mudam.
- Não pagar uma parcela num mês empurra o fim da dívida em um mês.
- **Previsão:** usa as mesmas linhas de Contas e Outros. Fixas, dívidas e parcelas têm valor certo; as variáveis repetem o último valor. Na fatura, repetem-se as compras à vista e as parcelas seguem até acabar. O salário é o último recebido ou o que a pessoa informar a partir de um mês. Um valor ajustado "só em" um mês não se repete nos seguintes.
- As faturas não mexem no placar. A fatura do cartão conta no mês em que vence; o extrato, no mês de cada lançamento.
- Importar de novo o mesmo período troca o que havia e mantém as categorias escolhidas. A categoria escolhida para uma loja vale para as próximas compras dela; loja com compras de categorias diferentes volta a perguntar.
- Compra parcelada no cartão já está dentro da fatura. Levada para Contas, ganha check próprio, e a conta da fatura mostra o total menos ela: as duas somam o que é pago, sem duplicar. O valor digitado e gravado na conta da fatura é sempre o total.

## Versão 1

O app antigo (plano por categorias, ouro, previsão) está no histórico do Git até o commit `8645ca1`. Na primeira abertura, `js/antigo.js`
**copia** contas, dívidas, receitas e faturas para o formato novo. Os registros antigos nunca são alterados nem apagados: ficam em
Ajustes, para consulta, e podem ser baixados em planilha.

## Segurança

Uma chave aleatória (AES-GCM 256) cifra os dados. Ela é guardada trancada pela senha e pelo código de recuperação
(PBKDF2-SHA-256, 600 mil iterações). Sem um dos dois, ninguém recupera os dados. Com "Manter aberto neste aparelho", a chave
fica no navegador em forma que não pode ser exportada, e quem protege é o bloqueio de tela. A planilha da versão antiga sai sem senha.

## Código

Sem build e sem dependências: `js/nucleo.js` (regras do dinheiro), `js/fatura.js` (leitura e estudo das faturas), `js/antigo.js` (dados da
versão 1), `js/cripto.js`, `js/dados.js` (armazenamento e junção), `js/sync.js` (GitHub), `js/app.js` (telas), `sw.js` (uso sem internet).

- Testes: `npm test`. No navegador, com o Playwright instalado: `node test/e2e.cjs`.
- **Ao publicar qualquer mudança, aumente `VERSAO` em `sw.js`.** Sem isso os aparelhos continuam na versão antiga.
- Registros nunca são apagados de verdade, só marcados com `del`, para a sincronização não os trazer de volta.

## Próximas etapas

1. **Aba Investimentos** (pedida em dezembro de 2026; lembrar na próxima conversa).
2. **Aba de análises e padrões**, para onde vão todos os gráficos (pizza de Contas, estudo de Faturas, barras de Dívidas).
3. Levar outros itens da fatura para Contas ou Outros (parcelas já vão).
4. O que o uso mostrar que falta.

Fonte Archivo, licença OFL (`fonts/LICENSE.txt`).
