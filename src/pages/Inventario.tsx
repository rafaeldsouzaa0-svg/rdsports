// Inventário da escola (pedido 28/11/2026): materiais de quadra e kit
// médico, com quantidade, estado e validade. Regras em src/inventario.ts.
import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Package, Plus, Minus, X, Trash2, Copy, Send, AlertTriangle, CheckCircle2, Volleyball, Cross } from 'lucide-react'
import { useStore } from '../store'
import { PageTitle, Card, EmptyState, BotaoVoltar } from '../components/ui'
import {
  LABEL_ESTADO, ESTADOS, SUGESTOES, itensDaEscola, problemasDoItem, resumoInventario, situacaoValidade, textoInventario, diasParaVencer,
} from '../inventario'
import { linkWhatsApp } from '../convocacao'
import { isoDia } from '../utils'
import type { CategoriaInventario, EstadoItemInventario, ItemInventario } from '../types'

const COR_ESTADO: Record<EstadoItemInventario, string> = {
  BOM: 'var(--rd-positivo)', REGULAR: 'var(--rd-neutro)', RUIM: '#e67e22', FALTANDO: 'var(--rd-erro)',
}

function dataBR(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
}

function Contador({ valor, onMudar, min = 0, vazioQuandoZero = false }: { valor: number; onMudar: (v: number) => void; min?: number; vazioQuandoZero?: boolean }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: '44px minmax(0,1fr) 44px' }}>
      <button type="button" className="rd-btn !px-0" style={{ minHeight: 44 }} onClick={() => onMudar(Math.max(min, valor - 1))} aria-label="Diminuir"><Minus size={16} /></button>
      <input className="rd-input text-center font-black text-lg !px-1 w-full" style={{ minHeight: 44 }} inputMode="numeric"
        value={vazioQuandoZero && valor === 0 ? '' : String(valor)} placeholder={vazioQuandoZero ? '—' : undefined}
        onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); onMudar(Number.isFinite(n) ? Math.max(min, n) : 0) }} />
      <button type="button" className="rd-btn !px-0" style={{ minHeight: 44 }} onClick={() => onMudar(valor + 1)} aria-label="Aumentar"><Plus size={16} /></button>
    </div>
  )
}

interface Rascunho { nome: string; quantidade: number; quantidadeIdeal: number; estado: EstadoItemInventario; validade: string; observacao: string }

function FormItem({ categoria, item, nomesExistentes, onSalvar, onExcluir, onFechar }: {
  categoria: CategoriaInventario
  item?: ItemInventario
  nomesExistentes: Set<string>
  onSalvar: (r: Rascunho) => void
  onExcluir?: () => void
  onFechar: () => void
}) {
  const [r, setR] = useState<Rascunho>({
    nome: item?.nome ?? '', quantidade: item?.quantidade ?? 1, quantidadeIdeal: item?.quantidadeIdeal ?? 0,
    estado: item?.estado ?? 'BOM', validade: item?.validade ?? '', observacao: item?.observacao ?? '',
  })
  const [mostrarValidade, setMostrarValidade] = useState(categoria === 'MEDICO' || !!item?.validade)
  const sugestoes = SUGESTOES[categoria].filter((s) => !nomesExistentes.has(s.toLowerCase()))
  const muda = (p: Partial<Rascunho>) => setR((x) => ({ ...x, ...p }))

  return (
    <div className="fixed inset-0 z-[95] bg-black/70 flex items-end sm:items-center justify-center" onClick={onFechar}>
      <div className="rd-card w-full sm:max-w-md max-h-[92vh] overflow-y-auto p-4 rounded-b-none sm:rounded-b-[14px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-black text-lg">{item ? 'Editar item' : 'Novo item'}</h2>
          <button onClick={onFechar} className="p-2" aria-label="Fechar"><X size={20} /></button>
        </div>

        <label className="block mb-2">
          <span className="block text-sm font-medium mb-1">Item</span>
          <input className="rd-input w-full" style={{ minHeight: 44 }} placeholder={categoria === 'MEDICO' ? 'Ex.: Spray de gelo' : 'Ex.: Bolas'} value={r.nome} onChange={(e) => muda({ nome: e.target.value })} />
        </label>
        {!item && sugestoes.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {sugestoes.slice(0, 10).map((s) => (
              <button key={s} type="button" onClick={() => muda({ nome: s })} className="text-xs px-2.5 rounded-full border"
                style={{ minHeight: 32, borderColor: r.nome === s ? 'var(--rd-gold)' : 'var(--rd-border)', background: r.nome === s ? 'var(--rd-gold)' : 'transparent', color: r.nome === s ? '#1a1300' : undefined }}>
                {s}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <span className="block text-sm font-medium mb-1">Quantidade</span>
            <Contador valor={r.quantidade} onMudar={(v) => muda({ quantidade: v, ...(v === 0 ? { estado: 'FALTANDO' as const } : r.estado === 'FALTANDO' ? { estado: 'BOM' as const } : {}) })} />
          </div>
          <div>
            <span className="block text-sm font-medium mb-1">Ideal <span className="font-normal text-[var(--rd-text-dim)]">(opcional)</span></span>
            <Contador valor={r.quantidadeIdeal} onMudar={(v) => muda({ quantidadeIdeal: v })} vazioQuandoZero />
          </div>
        </div>

        <span className="block text-sm font-medium mb-1">Estado</span>
        <div className="grid grid-cols-4 gap-1.5 mb-3" role="group" aria-label="Estado">
          {ESTADOS.map((e) => (
            <button key={e} type="button" onClick={() => muda({ estado: e })} aria-pressed={r.estado === e}
              className="rounded-lg text-xs font-bold border" style={{ minHeight: 44, borderColor: COR_ESTADO[e], background: r.estado === e ? COR_ESTADO[e] : 'transparent', color: r.estado === e ? '#fff' : COR_ESTADO[e] }}>
              {LABEL_ESTADO[e]}
            </button>
          ))}
        </div>

        {mostrarValidade ? (
          <label className="block mb-3">
            <span className="block text-sm font-medium mb-1">Validade {categoria === 'QUADRA' && <span className="font-normal text-[var(--rd-text-dim)]">(opcional)</span>}</span>
            <div className="flex gap-2">
              <input type="date" className="rd-input flex-1" style={{ minHeight: 44 }} value={r.validade} onChange={(e) => muda({ validade: e.target.value })} />
              {r.validade && <button type="button" className="rd-btn" style={{ minHeight: 44 }} onClick={() => muda({ validade: '' })}>Sem validade</button>}
            </div>
          </label>
        ) : (
          <button type="button" className="text-xs underline text-[var(--rd-text-dim)] mb-3" onClick={() => setMostrarValidade(true)}>+ colocar validade</button>
        )}

        <label className="block mb-4">
          <span className="block text-sm font-medium mb-1">Observação <span className="font-normal text-[var(--rd-text-dim)]">(opcional)</span></span>
          <textarea className="rd-input w-full" rows={2} placeholder="Ex.: 2 bolas furadas, guardar no armário da sala 3" value={r.observacao} onChange={(e) => muda({ observacao: e.target.value })} />
        </label>

        <button className="rd-btn rd-btn-gold w-full" style={{ minHeight: 48 }} disabled={!r.nome.trim()} onClick={() => onSalvar(r)}>
          {item ? 'Salvar' : 'Adicionar'}
        </button>
        {onExcluir && (
          <button className="rd-btn rd-btn-danger w-full mt-2" style={{ minHeight: 44 }}
            onClick={() => { if (confirm(`Excluir "${item?.nome}" do inventário?`)) onExcluir() }}>
            <Trash2 size={16} /> Excluir item
          </button>
        )}
      </div>
    </div>
  )
}

function LinhaItem({ item, hoje, onAbrir }: { item: ItemInventario; hoje: string; onAbrir: () => void }) {
  // Na lista, não repete o que o selo do estado já diz ("Faltando", "Ruim").
  const problemas = problemasDoItem(item, hoje).filter((p) => !(item.estado === 'FALTANDO' && p === 'faltando') && !(item.estado === 'RUIM' && p === 'em mau estado'))
  const temProblema = problemasDoItem(item, hoje).length > 0
  const v = situacaoValidade(item, hoje)
  const corValidade = v === 'VENCIDO' ? 'var(--rd-erro)' : v === 'VENCE_LOGO' ? '#e67e22' : 'var(--rd-text-dim)'
  return (
    <button onClick={onAbrir} className="rd-card w-full text-left px-3.5 py-3 flex items-start gap-3" style={{ minHeight: 60, borderColor: temProblema ? 'rgba(231,76,60,.45)' : undefined }}>
      <span className="flex-1 min-w-0">
        <span className="block font-bold truncate">{item.nome}</span>
        <span className="block text-xs text-[var(--rd-text-dim)] tabular-nums">
          Qtd <b className="text-[var(--rd-text)]">{item.quantidade}</b>{item.quantidadeIdeal ? ` de ${item.quantidadeIdeal}` : ''}
          {item.validade && <> · <span style={{ color: corValidade }}>validade {dataBR(item.validade)}{v === 'VENCE_LOGO' ? ` (${diasParaVencer(item.validade, hoje)} dias)` : ''}</span></>}
        </span>
        {item.observacao && <span className="block text-xs text-[var(--rd-text-dim)] italic truncate mt-0.5">{item.observacao}</span>}
        {problemas.length > 0 && (
          <span className="flex flex-wrap gap-1 mt-1.5">
            {problemas.map((p) => (
              <span key={p} className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded" style={{ background: p.startsWith('vence ') ? 'rgba(230,126,34,.18)' : 'rgba(231,76,60,.18)', color: p.startsWith('vence ') ? '#e67e22' : 'var(--rd-erro)' }}>{p}</span>
            ))}
          </span>
        )}
      </span>
      <span className="text-[11px] font-black px-2 py-1 rounded-full shrink-0" style={{ background: `color-mix(in srgb, ${COR_ESTADO[item.estado]} 18%, transparent)`, color: COR_ESTADO[item.estado] }}>
        {LABEL_ESTADO[item.estado]}
      </span>
    </button>
  )
}

export default function Inventario() {
  const { id: escolaId } = useParams()
  const { escolas, inventario, addItemInventario, atualizarItemInventario, excluirItemInventario } = useStore()
  const escola = escolas.find((e) => e.id === escolaId)
  const [categoria, setCategoria] = useState<CategoriaInventario>('QUADRA')
  const [soProblemas, setSoProblemas] = useState(false)
  const [editando, setEditando] = useState<ItemInventario | 'novo' | null>(null)
  const [copiado, setCopiado] = useState(false)
  const hoje = isoDia(new Date())
  const todos = inventario ?? []

  const lista = useMemo(() => itensDaEscola(todos, escolaId ?? '', categoria), [todos, escolaId, categoria])
  const visiveis = soProblemas ? lista.filter((i) => problemasDoItem(i, hoje).length) : lista
  const resumo = resumoInventario(todos, escolaId ?? '', hoje)
  const resumoCat = (c: CategoriaInventario) => resumoInventario(todos, escolaId ?? '', hoje, c)
  const nomesExistentes = new Set(lista.map((i) => i.nome.trim().toLowerCase()))

  if (!escola || !escolaId) return <p>Escola não encontrada.</p>
  const texto = textoInventario(todos, escolaId, escola.nome, hoje)

  function salvar(r: Rascunho) {
    const dados = {
      nome: r.nome.trim(), quantidade: r.quantidade, quantidadeIdeal: r.quantidadeIdeal || undefined, estado: r.estado,
      validade: r.validade || undefined, observacao: r.observacao.trim() || undefined,
    }
    if (editando && editando !== 'novo') atualizarItemInventario(editando.id, dados)
    else addItemInventario({ ...dados, escolaId: escolaId!, categoria })
    setEditando(null)
  }

  async function copiar() {
    try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch { /* sem permissão */ }
  }

  return (
    <div>
      <BotaoVoltar to={`/escolas/${escolaId}`} label={escola.nome} />
      <PageTitle icon={<Package size={22} />} title="Inventário" subtitle={escola.nome} />

      {resumo.total > 0 && (
        <Card className="mb-3">
          {resumo.comProblema === 0 ? (
            <div className="flex items-center gap-2 text-sm"><CheckCircle2 size={18} style={{ color: 'var(--rd-positivo)' }} /> Tudo em ordem: {resumo.total} item(ns), nada vencido nem faltando.</div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-sm font-bold mb-2"><AlertTriangle size={18} style={{ color: 'var(--rd-erro)' }} /> {resumo.comProblema} item(ns) precisam de atenção</div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {resumo.vencidos > 0 && <span className="px-2 py-1 rounded-full font-bold" style={{ background: 'rgba(231,76,60,.15)', color: 'var(--rd-erro)' }}>{resumo.vencidos} vencido(s)</span>}
                {resumo.venceLogo > 0 && <span className="px-2 py-1 rounded-full font-bold" style={{ background: 'rgba(230,126,34,.15)', color: '#e67e22' }}>{resumo.venceLogo} vence(m) em até 30 dias</span>}
                {resumo.ruinsOuFaltando > 0 && <span className="px-2 py-1 rounded-full font-bold" style={{ background: 'rgba(231,76,60,.15)', color: 'var(--rd-erro)' }}>{resumo.ruinsOuFaltando} ruim/faltando</span>}
              </div>
            </>
          )}
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button className="rd-btn text-xs" style={{ minHeight: 44 }} onClick={copiar}><Copy size={15} /> {copiado ? 'Copiado!' : 'Copiar tudo'}</button>
            <button className="rd-btn text-xs" style={{ minHeight: 44, background: '#25D366', borderColor: '#25D366', color: '#fff' }} onClick={() => window.open(linkWhatsApp(texto), '_blank')}><Send size={15} /> Enviar no WhatsApp</button>
          </div>
          <p className="text-[11px] text-[var(--rd-text-dim)] mt-2">Manda o inventário inteiro (quadra e kit médico), com ⚠️ no que precisa de atenção.</p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl mb-3" style={{ background: 'var(--rd-surface)', border: '1px solid var(--rd-border)' }} role="tablist">
        {(['QUADRA', 'MEDICO'] as CategoriaInventario[]).map((c) => {
          const rc = resumoCat(c)
          const ativo = categoria === c
          return (
            <button key={c} role="tab" aria-selected={ativo} onClick={() => setCategoria(c)} className="rounded-lg text-xs font-bold relative inline-flex items-center justify-center gap-1.5"
              style={{ minHeight: 44, background: ativo ? 'var(--rd-gold)' : 'transparent', color: ativo ? '#1a1300' : 'var(--rd-text-dim)' }}>
              {c === 'QUADRA' ? <Volleyball size={15} /> : <Cross size={15} />}
              {c === 'QUADRA' ? 'Quadra' : 'Kit médico'} ({rc.total})
              {rc.comProblema > 0 && <span className="absolute top-1.5 right-2 w-2.5 h-2.5 rounded-full" style={{ background: 'var(--rd-erro)' }} aria-label="tem item com problema" />}
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between mb-3 gap-2">
        <label className="flex items-center gap-2 text-sm" style={{ minHeight: 44 }}>
          <input type="checkbox" checked={soProblemas} onChange={(e) => setSoProblemas(e.target.checked)} className="w-5 h-5" />
          Só o que precisa de atenção
        </label>
        <button className="rd-btn rd-btn-gold text-sm" style={{ minHeight: 44 }} onClick={() => setEditando('novo')}><Plus size={16} /> Item</button>
      </div>

      {lista.length === 0 ? (
        <EmptyState icon={categoria === 'QUADRA' ? <Volleyball size={40} /> : <Cross size={40} />}
          text={categoria === 'QUADRA' ? 'Nenhum material de quadra cadastrado. Toque em "+ Item" (tem sugestões prontas: bolas, rede, antenas…).' : 'Nenhum item do kit médico cadastrado. Toque em "+ Item" (tem sugestões prontas: gelo, atadura, esparadrapo…).'} />
      ) : visiveis.length === 0 ? (
        <Card><p className="text-sm text-[var(--rd-text-dim)]">Nada precisando de atenção aqui. ✅</p></Card>
      ) : (
        <div className="grid gap-2">
          {visiveis.map((i) => <LinhaItem key={i.id} item={i} hoje={hoje} onAbrir={() => setEditando(i)} />)}
        </div>
      )}

      {editando && (
        <FormItem
          categoria={editando === 'novo' ? categoria : editando.categoria}
          item={editando === 'novo' ? undefined : editando}
          nomesExistentes={nomesExistentes}
          onSalvar={salvar}
          onExcluir={editando === 'novo' ? undefined : () => { excluirItemInventario(editando.id); setEditando(null) }}
          onFechar={() => setEditando(null)}
        />
      )}
    </div>
  )
}
