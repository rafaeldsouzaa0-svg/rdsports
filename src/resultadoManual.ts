// Resultado lançado à mão, sem scout (pedido 15/12/2026): "no jogo em que eu
// não consegui fazer o placar", o treinador digita o placar de cada set e o
// app registra a partida como FINALIZADA — sets com placar e SEM lances.
//
// Não precisa de mudança no banco: a partida e os sets vão pras mesmas
// tabelas de sempre (`partidas`, `sets_partida`). Uma partida é "sem scout"
// quando nenhum set tem lance registrado (ver `ehResultadoSemScout`).
import type { FormatoPartida, Partida, SetPartida } from './types'
import { CONFIG_FORMATO } from './types'
import { pontosParaFecharSet } from './scoutEngine'
import { uid } from './utils'

export interface SetDigitado {
  casa: number | null
  adversario: number | null
}

export interface ConferenciaResultado {
  /** Pode salvar (sem erros). Avisos não impedem. */
  ok: boolean
  erros: string[]
  avisos: string[]
  setsGanhosCasa: number
  setsGanhosAdversario: number
  vencedor: 'CASA' | 'ADVERSARIO' | null
}

type InfoPartida = Pick<Partida, 'formato' | 'pontosSetNormal' | 'pontosSetDecisivo'>

/** Lê o número digitado num campo ("" ou inválido = null). */
export function lerPlacar(texto: string): number | null {
  const limpo = texto.trim()
  if (!/^\d{1,2}$/.test(limpo)) return null
  return Number(limpo)
}

/** Confere os sets digitados. Erros travam o botão Salvar (set vazio, set
 *  empatado, nenhum set, partida empatada). Avisos só alertam, porque cada
 *  campeonato joga de um jeito (set até 21, set que acabou antes etc.). */
export function conferirResultado(partida: InfoPartida, sets: SetDigitado[]): ConferenciaResultado {
  const erros: string[] = []
  const avisos: string[] = []
  let casa = 0
  let adv = 0

  if (sets.length === 0) erros.push('Lance pelo menos 1 set.')

  sets.forEach((s, i) => {
    const n = i + 1
    if (s.casa == null || s.adversario == null) {
      erros.push(`Set ${n}: falta o placar.`)
      return
    }
    if (s.casa === s.adversario) {
      erros.push(`Set ${n}: o placar está empatado (${s.casa} × ${s.adversario}).`)
      return
    }
    if (s.casa > s.adversario) casa++
    else adv++
    const alvo = pontosParaFecharSet(partida, n)
    const maior = Math.max(s.casa, s.adversario)
    const diff = Math.abs(s.casa - s.adversario)
    if (maior < alvo) avisos.push(`Set ${n}: ninguém chegou a ${alvo} pontos.`)
    else if (diff < 2) avisos.push(`Set ${n}: a diferença foi de só 1 ponto.`)
    else if (maior > alvo && diff > 2) avisos.push(`Set ${n}: passou de ${alvo} com mais de 2 de diferença.`)
  })

  if (erros.length === 0 && casa === adv && sets.length > 0) {
    erros.push(`A partida ficou empatada em ${casa} × ${adv} sets — falta o set de desempate.`)
  }

  const cfg = CONFIG_FORMATO[partida.formato]
  if (erros.length === 0) {
    if (cfg.obrigaTodosOsSets) {
      if (sets.length !== cfg.totalSets) avisos.push(`Esse formato tem ${cfg.totalSets} sets obrigatórios.`)
    } else {
      const vencedorSets = Math.max(casa, adv)
      if (vencedorSets < cfg.setsParaVencer) avisos.push(`Pelo formato, o vencedor precisa de ${cfg.setsParaVencer} sets.`)
      else if (vencedorSets > cfg.setsParaVencer) avisos.push(`Pelo formato, o jogo acaba quando alguém faz ${cfg.setsParaVencer} sets.`)
    }
  }

  return {
    ok: erros.length === 0,
    erros,
    avisos,
    setsGanhosCasa: casa,
    setsGanhosAdversario: adv,
    vencedor: erros.length ? null : casa > adv ? 'CASA' : adv > casa ? 'ADVERSARIO' : null,
  }
}

/** Monta os sets da partida. Ao EDITAR, reaproveita o id de cada set pela
 *  posição (set 1 continua com o mesmo id), pra só atualizar na nuvem. */
export function montarSetsManuais(sets: SetDigitado[], anteriores: SetPartida[] = []): SetPartida[] {
  return sets.map((s, i) => {
    const casa = s.casa ?? 0
    const adversario = s.adversario ?? 0
    const antigo = anteriores.find((a) => a.numero === i + 1)
    return {
      id: antigo?.id ?? uid(),
      numero: i + 1,
      placarCasa: casa,
      placarAdversario: adversario,
      rallies: [],
      finalizado: true,
      vencedor: casa > adversario ? 'CASA' : 'ADVERSARIO',
    }
  })
}

/** Sets que existiam e sumiram na edição (ex.: era 3 sets, virou 2) — esses
 *  precisam ser apagados da nuvem, senão voltam na próxima sincronização. */
export function setsRemovidos(anteriores: SetPartida[], novos: SetPartida[]): string[] {
  const ficam = new Set(novos.map((s) => s.id))
  return anteriores.filter((s) => !ficam.has(s.id)).map((s) => s.id)
}

/** Partida sem nenhum lance registrado (resultado lançado à mão). */
export function ehResultadoSemScout(p: Pick<Partida, 'setsPartida'>): boolean {
  return p.setsPartida.length > 0 && p.setsPartida.every((s) => s.rallies.length === 0)
}

/** Texto curto do resultado, ex.: "Vitória 2 × 1 (25-20, 22-25, 15-12)". */
export function textoResultado(p: Pick<Partida, 'setsPartida' | 'setsGanhosCasa' | 'setsGanhosAdversario'>): string {
  const venceu = p.setsGanhosCasa > p.setsGanhosAdversario
  const parciais = p.setsPartida.slice().sort((a, b) => a.numero - b.numero).map((s) => `${s.placarCasa}-${s.placarAdversario}`).join(', ')
  return `${venceu ? 'Vitória' : 'Derrota'} ${p.setsGanhosCasa} × ${p.setsGanhosAdversario}${parciais ? ` (${parciais})` : ''}`
}

/** Quantos sets mostrar ao abrir o formulário vazio: o mínimo pra alguém
 *  vencer pelo formato (3 no Melhor de 5, 2 no Melhor de 3, 3 nos obrigatórios). */
export function setsIniciais(formato: FormatoPartida): number {
  const cfg = CONFIG_FORMATO[formato]
  return cfg.obrigaTodosOsSets ? cfg.totalSets : cfg.setsParaVencer
}

export function maximoDeSets(formato: FormatoPartida): number {
  return CONFIG_FORMATO[formato].totalSets
}
