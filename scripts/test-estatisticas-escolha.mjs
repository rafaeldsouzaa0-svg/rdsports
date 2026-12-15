// Aba Estatísticas só mostra números depois que o Rafael escolhe turma e
// período (ou um jogo) — pedido de 15/12/2026.
import assert from 'node:assert'
import { faltaEscolher, turmaDoFiltro, TURMA_TODAS } from '../src/estatisticasCompletas.ts'

let ok = 0
const check = (d, c) => { assert.ok(c, d); ok++; console.log('ok -', d) }
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)

check('Ao abrir (nada escolhido): falta turma e período', igual(faltaEscolher({ turma: '', periodo: null, partidaId: '' }), ['turma', 'periodo']))
check('Só a turma: ainda falta o período', igual(faltaEscolher({ turma: 't1', periodo: null, partidaId: '' }), ['periodo']))
check('Só o período: ainda falta a turma', igual(faltaEscolher({ turma: '', periodo: 'TEMPORADA', partidaId: '' }), ['turma']))
check('Turma + período: mostra', faltaEscolher({ turma: 't1', periodo: 'ULTIMOS_5', partidaId: '' }).length === 0)
check('"Todas as turmas" conta como escolha', faltaEscolher({ turma: TURMA_TODAS, periodo: 'ULTIMO', partidaId: '' }).length === 0)
check('Turma + um jogo específico (sem período): mostra', faltaEscolher({ turma: 't1', periodo: null, partidaId: 'p1' }).length === 0)
check('Filtro: "Todas as turmas" vira sem filtro de turma', turmaDoFiltro(TURMA_TODAS) === undefined && turmaDoFiltro('') === undefined)
check('Filtro: turma escolhida passa o id', turmaDoFiltro('t1') === 't1')
console.log(`\n${ok} verificações passaram.`)
