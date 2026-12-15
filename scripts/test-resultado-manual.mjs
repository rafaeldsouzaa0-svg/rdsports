// Resultado lançado sem scout (pedido 15/12/2026).
import assert from 'node:assert'
import { conferirResultado, lerPlacar, montarSetsManuais, setsRemovidos, ehResultadoSemScout, textoResultado, setsIniciais } from '../src/resultadoManual.ts'
import { resumoJogos } from '../src/estatisticasCompletas.ts'

let ok = 0
function check(desc, cond) {
  assert.ok(cond, desc)
  ok++
  console.log('ok -', desc)
}

const m5 = { formato: 'MELHOR_DE_5' }
const m3 = { formato: 'MELHOR_DE_3' }
const s = (casa, adversario) => ({ casa, adversario })

check('Lê número digitado', lerPlacar('25') === 25 && lerPlacar(' 7 ') === 7 && lerPlacar('') === null && lerPlacar('a') === null)
check('Sets iniciais pelo formato', setsIniciais('MELHOR_DE_5') === 3 && setsIniciais('MELHOR_DE_3') === 2 && setsIniciais('TRES_OBRIGATORIOS_25') === 3)

let c = conferirResultado(m3, [s(25, 20), s(22, 25), s(15, 12)])
check('Vitória 2 × 1 no melhor de 3, sem avisos', c.ok && c.vencedor === 'CASA' && c.setsGanhosCasa === 2 && c.setsGanhosAdversario === 1 && c.avisos.length === 0)

c = conferirResultado(m5, [s(18, 25), s(20, 25), s(23, 25)])
check('Derrota 0 × 3', c.ok && c.vencedor === 'ADVERSARIO' && c.setsGanhosAdversario === 3)

c = conferirResultado(m3, [s(25, 20), s(null, 25)])
check('Set sem placar trava', !c.ok && c.erros.some((e) => e.includes('Set 2')))

c = conferirResultado(m3, [s(25, 20), s(20, 20)])
check('Set empatado trava', !c.ok && c.erros.some((e) => e.includes('empatado')))

c = conferirResultado(m3, [s(25, 20), s(20, 25)])
check('Partida empatada em sets trava', !c.ok && c.erros.some((e) => e.includes('desempate')))

c = conferirResultado(m3, [s(21, 15), s(21, 18)])
check('Set até 21 só avisa (pode salvar)', c.ok && c.avisos.length === 2)

c = conferirResultado({ formato: 'MELHOR_DE_3', pontosSetNormal: 21 }, [s(21, 15), s(21, 18)])
check('Com pontos configurados em 21, não avisa', c.ok && c.avisos.length === 0)

c = conferirResultado(m3, [s(27, 25), s(25, 23)])
check('Prorrogação 27-25 não avisa', c.ok && c.avisos.length === 0)

c = conferirResultado(m5, [s(25, 20), s(25, 20)])
check('2 sets no melhor de 5 avisa que faltou set', c.ok && c.avisos.some((a) => a.includes('3 sets')))

const sets = montarSetsManuais([s(25, 20), s(22, 25), s(15, 12)])
check('Monta 3 sets finalizados, sem lances', sets.length === 3 && sets.every((x) => x.finalizado && x.rallies.length === 0) && sets[1].vencedor === 'ADVERSARIO' && sets[2].numero === 3)

const editados = montarSetsManuais([s(25, 21), s(25, 23)], sets)
check('Editar mantém os ids dos sets pela posição', editados[0].id === sets[0].id && editados[1].id === sets[1].id && editados[0].placarAdversario === 21)
check('Set que saiu na edição vai pra apagar', setsRemovidos(sets, editados).length === 1 && setsRemovidos(sets, editados)[0] === sets[2].id)

const partida = { setsPartida: sets, setsGanhosCasa: 2, setsGanhosAdversario: 1 }
check('Partida sem lances = sem scout', ehResultadoSemScout(partida))
check('Partida com lances não é "sem scout"', !ehResultadoSemScout({ setsPartida: [{ ...sets[0], rallies: [{ id: 'r', numero: 1, eventos: [], pontoCasa: true }] }] }))
check('Texto do resultado', textoResultado(partida) === 'Vitória 2 × 1 (25-20, 22-25, 15-12)')

const r = resumoJogos([{ ...partida, id: 'p', status: 'FINALIZADA' }])
check('Entra nas estatísticas: 1 jogo, 1 vitória, pontos dos sets', r.jogos === 1 && r.vitorias === 1 && r.pontosFeitos === 62 && r.pontosSofridos === 57)

console.log(`\n${ok} verificações ok`)
