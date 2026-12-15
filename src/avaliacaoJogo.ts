// Avaliação do jogo (pedido 15/12/2026): "fazer questionários de cada
// fundamento de 1 a 5, sendo 1 muito abaixo, 2 abaixo, 3 médio, 4 esperado,
// 5 acima do esperado. E nos jogos que tiverem scout, após essa avaliação
// ver se realmente bate com as estatísticas."
//
// O treinador dá a nota pro time e (se quiser) pra cada atleta. Nos jogos
// com scout, cada fundamento ganha também uma "nota do scout", tirada da
// eficiência ((pontos − erros) ÷ ações) por faixas fixas por fundamento
// (FAIXAS_SCOUT). Se a nota do treinador e a do scout ficam a até 1 de
// distância, "bate"; com 2 ou mais, o app mostra se a avaliação ficou acima
// ou abaixo do que o scout mostrou.
import type { AvaliacaoJogo, FundamentoScout, Partida } from './types'
import { scoutEquipe, scoutPorAtleta, LABEL_FUNDAMENTO } from './scoutEngine'
import type { LinhaFundamento } from './scoutEngine'

export interface CriterioJogo {
  chave: string
  label: string
  /** Fundamento do scout que dá pra comparar (só os 6 principais). */
  fundamento?: FundamentoScout
}

export const FUNDAMENTOS_AVALIADOS: FundamentoScout[] = ['saque', 'recepcao', 'levantamento', 'ataque', 'bloqueio', 'defesa']

export const CRITERIOS_JOGO: CriterioJogo[] = [
  ...FUNDAMENTOS_AVALIADOS.map((f) => ({ chave: f, label: LABEL_FUNDAMENTO[f], fundamento: f })),
  { chave: 'tatica', label: 'Tática' },
  { chave: 'tomada_decisao', label: 'Tomada de decisão' },
  { chave: 'comunicacao', label: 'Comunicação' },
  { chave: 'posicionamento', label: 'Posicionamento' },
]

export const ESCALA: Record<number, string> = {
  1: 'Muito abaixo',
  2: 'Abaixo',
  3: 'Médio',
  4: 'Esperado',
  5: 'Acima do esperado',
}

/** Eficiência (%) mínima pra cada nota 2, 3, 4 e 5 do scout. Abaixo da
 *  primeira = 1. Faixas diferentes porque cada fundamento tem uma eficiência
 *  "normal" diferente (no saque, o ace é raro e o erro é comum; na recepção,
 *  a maioria das bolas boas conta como positiva). */
export const FAIXAS_SCOUT: Record<FundamentoScout, [number, number, number, number]> = {
  saque: [-15, -5, 5, 15],
  recepcao: [0, 15, 30, 45],
  levantamento: [10, 25, 40, 55],
  ataque: [-10, 5, 20, 35],
  bloqueio: [-20, -5, 10, 25],
  defesa: [0, 15, 30, 45],
  bola_de_graca: [0, 0, 0, 0],
  bola_de_segunda: [0, 0, 0, 0],
  nao_deslocou: [0, 0, 0, 0],
}

/** Com menos ações que isso, o scout não dá nota (pouca amostra). */
export const MINIMO_ACOES_TIME = 5
export const MINIMO_ACOES_ATLETA = 3

export function notaDaEficiencia(fundamento: FundamentoScout, eficiencia: number): number {
  const [n2, n3, n4, n5] = FAIXAS_SCOUT[fundamento]
  if (eficiencia >= n5) return 5
  if (eficiencia >= n4) return 4
  if (eficiencia >= n3) return 3
  if (eficiencia >= n2) return 2
  return 1
}

export type Situacao = 'BATE' | 'AVALIOU_ACIMA' | 'AVALIOU_ABAIXO' | 'POUCOS_LANCES' | 'SEM_NOTA'

export interface ItemComparacao {
  chave: string
  label: string
  notaTreinador?: number
  notaScout?: number
  eficiencia?: number
  acoes: number
  situacao: Situacao
}

function comparar(criterio: CriterioJogo, nota: number | undefined, linha: LinhaFundamento | undefined, minimo: number): ItemComparacao {
  const acoes = linha?.total ?? 0
  const base = { chave: criterio.chave, label: criterio.label, notaTreinador: nota, acoes }
  if (nota == null) return { ...base, situacao: 'SEM_NOTA' }
  if (!linha || acoes < minimo) return { ...base, situacao: 'POUCOS_LANCES', eficiencia: acoes ? linha!.eficiencia : undefined }
  const notaScout = notaDaEficiencia(criterio.fundamento!, linha.eficiencia)
  const diff = nota - notaScout
  const situacao: Situacao = Math.abs(diff) <= 1 ? 'BATE' : diff > 0 ? 'AVALIOU_ACIMA' : 'AVALIOU_ABAIXO'
  return { ...base, notaScout, eficiencia: linha.eficiencia, situacao }
}

const COMPARAVEIS = CRITERIOS_JOGO.filter((c) => c.fundamento)

/** Partida tem algum lance de scout? */
export function temScout(p: Pick<Partida, 'setsPartida'>): boolean {
  return p.setsPartida.some((s) => s.rallies.length > 0)
}

/** Comparação do TIME: nota do treinador × nota do scout, fundamento por fundamento. */
export function compararTime(av: Pick<AvaliacaoJogo, 'time'>, partida: Pick<Partida, 'setsPartida'>): ItemComparacao[] {
  const equipe = scoutEquipe(partida.setsPartida)
  return COMPARAVEIS.map((c) => comparar(c, av.time[c.chave], equipe[c.fundamento!], MINIMO_ACOES_TIME))
}

/** Comparação de cada atleta avaliada. */
export function compararAtletas(av: Pick<AvaliacaoJogo, 'atletas'>, partida: Pick<Partida, 'setsPartida'>): { atletaId: string; itens: ItemComparacao[] }[] {
  const porAtleta = new Map(scoutPorAtleta(partida.setsPartida).map((x) => [x.atletaId, x.porFundamento]))
  return Object.entries(av.atletas)
    .filter(([, notas]) => Object.keys(notas).length > 0)
    .map(([atletaId, notas]) => {
      const scout = porAtleta.get(atletaId)
      return { atletaId, itens: COMPARAVEIS.map((c) => comparar(c, notas[c.chave], scout?.[c.fundamento!], MINIMO_ACOES_ATLETA)) }
    })
}

export interface ResumoComparacao { comparados: number; batem: number; acima: number; abaixo: number }

export function resumirComparacao(itens: ItemComparacao[]): ResumoComparacao {
  const r = { comparados: 0, batem: 0, acima: 0, abaixo: 0 }
  for (const i of itens) {
    if (i.situacao === 'BATE') { r.comparados++; r.batem++ }
    else if (i.situacao === 'AVALIOU_ACIMA') { r.comparados++; r.acima++ }
    else if (i.situacao === 'AVALIOU_ABAIXO') { r.comparados++; r.abaixo++ }
  }
  return r
}

/** Média das notas dadas (ignora as vazias); null se nenhuma. */
export function mediaDasNotas(notas: Record<string, number>): number | null {
  const v = Object.values(notas).filter((n) => n >= 1 && n <= 5)
  if (!v.length) return null
  return Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10
}

/** Quantas notas foram dadas no total (time + atletas). */
export function totalDeNotas(av: Pick<AvaliacaoJogo, 'time' | 'atletas'>): number {
  return Object.keys(av.time).length + Object.values(av.atletas).reduce((n, x) => n + Object.keys(x).length, 0)
}

/** Liga/desliga uma nota: tocar na mesma nota de novo apaga. */
export function alternarNota(notas: Record<string, number>, chave: string, nota: number): Record<string, number> {
  const novo = { ...notas }
  if (novo[chave] === nota) delete novo[chave]
  else novo[chave] = nota
  return novo
}

/** Texto curto de uma comparação, pra mostrar na tela. */
export function textoSituacao(i: ItemComparacao): string {
  switch (i.situacao) {
    case 'BATE': return 'Bate com o scout'
    case 'AVALIOU_ACIMA': return 'Sua nota ficou acima do scout'
    case 'AVALIOU_ABAIXO': return 'Sua nota ficou abaixo do scout'
    case 'POUCOS_LANCES': return i.acoes ? `Só ${i.acoes} ação(ões) no scout` : 'Sem lances no scout'
    case 'SEM_NOTA': return 'Sem nota'
  }
}
