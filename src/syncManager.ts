// Liga a sessão de autenticação (authStore) ao motor de sincronização (cloudSync)
// com o store principal (store.ts). Chamado uma vez em App.tsx.
//
// - Ao logar: puxa tudo da nuvem e mescla no local (recuperação dos dados antigos).
// - Enquanto logado: empurra qualquer mudança local pra nuvem (debounce de 3s) e
//   puxa periodicamente (a cada 25s) pra pegar o que outros aparelhos mandaram —
//   simples e "com o app aberto", mesmo espírito já usado nos Lembretes (Rodada 47).
//
// CORREÇÃO (auditoria 30/10/2026): o `flush` que rodava ao fechar/minimizar o
// app só CANCELAVA o timer do envio pendente — nunca chegou a existir um envio
// de verdade ali. Na prática, se o Henrique fechasse o app (ou trocasse de
// aba) nos 3s depois do último ponto marcado, aquela última mudança ficava
// só no aparelho dele até a próxima mudança acontecer (podia ser só no dia
// seguinte, ou nunca, se ele não abrisse o app de novo tão cedo) — ela nunca
// se perdia (o salvamento local do Zustand/IndexedDB é imediato, independente
// disso), mas não chegava na nuvem nem nos outros aparelhos/backup até lá.
// Agora o `flush` dispara o envio de verdade (não só cancela o timer).
import { useAuthStore } from './authStore'
import { useStore } from './store'
import { pullAll, pushAll } from './cloudSync'
import { useSyncStatus } from './syncStatus'
import { definirTravaEstagiario } from './store'
import { usePerfil, descobrirPerfil, inventarioDoEstagiario, PERFIL_DONO, marcadorDoPerfil, precisaLimparAparelho, type PerfilAcesso } from './estagiario'

// --- Perfil Estagiário (28/11/2026) ---
// Os dados guardados no aparelho são de UM perfil só: a conta do treinador
// inteira, ou as escolas liberadas pra um estagiário. Quando o perfil muda
// (outra conta, escolas liberadas mudaram, acesso tirado), o aparelho apaga a
// cópia local e puxa de novo — assim o estagiário nunca fica com dados de uma
// escola que não é mais dele. Os dados da nuvem não são tocados.
const CHAVE_MODO = 'rdsports-modo-dados'

// Desde 18/12/2026 (vários treinadores) a marca inclui a CONTA: se outra
// conta entra no mesmo aparelho, ele limpa a cópia local antes de mostrar
// qualquer coisa — nunca mostra os times de um treinador pra outro.
function lerMarcador(): string {
  try { return localStorage.getItem(CHAVE_MODO) ?? 'dono' } catch { return 'dono' }
}
function gravarMarcador(m: string) {
  try { localStorage.setItem(CHAVE_MODO, m) } catch { /* segue */ }
}

function esperarDadosDoAparelho(): Promise<void> {
  const persist = useStore.persist
  if (!persist || persist.hasHydrated()) return Promise.resolve()
  return new Promise((ok) => { const parar = persist.onFinishHydration(() => { parar(); ok() }) })
}

async function aplicarPerfil(p: PerfilAcesso) {
  await esperarDadosDoAparelho()
  if (p.papel === 'AGUARDANDO') {
    // Conta nova esperando o treinador aceitar: não vê, não puxa e não envia
    // nada (a tela mostra só "Aguardando liberação"). Os dados que já
    // estiverem no aparelho ficam como estão, travados.
    definirTravaEstagiario(true)
    usePerfil.getState().definir(p)
    return
  }
  definirTravaEstagiario(p.papel === 'ESTAGIARIO')
  const marcador = marcadorDoPerfil(p)
  const guardado = lerMarcador()
  if (precisaLimparAparelho(guardado, marcador, usePerfil.getState().userId, p.userId)) {
    aplicandoDaNuvem = true
    try { useStore.getState().limparDadosLocais() } finally { aplicandoDaNuvem = false }
  }
  if (guardado !== marcador) gravarMarcador(marcador)
  usePerfil.getState().definir(p)
}

/** Pergunta ao banco qual é o perfil da conta. Sem resposta (offline),
 *  continua com o perfil que o aparelho já tinha. */
export async function conferirPerfil() {
  try {
    const p = await descobrirPerfil()
    if (p) await aplicarPerfil(p)
  } catch (err) {
    console.warn('[perfil] não deu pra conferir o perfil agora', err)
  }
}

function perfilAtual(): PerfilAcesso {
  const s = usePerfil.getState()
  return { papel: s.papel, donoId: s.donoId, escolas: s.escolas, nome: s.nome, userId: s.userId }
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let unsubscribeStore: (() => void) | null = null
let sincronizando = false
let logadoAtual = false
// CORREÇÃO (30/10/2026 — junto com o conserto do pushAll em lote): sem isso,
// toda vez que `mesclarDaNuvem` trazia algo novo da nuvem (inclusive durante
// o PRÓPRIO puxarEMesclar() chamado no início do executarPush), o
// `useStore.subscribe` disparava de novo e chamava agendarPush() — que
// sobrescrevia o status de volta pra "pendente" (mostrando "Salvando..." no
// app) bem no meio de um envio que já estava rolando. Isso fazia o indicador
// parecer travado em "Salvando..." pro resto da sincronização, mesmo com o
// envio de verdade em andamento por trás. Agora, enquanto uma mesclagem vinda
// da nuvem está sendo aplicada, mudanças de estado não reagendam um novo
// envio.
let aplicandoDaNuvem = false

async function puxarEMesclar() {
  try {
    const perfil = perfilAtual()
    if (perfil.papel === 'AGUARDANDO') return
    const dados = await pullAll(perfil.papel === 'ESTAGIARIO' ? perfil.donoId : undefined)
    if (dados) {
      aplicandoDaNuvem = true
      try {
        useStore.getState().mesclarDaNuvem(dados)
      } finally {
        aplicandoDaNuvem = false
      }
    }
  } catch (err) {
    console.warn('[sync] falha ao puxar da nuvem', err)
  }
}

async function executarPush() {
  if (sincronizando) return
  sincronizando = true
  useSyncStatus.getState().setStatus('sincronizando')
  try {
    // CORREÇÃO (pedido 30/10/2026, junto com o conserto do `mesclarPorId` em
    // store.ts): antes de empurrar, puxa e mescla o que tiver de mais novo na
    // nuvem primeiro. Sem isso, um aparelho que ficou um tempo sem abrir o
    // app podia empurrar de volta uma cópia ANTIGA de um registro que outro
    // aparelho já tinha atualizado na nuvem nesse meio tempo — já que o push
    // sempre manda o estado local inteiro, não só o que mudou agora. Puxando
    // primeiro, o que é enviado já é a versão mais atual conhecida (local +
    // nuvem mesclados), nunca uma versão desatualizada por cima de uma mais
    // nova.
    await puxarEMesclar()
    const s = useStore.getState()
    const perfil = perfilAtual()
    if (perfil.papel === 'AGUARDANDO') { useSyncStatus.getState().setStatus('sincronizado'); return }
    const estagiario = perfil.papel === 'ESTAGIARIO' && perfil.donoId ? { donoId: perfil.donoId } : undefined
    if (perfil.papel === 'ESTAGIARIO' && !estagiario) return
    // Estagiário: só turmas/partidas/jogos/inventário das escolas liberadas.
    const turmasLiberadas = estagiario ? s.turmas.filter((t) => perfil.escolas.includes(t.escolaId)) : s.turmas
    const idsTurmas = new Set(turmasLiberadas.map((t) => t.id))
    await pushAll({
      escolas: s.escolas, turmas: s.turmas, atletas: s.atletas, adversarios: s.adversarios,
      campeonatos: s.campeonatos, partidas: s.partidas, jogosAgendados: s.jogosAgendados, avaliacoes: s.avaliacoes,
      sessoesTreino: s.sessoesTreino, bibliotecaExercicios: s.bibliotecaExercicios, chamadas: s.chamadas ?? [], inventario: s.inventario ?? [],
      ...(estagiario ? {
        turmas: turmasLiberadas,
        partidas: s.partidas.filter((p) => idsTurmas.has(p.turmaId)),
        jogosAgendados: s.jogosAgendados.filter((j) => idsTurmas.has(j.turmaId)),
        inventario: inventarioDoEstagiario(s.inventario ?? [], perfil.escolas),
      } : {}),
    }, estagiario)
    // Envio confirmado: as partidas enviadas deixam de ser "pendentes" (a
    // partir daqui a nuvem pode atualizá-las de novo). Se o envio falhou, o
    // pushAll lança erro e elas continuam protegidas (21/11/2026).
    aplicandoDaNuvem = true
    try { useStore.getState().marcarPartidasEnviadas(s.partidas) } finally { aplicandoDaNuvem = false }
    useSyncStatus.getState().setStatus('sincronizado')
  } catch (err) {
    console.warn('[sync] falha ao empurrar pra nuvem', err)
    // Offline ou erro de rede: não é um problema permanente — o próximo ciclo
    // (nova mudança local, ou o polling de 25s) tenta de novo sozinho. Marca
    // "offline" quando o navegador já sabe que não tem internet (mais claro
    // pro usuário do que um "erro" genérico), senão "erro".
    useSyncStatus.getState().setStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'erro')
  } finally {
    sincronizando = false
  }
}

function agendarPush() {
  useSyncStatus.getState().setStatus('pendente')
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void executarPush()
  }, 3000)
}

async function sairDoPerfilEstagiario() {
  // Saiu da conta: se era estagiário, apaga do aparelho os dados da escola.
  // Guarda de quem era o perfil — a próxima conta que entrar é conferida no
  // banco antes de ver qualquer coisa.
  const ultimo = { ...PERFIL_DONO, userId: usePerfil.getState().userId }
  if (lerMarcador().startsWith('estagiario')) await aplicarPerfil(ultimo)
  else { definirTravaEstagiario(false); usePerfil.getState().definir(ultimo) }
}

function pararSync() {
  void sairDoPerfilEstagiario()
  if (unsubscribeStore) { unsubscribeStore(); unsubscribeStore = null }
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
  if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null }
  useSyncStatus.getState().setStatus('desligado')
}

async function iniciarSync() {
  await conferirPerfil()
  await puxarEMesclar()
  useSyncStatus.getState().setStatus('sincronizado')
  unsubscribeStore = useStore.subscribe(() => { if (!aplicandoDaNuvem) agendarPush() })
  // A cada ciclo também confere o perfil: se o treinador tirar o acesso ou
  // mudar as escolas liberadas, o aparelho do estagiário acompanha.
  pollTimer = setInterval(async () => { await conferirPerfil(); await puxarEMesclar() }, 25000)

  // Dispara o envio de verdade (não só cancela o timer) quando o app vai pra
  // segundo plano ou a aba fecha — assim a última marcação do scout não fica
  // esperando a próxima mudança pra sair do aparelho.
  const flush = () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer)
      debounceTimer = null
      void executarPush()
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush() })
  window.addEventListener('pagehide', flush)
  window.addEventListener('online', () => { void executarPush() })
  window.addEventListener('offline', () => { useSyncStatus.getState().setStatus('offline') })
}

/** Antes de sair da conta (18/12/2026): manda pra nuvem o que ainda não
 *  subiu, pra nada se perder se outra conta entrar depois neste aparelho.
 *  Devolve false se não deu (sem internet) e ainda havia algo pendente. */
export async function enviarAntesDeSair(limiteMs = 10000): Promise<boolean> {
  if (!logadoAtual || usePerfil.getState().papel === 'AGUARDANDO') return true
  const havia = !!debounceTimer || useSyncStatus.getState().status !== 'sincronizado'
  if (!havia) return true
  if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null }
  await Promise.race([executarPush(), new Promise((ok) => setTimeout(ok, limiteMs))])
  return useSyncStatus.getState().status === 'sincronizado'
}

export function initSyncManager() {
  // Abre já com a trava do perfil guardado (vale também sem internet).
  definirTravaEstagiario(usePerfil.getState().papel !== 'DONO')
  useAuthStore.getState().init()
  useAuthStore.subscribe((state) => {
    const logado = !!state.user
    if (logado && !logadoAtual) {
      logadoAtual = true
      iniciarSync()
    } else if (!logado && logadoAtual) {
      logadoAtual = false
      pararSync()
    }
  })
  // Caso já exista sessão restaurada antes do primeiro subscribe disparar:
  setTimeout(() => {
    if (useAuthStore.getState().user && !logadoAtual) {
      logadoAtual = true
      iniciarSync()
    }
  }, 300)
}
