// Avaliação do jogo (pedido 15/12/2026): questionário de 1 a 5 por
// critério, pro time e pra cada atleta, e — nos jogos com scout — a
// comparação "bate ou não bate" com as estatísticas. Regras em avaliacaoJogo.ts.
import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ClipboardCheck, Check, ChevronDown, ChevronUp, CheckCircle2, ArrowUp, ArrowDown, Minus } from 'lucide-react'
import { useStore } from '../store'
import { Card, BotaoVoltar } from '../components/ui'
import AvatarAtleta from '../components/AvatarAtleta'
import { useEhEstagiario } from '../estagiario'
import { formatDate } from '../utils'
import {
  CRITERIOS_JOGO, ESCALA, alternarNota, temScout, compararTime, compararAtletas, resumirComparacao, textoSituacao, mediaDasNotas,
} from '../avaliacaoJogo'
import type { ItemComparacao } from '../avaliacaoJogo'
import { scoutPorAtleta } from '../scoutEngine'

function corDaNota(n: number): string {
  if (n <= 2) return 'var(--rd-erro)'
  if (n === 3) return 'var(--rd-neutro)'
  return 'var(--rd-positivo)'
}

function LinhaNota({ label, nota, onEscolher, travado }: { label: string; nota?: number; onEscolher: (n: number) => void; travado?: boolean }) {
  return (
    <div className="py-2.5" style={{ borderTop: '1px solid var(--rd-border)' }}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-xs font-bold" style={{ color: nota ? corDaNota(nota) : 'var(--rd-text-dim)' }}>{nota ? ESCALA[nota] : '—'}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const ativo = nota === n
          return (
            <button
              key={n}
              type="button"
              disabled={travado}
              onClick={() => onEscolher(n)}
              aria-label={`${label}: ${n} — ${ESCALA[n]}`}
              aria-pressed={ativo}
              className="rounded-lg text-lg font-black"
              style={{
                minHeight: 44,
                border: `1px solid ${ativo ? corDaNota(n) : 'var(--rd-border)'}`,
                background: ativo ? corDaNota(n) : 'transparent',
                color: ativo ? '#fff' : 'var(--rd-text)',
              }}
            >
              {n}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function SeloSituacao({ item }: { item: ItemComparacao }) {
  const conf = {
    BATE: { cor: 'var(--rd-positivo)', fundo: 'rgba(46,204,113,.14)', icone: <CheckCircle2 size={14} /> },
    AVALIOU_ACIMA: { cor: 'var(--rd-erro)', fundo: 'rgba(231,76,60,.12)', icone: <ArrowUp size={14} /> },
    AVALIOU_ABAIXO: { cor: 'var(--rd-neutro)', fundo: 'rgba(52,152,219,.14)', icone: <ArrowDown size={14} /> },
    POUCOS_LANCES: { cor: 'var(--rd-text-dim)', fundo: 'rgba(127,127,127,.12)', icone: <Minus size={14} /> },
    SEM_NOTA: { cor: 'var(--rd-text-dim)', fundo: 'rgba(127,127,127,.12)', icone: <Minus size={14} /> },
  }[item.situacao]
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full" style={{ color: conf.cor, background: conf.fundo }}>
      {conf.icone} {textoSituacao(item)}
    </span>
  )
}

function TabelaComparacao({ itens }: { itens: ItemComparacao[] }) {
  return (
    <div className="grid gap-2">
      {itens.filter((i) => i.situacao !== 'SEM_NOTA').map((i) => (
        <div key={i.chave} className="rounded-lg px-3 py-2" style={{ border: '1px solid var(--rd-border)' }}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-sm font-bold">{i.label}</span>
            <SeloSituacao item={i} />
          </div>
          <div className="text-xs text-[var(--rd-text-dim)] mt-1">
            Você: <b style={{ color: corDaNota(i.notaTreinador!) }}>{i.notaTreinador} ({ESCALA[i.notaTreinador!]})</b>
            {i.notaScout != null && <> · Scout: <b style={{ color: corDaNota(i.notaScout) }}>{i.notaScout} ({ESCALA[i.notaScout]})</b></>}
            {i.eficiencia != null && <> · eficiência {i.eficiencia}% em {i.acoes} ação(ões)</>}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function AvaliacaoJogoPagina() {
  const { id } = useParams()
  const { partidas, atletas, avaliacoesJogo, salvarAvaliacaoJogo } = useStore()
  const estagiario = useEhEstagiario()
  const partida = partidas.find((p) => p.id === id)
  const salva = (avaliacoesJogo ?? []).find((a) => a.id === id && !a.deletedAt)
  const [time, setTime] = useState<Record<string, number>>(salva?.time ?? {})
  const [notasAtletas, setNotasAtletas] = useState<Record<string, Record<string, number>>>(salva?.atletas ?? {})
  const [observacao, setObservacao] = useState(salva?.observacao ?? '')
  const [aberta, setAberta] = useState<string | null>(null)
  const [salvoAgora, setSalvoAgora] = useState(false)

  const elenco = useMemo(() => {
    if (!partida) return []
    const doScout = new Set(scoutPorAtleta(partida.setsPartida).map((x) => x.atletaId))
    const ids = new Set([...(partida.convocadas ?? []), ...doScout])
    const lista = ids.size
      ? atletas.filter((a) => ids.has(a.id))
      : atletas.filter((a) => a.turmaId === partida.turmaId && !a.deletedAt)
    return lista.slice().sort((a, b) => Number(a.numero ?? 999) - Number(b.numero ?? 999) || a.nome.localeCompare(b.nome))
  }, [partida, atletas])

  if (!partida) return <p>Partida não encontrada.</p>
  const comScout = temScout(partida)

  function salvar() {
    const atletasLimpo = Object.fromEntries(Object.entries(notasAtletas).filter(([, n]) => Object.keys(n).length > 0))
    salvarAvaliacaoJogo({ partidaId: partida!.id, turmaId: partida!.turmaId, time, atletas: atletasLimpo, observacao: observacao.trim() || undefined })
    setSalvoAgora(true)
    setTimeout(() => document.getElementById('comparacao')?.scrollIntoView({ behavior: 'smooth' }), 50)
  }

  const comparacaoTime = salva && comScout ? compararTime(salva, partida) : []
  const resumoTime = resumirComparacao(comparacaoTime)
  const comparacaoAtletas = salva && comScout ? compararAtletas(salva, partida) : []
  const nomeAtleta = (aid: string) => atletas.find((a) => a.id === aid)?.nome ?? 'Atleta'

  return (
    <div className="pb-24">
      <BotaoVoltar to={`/relatorio/${partida.id}`} label="Relatório do jogo" />
      <h1 className="text-2xl font-black tracking-tight flex items-center gap-2"><ClipboardCheck size={22} className="rd-accent-text" /> Avaliação do jogo</h1>
      <p className="text-sm text-[var(--rd-text-dim)] mt-0.5 mb-4">
        vs {partida.adversarioNome ?? 'Adversário'} · {formatDate(partida.data)} · {partida.setsGanhosCasa} × {partida.setsGanhosAdversario}
      </p>

      <Card className="mb-4">
        <div className="text-xs text-[var(--rd-text-dim)] grid grid-cols-5 gap-1 text-center">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n}><div className="font-black text-base" style={{ color: corDaNota(n) }}>{n}</div>{ESCALA[n]}</div>
          ))}
        </div>
        <p className="text-[11px] text-[var(--rd-text-dim)] mt-2 text-center">Toque de novo na mesma nota pra apagar. Não precisa responder tudo.</p>
      </Card>

      <Card className="mb-4">
        <div className="font-bold mb-1">Time</div>
        {CRITERIOS_JOGO.map((c) => (
          <LinhaNota key={c.chave} label={c.label} nota={time[c.chave]} travado={estagiario} onEscolher={(n) => { setTime((t) => alternarNota(t, c.chave, n)); setSalvoAgora(false) }} />
        ))}
      </Card>

      <Card className="mb-4">
        <div className="font-bold">Atletas <span className="text-xs font-normal text-[var(--rd-text-dim)]">(opcional)</span></div>
        <p className="text-xs text-[var(--rd-text-dim)] mb-2">Toque numa atleta pra dar as notas dela.</p>
        {elenco.length === 0 && <p className="text-sm text-[var(--rd-text-dim)]">Nenhuma atleta nesse jogo.</p>}
        <div className="grid gap-1.5">
          {elenco.map((a) => {
            const notas = notasAtletas[a.id] ?? {}
            const media = mediaDasNotas(notas)
            const estaAberta = aberta === a.id
            return (
              <div key={a.id} className="rounded-lg" style={{ border: '1px solid var(--rd-border)' }}>
                <button type="button" className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left" style={{ minHeight: 48 }} onClick={() => setAberta(estaAberta ? null : a.id)}>
                  <AvatarAtleta nome={a.nome} fotoUrl={a.fotoUrl} tamanho={32} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold truncate">{a.numero ? `${a.numero} · ` : ''}{a.nome}</span>
                    <span className="block text-[11px] text-[var(--rd-text-dim)]">
                      {Object.keys(notas).length ? `${Object.keys(notas).length} nota(s) · média ${media}` : 'Sem notas'}
                    </span>
                  </span>
                  {estaAberta ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
                {estaAberta && (
                  <div className="px-2.5 pb-2">
                    {CRITERIOS_JOGO.map((c) => (
                      <LinhaNota key={c.chave} label={c.label} nota={notas[c.chave]} travado={estagiario}
                        onEscolher={(n) => { setNotasAtletas((x) => ({ ...x, [a.id]: alternarNota(x[a.id] ?? {}, c.chave, n) })); setSalvoAgora(false) }} />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Card>

      <Card className="mb-4">
        <label className="block">
          <span className="block font-bold mb-1">Observações</span>
          <textarea className="rd-input" rows={3} value={observacao} disabled={estagiario} onChange={(e) => { setObservacao(e.target.value); setSalvoAgora(false) }} placeholder="Opcional — o que funcionou, o que treinar…" />
        </label>
      </Card>

      <div id="comparacao" style={{ scrollMarginTop: 72 }}>
        {!comScout && (
          <Card className="mb-4">
            <div className="font-bold mb-1">Bate com o scout?</div>
            <p className="text-sm text-[var(--rd-text-dim)]">Esse jogo não tem scout, então fica só a sua avaliação.</p>
          </Card>
        )}
        {comScout && !salva && (
          <Card className="mb-4">
            <div className="font-bold mb-1">Bate com o scout?</div>
            <p className="text-sm text-[var(--rd-text-dim)]">Salve a avaliação pra ver se as suas notas batem com as estatísticas do scout.</p>
          </Card>
        )}
        {comScout && salva && (
          <Card className="mb-4">
            <div className="font-bold mb-1">Bate com o scout?</div>
            {resumoTime.comparados > 0 ? (
              <p className="text-sm mb-3">
                Time: <b className="text-[var(--rd-positivo)]">{resumoTime.batem} de {resumoTime.comparados}</b> fundamento(s) batem
                {resumoTime.acima > 0 && <> · <b className="text-[var(--rd-erro)]">{resumoTime.acima}</b> com nota acima do scout</>}
                {resumoTime.abaixo > 0 && <> · <b className="text-[var(--rd-neutro)]">{resumoTime.abaixo}</b> com nota abaixo</>}
              </p>
            ) : (
              <p className="text-sm text-[var(--rd-text-dim)] mb-3">Dê nota aos fundamentos do time (saque, recepção…) pra comparar.</p>
            )}
            <TabelaComparacao itens={comparacaoTime} />
            {comparacaoAtletas.length > 0 && (
              <div className="mt-4">
                <div className="text-sm font-bold mb-2">Atletas</div>
                <div className="grid gap-3">
                  {comparacaoAtletas.map(({ atletaId, itens }) => {
                    const r = resumirComparacao(itens)
                    return (
                      <div key={atletaId}>
                        <div className="text-sm font-semibold mb-1">{nomeAtleta(atletaId)} {r.comparados > 0 && <span className="text-xs text-[var(--rd-text-dim)] font-normal">· {r.batem} de {r.comparados} batem</span>}</div>
                        <TabelaComparacao itens={itens} />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            <p className="text-[11px] text-[var(--rd-text-dim)] mt-3">
              Como o scout vira nota: pela eficiência do fundamento ((pontos − erros) ÷ ações), com faixas próprias de cada fundamento. "Bate" = diferença de até 1 ponto entre a sua nota e a do scout.
            </p>
          </Card>
        )}
      </div>

      {!estagiario && (
        <div className="fixed left-0 right-0 bottom-0 z-40 p-3" style={{ background: 'linear-gradient(transparent, var(--rd-bg) 35%)' }}>
          <button type="button" className="rd-btn rd-btn-gold w-full justify-center font-bold max-w-3xl mx-auto" style={{ minHeight: 50 }} onClick={salvar}>
            <Check size={18} /> {salvoAgora ? 'Avaliação salva' : salva ? 'Salvar alterações' : 'Salvar avaliação'}
          </button>
        </div>
      )}
    </div>
  )
}
