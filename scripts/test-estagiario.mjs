// Perfil Estagiário/Auxiliar (pedido 28/11/2026): só vê as escolas liberadas,
// só abre as telas liberadas e só consegue mudar o inventário.
import assert from 'node:assert'
import {
  rotaPermitidaEstagiario, filtrarMudancaEstagiario, inventarioDoEstagiario, perfilDasLinhas,
  normalizarEmail, emailValido,
} from '../src/estagiario.ts'
// O store salva no IndexedDB do navegador; no teste, um IndexedDB "mudo" basta.
globalThis.indexedDB = { open: () => ({}) }
const { useStore, definirTravaEstagiario } = await import('../src/store.ts')

let ok = 0
function check(desc, cond) {
  assert.ok(cond, desc)
  ok++
  console.log('ok -', desc)
}

// --- Telas ---
for (const r of ['/', '/escolas', '/escolas/abc', '/escolas/abc/inventario', '/turmas/t1', '/atletas/a1', '/historico', '/relatorio/p1', '/estatisticas', '/configuracoes', '/auth/login']) {
  check(`Estagiário abre ${r}`, rotaPermitidaEstagiario(r))
}
for (const r of ['/scout/p1', '/treinos', '/treinos/x', '/calendario', '/temporada', '/lixeira', '/assistente', '/banco', '/adversario', '/estagiarios', '/escolas/abc/outra']) {
  check(`Estagiário NÃO abre ${r}`, !rotaPermitidaEstagiario(r))
}

// --- Trava de edição ---
const mudanca = { escolas: [1], partidas: [2], inventario: [3], atletas: [4] }
const filtrada = filtrarMudancaEstagiario(mudanca)
check('Só o inventário passa pela trava', Object.keys(filtrada).join() === 'inventario' && filtrada.inventario[0] === 3)

const itens = [{ id: 'i1', escolaId: 'h10' }, { id: 'i2', escolaId: 'aubrick' }, { id: 'i3', escolaId: 'h10' }]
check('Envia só o inventário das escolas liberadas', inventarioDoEstagiario(itens, ['h10']).map((i) => i.id).join() === 'i1,i3')

// --- Quem é estagiário ---
const linha = { owner_id: 'rafael', escolas: ['h10'], nome: 'João', email: 'joao@x.com', ativo: true }
const p = perfilDasLinhas([linha], 'joao-id', 'Joao@X.com ')
check('Conta cadastrada vira estagiário do treinador, com a escola liberada', p.papel === 'ESTAGIARIO' && p.donoId === 'rafael' && p.escolas.join() === 'h10' && p.nome === 'João')
check('Sem cadastro = treinador normal', perfilDasLinhas([], 'x', 'x@x.com').papel === 'DONO')
check('Acesso pausado = não é estagiário', perfilDasLinhas([{ ...linha, ativo: false }], 'joao-id', 'joao@x.com').papel === 'DONO')
check('Sem nenhuma escola marcada = não é estagiário', perfilDasLinhas([{ ...linha, escolas: [] }], 'joao-id', 'joao@x.com').papel === 'DONO')
check('Linha da própria conta não conta', perfilDasLinhas([{ ...linha, owner_id: 'joao-id' }], 'joao-id', 'joao@x.com').papel === 'DONO')
check('E-mail diferente não conta', perfilDasLinhas([linha], 'outro', 'outro@x.com').papel === 'DONO')

check('E-mail normalizado', normalizarEmail('  Joao@Email.COM ') === 'joao@email.com')
check('E-mail válido / inválido', emailValido('a@b.co') && !emailValido('joao') && !emailValido('a@b'))

// --- Store com a trava ligada ---
const s = useStore.getState()
definirTravaEstagiario(true)
s.addEscola('Escola que não pode')
check('Com a trava, estagiário não cria escola', useStore.getState().escolas.length === 0)
const idItem = s.addItemInventario({ escolaId: 'h10', categoria: 'QUADRA', nome: 'Bola', quantidade: 5, estado: 'BOM' })
check('Com a trava, estagiário inclui item no inventário', useStore.getState().inventario.some((i) => i.id === idItem))
s.atualizarItemInventario(idItem, { quantidade: 7 })
check('Com a trava, estagiário ajusta o inventário', useStore.getState().inventario.find((i) => i.id === idItem).quantidade === 7)
s.mesclarDaNuvem({ escolas: [{ id: 'h10', nome: 'H10', createdAt: '2026-11-28' }], turmas: [], atletas: [], adversarios: [], campeonatos: [], partidas: [], jogosAgendados: [], avaliacoes: [], sessoesTreino: [], bibliotecaExercicios: [], chamadas: [], inventario: [] })
check('O que vem da nuvem entra mesmo com a trava', useStore.getState().escolas.length === 1)
s.updateEscola('h10', { nome: 'Outro nome' })
check('Com a trava, estagiário não muda o nome da escola', useStore.getState().escolas[0].nome === 'H10')
s.limparDadosLocais()
check('Limpar apaga os dados do aparelho', useStore.getState().escolas.length === 0 && useStore.getState().inventario.length === 0)
definirTravaEstagiario(false)
s.addEscola('Escola do treinador')
check('Sem a trava (treinador), tudo funciona normal', useStore.getState().escolas.length === 1)

console.log(`\n${ok} verificações passaram.`)
