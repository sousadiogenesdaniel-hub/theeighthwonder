# The Eighth Wonder

App pessoal de finanças para ter **controle do que está acontecendo com o dinheiro**. É um site que se instala no celular, funciona sem
internet e não se conecta a nenhum banco.

> Este repositório é público e guarda **só o código**. Nunca coloque aqui extratos, backups nem valores reais.

## O que já faz

- **Início:** a situação do mês (quanto entrou, saiu e ainda resta, dividido em a pagar, a investir e o resto), as contas com check, os gastos do mês, a diversão, o investimento e as dívidas.
- **Cada categoria do seu jeito:** *conta* (paga ou não paga), *gasto do mês* (quanto usou do planejado) ou *diversão* (quanto resta, por dia, e o "posso gastar?").
- **Registrar:** valor, categoria e forma de pagamento. Em compra parcelada, a 1ª parcela desconta da categoria; as outras contam na mesma categoria nos meses seguintes.
- **Pagamentos do mês:** contas fixas com check, que voltam desmarcadas todo mês. Marcar registra o gasto na categoria; a doação se divide por porcentagem entre os destinos.
- **Entradas por tipo** (salário, 13º, férias, diárias, outros) e **contracheque** opcional, com bruto, vale e descontos, que calcula o salário líquido do plano.
- **Plano automático:** algumas perguntas (salário, contas, parcelas) e o app sugere quanto vai para cada categoria; você confirma ou ajusta. Cada real do salário ganha um destino. A Doação tem mínimo de 10% do líquido e, se não for feita, continua pendente nos meses seguintes.
- **Fatura do cartão:** lê o arquivo OFX ou CSV no próprio aparelho, separa as compras por categoria e lembra da escolha de cada loja. Compras da mesma loja podem ter categorias diferentes; nesse caso o app para de adivinhar e pergunta uma por uma. Dá para passar várias compras de uma categoria para outra de uma vez, e o app segue a mudança nas próximas faturas. O que você já anotou no crédito não duplica: valor igual e data próxima casam sozinhos; se for só parecido, o app pergunta se é a mesma compra. No fim, mostra o que você anotou e não veio na fatura. Importar de novo não duplica, e dá para desfazer.
- **Parcelas:** cada uma conta na categoria dela todo mês, até acabar. **Mês**, **Categorias** e **Ouro** (premia a disciplina, nunca a compra).
- **Dois aparelhos:** sincroniza por um repositório privado do próprio dono, com tudo criptografado antes de sair do aparelho.

## Regras

- O mês do app é o **ciclo do salário**: do 1º dia útil até a véspera do próximo. Uma compra em 2 de janeiro, antes do salário, ainda é de dezembro.
- Investir não conta como gasto.
- Compra no crédito conta no mês em que a **fatura é paga**, porque é aquele salário que a paga. Só o ritmo da Diversão segue o dia da compra. Enquanto o vencimento do cartão não é informado (à mão ou pela primeira importação), vale a data da compra.
- A fatura fecha 7 dias antes do vencimento. De uma parcela 2/6, a 2ª entra na categoria e as outras quatro já ficam previstas nos meses seguintes.
- **Sazonais:** roupa, presentes e outros gastos que não são de todo mês guardam a sobra para os meses seguintes. O guardado aparece separado no "Ainda tenho", e arquivar ou mudar o tipo da categoria devolve o dinheiro ao plano.
- **Previsão:** para cada um dos próximos 11 meses, quanto deve entrar, quanto já está comprometido (doação, contas, parcelas, fatura), quanto deve ser gasto e quanto sobra para investir. É estimativa, com base no último plano e na média.
- O plano mostra quanto cada categoria pesa no que entra e pode ser montado em reais ou em porcentagem; o que fica guardado é sempre em reais.
- No plano, o valor de cada categoria é o que vai **além das parcelas**; as telas mostram o total. Quando uma parcela acaba, o limite cai sozinho e o dinheiro volta para a sugestão.
- O primeiro mês pode contar só o que resta ou o mês inteiro. Importar uma fatura paga antes de começar no app muda para o mês inteiro.
- Sugestão do plano, nesta ordem: doação, contas e parcelas, essencial (no máximo 60% do que sobra), e o resto meio a meio entre investimento e extras, com os extras limitados a 20% do salário. A meta 50/20/20/10 é uma referência prática, não uma fórmula provada.
- A sugestão aprende: a média real dos últimos três meses inteiros substitui aos poucos os pesos iniciais. Dinheiro além do salário vai para o investimento, e 70% das parcelas que acabam também.
- Categoria que passou do limite pode ser coberta por outra, com um toque na tela Início. Conta ainda não paga nunca é oferecida para cobrir outra.
- O valor que o plano põe numa categoria do jeito *conta* aparece na lista com check, mesmo sem conta cadastrada. Havendo contas cadastradas nela, aparece só o resto.
- No primeiro mês, contando só o que resta, o que entrou antes do plano conta na doação, mas não soma de novo no dinheiro disponível.
- O contracheque preenche o salário só quando é aberto pela tela do plano. Anotado depois, serve para acompanhar e não muda nada.
- O plano ainda não confirmado fica guardado como rascunho (`rasc-mês`).
- Uma conta fixa ainda não paga já fica separada do limite da categoria, para o "posso gastar?" não contar com esse dinheiro.
- O check da fatura do cartão só marca que ela foi paga: as compras já contaram no dia em que foram registradas. Parcelas do cartão não aparecem separadas na lista.
- Uma conta ou doação paga com atraso continua valendo para o mês dela (`ref`).
- Ouro: fechar o dia +10; semana no ritmo da Diversão com 4 dias fechados +50; revisar a semana +30; aporte do mês +100; quitar dívida parcelada +200. Estourar o limite não tira ouro.

## Segurança

Uma chave aleatória (AES-GCM 256) cifra os dados. Ela é guardada trancada pela senha e pelo código de recuperação
(PBKDF2-SHA-256, 600 mil iterações). Sem um dos dois, ninguém recupera os dados. Com "Manter aberto neste aparelho", a chave
fica no navegador em forma que não pode ser exportada, e quem protege é o bloqueio de tela.

## Código

Sem build e sem dependências: `js/nucleo.js` (regras do dinheiro), `js/fatura.js` (leitura da fatura), `js/cripto.js`, `js/dados.js` (armazenamento e junção),
`js/sync.js` (GitHub), `js/app.js` (telas), `js/fx.js` (ouro), `sw.js` (uso sem internet).

- Testes: `npm test`. No navegador, com o Playwright instalado: `node test/e2e.cjs` e `node test/e2e-fatura.cjs`.
- **Ao publicar qualquer mudança, aumente `VERSAO` em `sw.js`.** Sem isso os aparelhos continuam na versão antiga.
- Registros nunca são apagados de verdade, só marcados com `del`, para a sincronização não os trazer de volta.

## Próximas etapas

1. Extrato da conta em OFX e fechamento do mês (planejado × anotado × banco).
2. Cupom fiscal pelo QR code.
3. Metas e simulação de juros compostos.
4. Envio do ouro para o app O Sistema.

Fonte Archivo, licença OFL (`fonts/LICENSE.txt`).
