// Regras do inventário da escola (pedido 28/11/2026): o que está vencido,
// o que vence logo, o que precisa de reposição e o texto pra mandar.
import type { CategoriaInventario, EstadoItemInventario, ItemInventario } from './types'

export const LABEL_CATEGORIA: Record<CategoriaInventario, string> = { QUADRA: 'Materiais de quadra', MEDICO: 'Kit médico' }
export const LABEL_ESTADO: Record<EstadoItemInventario, string> = { BOM: 'Bom', REGULAR: 'Regular', RUIM: 'Ruim', FALTANDO: 'Faltando' }
export const ESTADOS: EstadoItemInventario[] = ['BOM', 'REGULAR', 'RUIM', 'FALTANDO']

/** Itens comuns pra adicionar com um toque. */
export const SUGESTOES: Record<CategoriaInventario, string[]> = {
  QUADRA: ['Bolas', 'Rede', 'Antenas', 'Bomba de ar', 'Agulha de bomba', 'Carrinho de bolas', 'Cones', 'Coletes', 'Placar', 'Elásticos', 'Escada de agilidade', 'Medicine ball', 'Apito'],
  MEDICO: ['Gelo instantâneo', 'Spray de gelo', 'Atadura', 'Esparadrapo', 'Gaze', 'Soro fisiológico', 'Luvas descartáveis', 'Tesoura', 'Bandagem elástica', 'Antisséptico', 'Algodão', 'Curativos (band-aid)', 'Bolsa térmica', 'Pomada anti-inflamatória'],
}

/** Dias que faltam pra vencer pra entrar no aviso "vence logo". */
export const DIAS_AVISO_VALIDADE = 30

export type SituacaoValidade = 'SEM_VALIDADE' | 'OK' | 'VENCE_LOGO' | 'VENCIDO'

export function diasParaVencer(validade: string, hoje: string): number {
  const a = Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10))
  const b = Date.UTC(+validade.slice(0, 4), +validade.slice(5, 7) - 1, +validade.slice(8, 10))
  return Math.round((b - a) / 86400000)
}

export function situacaoValidade(item: Pick<ItemInventario, 'validade'>, hoje: string): SituacaoValidade {
  if (!item.validade || !/^\d{4}-\d{2}-\d{2}$/.test(item.validade)) return 'SEM_VALIDADE'
  const d = diasParaVencer(item.validade, hoje)
  if (d < 0) return 'VENCIDO'
  if (d <= DIAS_AVISO_VALIDADE) return 'VENCE_LOGO'
  return 'OK'
}

export function faltaQuantidade(item: Pick<ItemInventario, 'quantidade' | 'quantidadeIdeal'>): number {
  return item.quantidadeIdeal && item.quantidadeIdeal > item.quantidade ? item.quantidadeIdeal - item.quantidade : 0
}

/** Motivos pra olhar esse item (vazio = está tudo certo). */
export function problemasDoItem(item: ItemInventario, hoje: string): string[] {
  const p: string[] = []
  const v = situacaoValidade(item, hoje)
  if (v === 'VENCIDO') p.push('vencido')
  if (v === 'VENCE_LOGO') {
    const d = diasParaVencer(item.validade!, hoje)
    p.push(d === 0 ? 'vence hoje' : `vence em ${d} dia${d === 1 ? '' : 's'}`)
  }
  if (item.estado === 'FALTANDO' || item.quantidade <= 0) p.push('faltando')
  else if (item.estado === 'RUIM') p.push('em mau estado')
  const falta = faltaQuantidade(item)
  if (falta > 0 && item.estado !== 'FALTANDO' && item.quantidade > 0) p.push(`faltam ${falta}`)
  return p
}

export function itensDaEscola(itens: ItemInventario[], escolaId: string, categoria?: CategoriaInventario): ItemInventario[] {
  return itens
    .filter((i) => !i.deletedAt && i.escolaId === escolaId && (!categoria || i.categoria === categoria))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export interface ResumoInventario { total: number; comProblema: number; vencidos: number; venceLogo: number; ruinsOuFaltando: number }

export function resumoInventario(itens: ItemInventario[], escolaId: string, hoje: string, categoria?: CategoriaInventario): ResumoInventario {
  const lista = itensDaEscola(itens, escolaId, categoria)
  let comProblema = 0, vencidos = 0, venceLogo = 0, ruinsOuFaltando = 0
  for (const i of lista) {
    if (problemasDoItem(i, hoje).length) comProblema += 1
    const v = situacaoValidade(i, hoje)
    if (v === 'VENCIDO') vencidos += 1
    if (v === 'VENCE_LOGO') venceLogo += 1
    if (i.estado === 'RUIM' || i.estado === 'FALTANDO' || i.quantidade <= 0) ruinsOuFaltando += 1
  }
  return { total: lista.length, comProblema, vencidos, venceLogo, ruinsOuFaltando }
}

function dataBR(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
}

/** Inventário COMPLETO pronto pra mandar no WhatsApp (pedido 28/11/2026:
 *  "compartilhar tudo, não só o que está faltando"). Todos os itens da quadra
 *  e do kit médico, com quantidade, estado e validade; o que tem problema vem
 *  marcado com ⚠️ e o motivo. No fim, um resumo do que precisa de atenção. */
export function textoInventario(itens: ItemInventario[], escolaId: string, escolaNome: string, hoje: string): string {
  const linhas: string[] = [`🧰 *Inventário — ${escolaNome}*`, `_Atualizado em ${dataBR(hoje)}_`]
  let total = 0, comProblema = 0
  for (const cat of ['QUADRA', 'MEDICO'] as CategoriaInventario[]) {
    const lista = itensDaEscola(itens, escolaId, cat)
    linhas.push('', `*${cat === 'QUADRA' ? '🏐' : '🩹'} ${LABEL_CATEGORIA[cat]}* (${lista.length})`)
    if (!lista.length) { linhas.push('— nenhum item cadastrado'); continue }
    for (const i of lista) {
      total += 1
      const problemas = problemasDoItem(i, hoje)
      if (problemas.length) comProblema += 1
      const partes = [`${i.quantidade}${i.quantidadeIdeal ? ` de ${i.quantidadeIdeal}` : ''}`, LABEL_ESTADO[i.estado].toLowerCase()]
      if (i.validade && situacaoValidade(i, hoje) !== 'SEM_VALIDADE') partes.push(`validade ${dataBR(i.validade)}`)
      const extra = problemas.filter((p) => !(i.estado === 'FALTANDO' && p === 'faltando') && !(i.estado === 'RUIM' && p === 'em mau estado'))
      linhas.push(`${problemas.length ? '⚠️' : '✅'} ${i.nome}: ${partes.join(' · ')}${extra.length ? ` — ${extra.join(', ')}` : ''}${i.observacao ? ` (${i.observacao})` : ''}`)
    }
  }
  linhas.push('', comProblema ? `*${comProblema} de ${total} item(ns) precisam de atenção* ⚠️` : `*Tudo em ordem* ✅ (${total} itens)`)
  return linhas.join('\n')
}

/** Lista do que precisa trocar/comprar, pronta pra mandar no WhatsApp. */
export function textoReposicao(itens: ItemInventario[], escolaId: string, escolaNome: string, hoje: string): string {
  const linhas: string[] = [`🧰 *Reposição de materiais — ${escolaNome}*`]
  let algum = false
  for (const cat of ['QUADRA', 'MEDICO'] as CategoriaInventario[]) {
    const comProblema = itensDaEscola(itens, escolaId, cat).filter((i) => problemasDoItem(i, hoje).length)
    if (!comProblema.length) continue
    algum = true
    linhas.push('', `*${LABEL_CATEGORIA[cat]}*`)
    for (const i of comProblema) {
      const validade = i.validade && situacaoValidade(i, hoje) !== 'SEM_VALIDADE' ? ` (validade ${dataBR(i.validade)})` : ''
      linhas.push(`• ${i.nome}: ${problemasDoItem(i, hoje).join(', ')}${validade}`)
    }
  }
  if (!algum) linhas.push('', 'Tudo em ordem ✅')
  return linhas.join('\n')
}
