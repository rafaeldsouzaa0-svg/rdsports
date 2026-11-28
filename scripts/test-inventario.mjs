// Inventário da escola (pedido 28/11/2026).
import assert from 'node:assert'
import { situacaoValidade, diasParaVencer, problemasDoItem, resumoInventario, itensDaEscola, textoReposicao, textoInventario, faltaQuantidade } from '../src/inventario.ts'
import { paraLinha, daLinha } from '../src/syncTreinos.ts'
import { lerArquivoBackup, montarArquivoBackup } from '../src/backup.ts'

let ok = 0
function check(desc, cond) {
  assert.ok(cond, desc)
  ok++
  console.log('ok -', desc)
}

const hoje = '2026-11-28'
const item = (x) => ({ id: x.nome, escolaId: 'e1', categoria: 'MEDICO', quantidade: 1, estado: 'BOM', createdAt: hoje, ...x })

check('Dias pra vencer', diasParaVencer('2026-12-01', hoje) === 3 && diasParaVencer('2026-11-27', hoje) === -1)
check('Sem validade', situacaoValidade({}, hoje) === 'SEM_VALIDADE')
check('Vencido ontem', situacaoValidade({ validade: '2026-11-27' }, hoje) === 'VENCIDO')
check('Vence hoje conta como "vence logo" (ainda não venceu)', situacaoValidade({ validade: hoje }, hoje) === 'VENCE_LOGO')
check('Vence em 30 dias = vence logo; 31 = ok', situacaoValidade({ validade: '2026-12-28' }, hoje) === 'VENCE_LOGO' && situacaoValidade({ validade: '2026-12-29' }, hoje) === 'OK')

const itens = [
  item({ nome: 'Spray de gelo', validade: '2026-10-01' }),                                  // vencido
  item({ nome: 'Atadura', validade: '2026-12-05', quantidade: 4 }),                          // vence logo
  item({ nome: 'Gaze', validade: '2027-06-01', quantidade: 10 }),                            // ok
  item({ nome: 'Luvas', estado: 'FALTANDO', quantidade: 0 }),                                // faltando
  item({ nome: 'Bolas', categoria: 'QUADRA', quantidade: 6, quantidadeIdeal: 10 }),          // faltam 4
  item({ nome: 'Rede', categoria: 'QUADRA', estado: 'RUIM' }),                               // ruim
  item({ nome: 'Antenas', categoria: 'QUADRA', quantidade: 2 }),                             // ok
  item({ nome: 'Cones', categoria: 'QUADRA', deletedAt: hoje, estado: 'RUIM' }),             // apagado: fora
  item({ nome: 'Bolas', categoria: 'QUADRA', escolaId: 'outra', estado: 'RUIM' }),           // outra escola: fora
]

check('Problemas do vencido', problemasDoItem(itens[0], hoje).join() === 'vencido')
check('Problemas do que vence logo', problemasDoItem(itens[1], hoje).join() === 'vence em 7 dias')
check('Faltando (quantidade 0)', problemasDoItem(itens[3], hoje).join() === 'faltando')
check('Abaixo do ideal: faltam 4', problemasDoItem(itens[4], hoje).join() === 'faltam 4' && faltaQuantidade(itens[4]) === 4)
check('Em mau estado', problemasDoItem(itens[5], hoje).join() === 'em mau estado')
check('Item ok não tem problema', problemasDoItem(itens[2], hoje).length === 0 && problemasDoItem(itens[6], hoje).length === 0)

check('Itens da escola: só os não apagados, em ordem alfabética', itensDaEscola(itens, 'e1', 'QUADRA').map((i) => i.nome).join() === 'Antenas,Bolas,Rede')
const r = resumoInventario(itens, 'e1', hoje)
check('Resumo da escola', r.total === 7 && r.comProblema === 5 && r.vencidos === 1 && r.venceLogo === 1 && r.ruinsOuFaltando === 2)
check('Resumo por categoria', resumoInventario(itens, 'e1', hoje, 'MEDICO').total === 4)

const texto = textoReposicao(itens, 'e1', 'Colégio X', hoje)
check('Texto de reposição tem as duas partes', texto.includes('*Materiais de quadra*') && texto.includes('*Kit médico*'))
check('Texto mostra o vencido com a data', texto.includes('Spray de gelo: vencido (validade 01/10/2026)'))
check('Texto não lista o que está ok', !texto.includes('Gaze') && !texto.includes('Antenas'))
check('Tudo em ordem', textoReposicao([itens[2]], 'e1', 'Colégio X', hoje).includes('Tudo em ordem'))

// Compartilhar TUDO (28/11/2026): todos os itens, das duas categorias
{
  const t = textoInventario(itens, 'e1', 'Colégio X', hoje)
  check('Inventário completo: tem as duas categorias com contagem', t.includes('Materiais de quadra* (3)') && t.includes('Kit médico* (4)'))
  check('Inventário completo: itens ok também aparecem (com ✅)', t.includes('✅ Gaze: 10 · bom · validade 01/06/2027') && t.includes('✅ Antenas: 2 · bom'))
  check('Inventário completo: problema vem com ⚠️ e motivo', t.includes('⚠️ Spray de gelo: 1 · bom · validade 01/10/2026 — vencido') && t.includes('⚠️ Bolas: 6 de 10 · bom — faltam 4'))
  check('Inventário completo: não repete "faltando" do estado', t.includes('⚠️ Luvas: 0 · faltando') && !t.includes('faltando — faltando'))
  check('Inventário completo: apagado e outra escola ficam de fora', !t.includes('Cones') && (t.match(/Bolas/g) || []).length === 1)
  check('Inventário completo: resumo no fim', t.includes('5 de 7 item(ns) precisam de atenção'))
  const vazio = textoInventario([], 'e1', 'Colégio X', hoje)
  check('Inventário vazio: avisa nas duas categorias', (vazio.match(/nenhum item cadastrado/g) || []).length === 2)
}

// Ida e volta pela nuvem (mesmo esquema das chamadas)
{
  const linha = paraLinha({ ...itens[1], updatedAt: '2026-11-28T10:00:00.000Z' }, 'dono')
  check('Nuvem: datas ficam fora de "dados"', linha.owner_id === 'dono' && linha.dados.updatedAt === undefined && linha.dados.validade === '2026-12-05')
  const volta = daLinha({ id: linha.id, dados: linha.dados, updated_at: '2026-11-28T10:00:00+00:00', deleted_at: null })
  check('Nuvem: volta igual', volta.nome === 'Atadura' && volta.quantidade === 4 && volta.categoria === 'MEDICO' && volta.updatedAt)
}

// Backup leva o inventário; backup antigo (sem inventário) continua abrindo
{
  const b = lerArquivoBackup(JSON.stringify(montarArquivoBackup({ escolas: [], inventario: itens })))
  check('Backup: inventário vai junto', b.dados.inventario.length === itens.length)
  const antigo = lerArquivoBackup(JSON.stringify({ app: 'rdsports', versao: 1, dados: { escolas: [] } }))
  check('Backup antigo abre com inventário vazio', Array.isArray(antigo.dados.inventario) && antigo.dados.inventario.length === 0)
}

console.log(`\n${ok} verificações ok`)
