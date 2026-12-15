// Avaliação do jogo de 1 a 5 e comparação com o scout (pedido 15/12/2026).
import assert from 'node:assert'
import {
  CRITERIOS_JOGO, ESCALA, notaDaEficiencia, compararTime, compararAtletas, resumirComparacao, mediaDasNotas, alternarNota, temScout, totalDeNotas,
} from '../src/avaliacaoJogo.ts'
import { paraLinha, daLinha } from '../src/syncTreinos.ts'
import { lerArquivoBackup, montarArquivoBackup } from '../src/backup.ts'

let ok = 0
function check(desc, cond) {
  assert.ok(cond, desc)
  ok++
  console.log('ok -', desc)
}

check('Escala do Rafael', ESCALA[1] === 'Muito abaixo' && ESCALA[2] === 'Abaixo' && ESCALA[3] === 'Médio' && ESCALA[4] === 'Esperado' && ESCALA[5] === 'Acima do esperado')
check('6 fundamentos + 4 extras', CRITERIOS_JOGO.length === 10 && CRITERIOS_JOGO.filter((c) => c.fundamento).length === 6)

check('Faixas do ataque', notaDaEficiencia('ataque', -20) === 1 && notaDaEficiencia('ataque', 0) === 2 && notaDaEficiencia('ataque', 10) === 3 && notaDaEficiencia('ataque', 25) === 4 && notaDaEficiencia('ataque', 40) === 5)
check('Limite exato sobe de nota', notaDaEficiencia('recepcao', 30) === 4 && notaDaEficiencia('recepcao', 29) === 3)

// Partida de exemplo: ataque da atleta A: 10 ações, 4 pontos, 1 erro → 30% (nota 4).
// Recepção da atleta B: 6 ações, 1 boa, 3 erros → -33% (nota 1).
let n = 0
const ev = (atletaId, fundamento, resultado) => ({ id: `e${n++}`, atletaId, fundamento, resultado, encerraRally: null, timestamp: '' })
const eventos = [
  ...Array.from({ length: 4 }, () => ev('A', 'ataque', 'ACERTO')),
  ev('A', 'ataque', 'ERRO'),
  ...Array.from({ length: 5 }, () => ev('A', 'ataque', 'EM_JOGO')),
  ev('B', 'recepcao', 'BOM'),
  ...Array.from({ length: 3 }, () => ev('B', 'recepcao', 'ERRO')),
  ev('B', 'recepcao', 'MEDIO'), ev('B', 'recepcao', 'MEDIO'),
  ev('A', 'saque', 'ACERTO'),
]
const partida = { setsPartida: [{ id: 's1', numero: 1, placarCasa: 25, placarAdversario: 20, finalizado: true, rallies: eventos.map((e, i) => ({ id: `r${i}`, numero: i + 1, eventos: [e], pontoCasa: true })) }] }
check('Partida tem scout', temScout(partida) && !temScout({ setsPartida: [{ rallies: [] }] }))

const av = { time: { ataque: 4, recepcao: 4, saque: 3, tatica: 5 }, atletas: { A: { ataque: 2 }, B: { recepcao: 1 }, C: {} } }
const itens = compararTime(av, partida)
const de = (k) => itens.find((i) => i.chave === k)
check('Ataque: você 4, scout 4 (30%) → bate', de('ataque').situacao === 'BATE' && de('ataque').notaScout === 4 && de('ataque').eficiencia === 30)
check('Recepção: você 4, scout 1 → avaliou acima', de('recepcao').situacao === 'AVALIOU_ACIMA' && de('recepcao').notaScout === 1)
check('Saque com 1 ação só → poucos lances', de('saque').situacao === 'POUCOS_LANCES')
check('Defesa sem nota → sem nota', de('defesa').situacao === 'SEM_NOTA')
check('Tática não entra na comparação', !de('tatica'))
const r = resumirComparacao(itens)
check('Resumo: 2 comparados, 1 bate, 1 acima', r.comparados === 2 && r.batem === 1 && r.acima === 1 && r.abaixo === 0)

const porAtleta = compararAtletas(av, partida)
const da = (id) => porAtleta.find((x) => x.atletaId === id).itens
check('Atleta sem notas não aparece', porAtleta.length === 2)
check('Atleta A: você 2, scout 4 → avaliou abaixo', da('A').find((i) => i.chave === 'ataque').situacao === 'AVALIOU_ABAIXO')
check('Atleta B: você 1, scout 1 → bate', da('B').find((i) => i.chave === 'recepcao').situacao === 'BATE')

check('Média das notas', mediaDasNotas({ a: 4, b: 3, c: 5 }) === 4 && mediaDasNotas({}) === null && mediaDasNotas({ a: 4, b: 3 }) === 3.5)
check('Tocar na mesma nota apaga', alternarNota({ ataque: 3 }, 'ataque', 3).ataque === undefined && alternarNota({}, 'ataque', 5).ataque === 5)
check('Total de notas', totalDeNotas(av) === 6)

const reg = { id: 'p1', partidaId: 'p1', turmaId: 't1', time: { ataque: 4 }, atletas: { A: { saque: 5 } }, createdAt: '2026-12-15', updatedAt: '2026-12-15' }
const volta = daLinha({ ...paraLinha(reg, 'dono'), updated_at: '2026-12-15T10:00:00Z', deleted_at: null })
check('Vai e volta da nuvem igual', volta.id === 'p1' && volta.time.ataque === 4 && volta.atletas.A.saque === 5)

const arq = montarArquivoBackup({ escolas: [], turmas: [], equipes: [], categorias: [], atletas: [], adversarios: [], campeonatos: [], partidas: [], horariosTreino: [], jogosAgendados: [], presencas: [], avaliacoes: [], sessoesTreino: [], avaliacoesJogo: [reg] })
const lido = lerArquivoBackup(JSON.stringify(arq))
check('Entra no backup', lido.dados.avaliacoesJogo?.length === 1)

console.log(`\n${ok} verificações ok`)
