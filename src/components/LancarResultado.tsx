// Folha "Lançar resultado" (pedido 15/12/2026): pra jogo que ficou sem
// scout, o treinador digita o placar de cada set e o app salva a partida
// como finalizada. Abre a partir de um jogo agendado (Calendário / turma) ou
// pra corrigir o placar de uma partida que já foi lançada assim.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { X, Plus, Minus, Check, Trophy, AlertTriangle } from 'lucide-react'
import { useStore } from '../store'
import { FORMATOS_PARTIDA } from '../types'
import type { FormatoPartida, JogoAgendado, Partida } from '../types'
import { conferirResultado, lerPlacar, montarSetsManuais, setsIniciais, maximoDeSets, setsRemovidos } from '../resultadoManual'
import type { SetDigitado } from '../resultadoManual'
import { apagarSetsDaNuvem } from '../cloudSync'

type Props =
  | { jogo: JogoAgendado; partida?: undefined; onFechar: () => void }
  | { partida: Partida; jogo?: undefined; onFechar: () => void }

export default function LancarResultado({ jogo, partida, onFechar }: Props) {
  const navigate = useNavigate()
  const { criarPartida, atualizarPartida, deleteJogoAgendado } = useStore()
  const adversario = jogo?.adversarioNome ?? partida?.adversarioNome ?? 'Adversário'
  const [formato, setFormato] = useState<FormatoPartida>(partida?.formato ?? jogo?.formato ?? 'MELHOR_DE_5')
  const [sets, setSets] = useState<{ casa: string; adversario: string }[]>(() =>
    partida
      ? partida.setsPartida.slice().sort((a, b) => a.numero - b.numero).map((s) => ({ casa: String(s.placarCasa), adversario: String(s.placarAdversario) }))
      : Array.from({ length: setsIniciais(jogo?.formato ?? 'MELHOR_DE_5') }, () => ({ casa: '', adversario: '' })),
  )
  const [tentouSalvar, setTentouSalvar] = useState(false)

  const digitados: SetDigitado[] = sets.map((s) => ({ casa: lerPlacar(s.casa), adversario: lerPlacar(s.adversario) }))
  const infoPartida = { formato, pontosSetNormal: partida?.pontosSetNormal, pontosSetDecisivo: partida?.pontosSetDecisivo }
  const conf = useMemo(() => conferirResultado(infoPartida, digitados), [formato, sets]) // eslint-disable-line react-hooks/exhaustive-deps
  const maxSets = maximoDeSets(formato)

  function mudar(i: number, lado: 'casa' | 'adversario', valor: string) {
    const limpo = valor.replace(/\D/g, '').slice(0, 2)
    setSets((ss) => ss.map((s, j) => (j === i ? { ...s, [lado]: limpo } : s)))
  }

  function salvar() {
    setTentouSalvar(true)
    if (!conf.ok) return
    if (partida) {
      const novos = montarSetsManuais(digitados, partida.setsPartida)
      const sumiram = setsRemovidos(partida.setsPartida, novos)
      atualizarPartida(partida.id, {
        formato,
        setsPartida: novos,
        setsGanhosCasa: conf.setsGanhosCasa,
        setsGanhosAdversario: conf.setsGanhosAdversario,
        status: 'FINALIZADA',
      })
      void apagarSetsDaNuvem(sumiram)
      onFechar()
      return
    }
    const nova = criarPartida(jogo!.turmaId, 'JOGO', formato, {
      adversarioId: jogo!.adversarioId,
      adversarioNome: jogo!.adversarioNome,
      campeonatoId: jogo!.campeonatoId,
      campeonato: jogo!.campeonatoNome,
      convocadas: jogo!.convocadas,
      data: jogo!.data,
      local: jogo!.local,
      status: 'FINALIZADA',
      setsPartida: montarSetsManuais(digitados),
      setsGanhosCasa: conf.setsGanhosCasa,
      setsGanhosAdversario: conf.setsGanhosAdversario,
    })
    // Igual ao "Iniciar scout": o jogo agendado vira partida e sai da agenda.
    deleteJogoAgendado(jogo!.id)
    onFechar()
    navigate(`/relatorio/${nova.id}`)
  }

  const venceu = conf.vencedor === 'CASA'
  const mostrarErros = tentouSalvar && conf.erros.length > 0

  return (
    <div className="fixed inset-0 z-[95] bg-black/70 flex items-end sm:items-center justify-center" onClick={onFechar}>
      <div className="rd-card w-full sm:max-w-md max-h-[92vh] overflow-y-auto p-4 rounded-b-none sm:rounded-b-[14px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-black text-lg">{partida ? 'Corrigir resultado' : 'Lançar resultado'}</h2>
          <button onClick={onFechar} className="p-2" aria-label="Fechar"><X size={20} /></button>
        </div>
        <p className="text-sm text-[var(--rd-text-dim)] mb-3">vs <b className="text-[var(--rd-text)]">{adversario}</b> · jogo sem scout: digite o placar de cada set.</p>

        <label className="block mb-3">
          <span className="block text-xs font-medium mb-1 text-[var(--rd-text-dim)]">Formato</span>
          <select className="rd-input" value={formato} onChange={(e) => setFormato(e.target.value as FormatoPartida)}>
            {FORMATOS_PARTIDA.map((f) => <option key={f.valor} value={f.valor}>{f.label}</option>)}
          </select>
        </label>

        <div className="grid grid-cols-[52px_1fr_16px_1fr] items-center gap-2 text-[11px] font-bold text-[var(--rd-text-dim)] mb-1 px-1">
          <span />
          <span className="text-center">NÓS</span>
          <span />
          <span className="text-center truncate">{adversario.toUpperCase()}</span>
        </div>

        <div className="grid gap-2 mb-2">
          {sets.map((s, i) => {
            const d = digitados[i]
            const ganhou = d.casa != null && d.adversario != null && d.casa !== d.adversario ? (d.casa > d.adversario ? 'CASA' : 'ADVERSARIO') : null
            return (
              <div key={i} className="grid grid-cols-[52px_1fr_16px_1fr] items-center gap-2 rounded-xl px-1 py-1"
                style={{ background: ganhou === 'CASA' ? 'rgba(46,204,113,.10)' : ganhou === 'ADVERSARIO' ? 'rgba(231,76,60,.10)' : 'transparent' }}>
                <span className="text-sm font-bold pl-1">Set {i + 1}</span>
                <input
                  className="rd-input text-center text-2xl font-black !py-2"
                  inputMode="numeric" pattern="[0-9]*" placeholder="0" aria-label={`Set ${i + 1}: nossos pontos`}
                  value={s.casa} onChange={(e) => mudar(i, 'casa', e.target.value)}
                />
                <span className="text-center font-black text-[var(--rd-gold)]">×</span>
                <input
                  className="rd-input text-center text-2xl font-black !py-2"
                  inputMode="numeric" pattern="[0-9]*" placeholder="0" aria-label={`Set ${i + 1}: pontos do adversário`}
                  value={s.adversario} onChange={(e) => mudar(i, 'adversario', e.target.value)}
                />
              </div>
            )
          })}
        </div>

        <div className="flex gap-2 mb-4">
          <button type="button" className="rd-btn flex-1 justify-center text-sm" style={{ minHeight: 44 }}
            disabled={sets.length >= maxSets} onClick={() => setSets((ss) => [...ss, { casa: '', adversario: '' }])}>
            <Plus size={16} /> Set
          </button>
          <button type="button" className="rd-btn flex-1 justify-center text-sm" style={{ minHeight: 44 }}
            disabled={sets.length <= 1} onClick={() => setSets((ss) => ss.slice(0, -1))}>
            <Minus size={16} /> Tirar último set
          </button>
        </div>

        {conf.vencedor && (
          <div className="rounded-xl p-3 mb-3 text-center" style={{ background: venceu ? 'rgba(46,204,113,.15)' : 'rgba(231,76,60,.15)', color: venceu ? 'var(--rd-positivo)' : 'var(--rd-erro)' }}>
            <div className="text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-1.5"><Trophy size={14} /> {venceu ? 'Vitória' : 'Derrota'}</div>
            <div className="text-3xl font-black">{conf.setsGanhosCasa} × {conf.setsGanhosAdversario}</div>
          </div>
        )}

        {mostrarErros && (
          <div className="rounded-xl p-3 mb-3 text-sm" style={{ background: 'rgba(231,76,60,.12)', color: 'var(--rd-erro)' }}>
            {conf.erros.map((e) => <div key={e}>• {e}</div>)}
          </div>
        )}
        {conf.ok && conf.avisos.length > 0 && (
          <div className="rounded-xl p-3 mb-3 text-xs flex gap-2" style={{ background: 'rgba(241,196,15,.12)' }}>
            <AlertTriangle size={16} className="shrink-0 text-[var(--rd-gold)]" />
            <div>
              {conf.avisos.map((a) => <div key={a}>{a}</div>)}
              <div className="text-[var(--rd-text-dim)] mt-1">Se foi assim mesmo, pode salvar.</div>
            </div>
          </div>
        )}

        <button type="button" className="rd-btn rd-btn-gold w-full justify-center font-bold" style={{ minHeight: 50 }} onClick={salvar}>
          <Check size={18} /> {partida ? 'Salvar correção' : 'Salvar resultado'}
        </button>
      </div>
    </div>
  )
}
