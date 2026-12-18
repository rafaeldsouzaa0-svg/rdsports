// Vários treinadores no mesmo app (pedido do Rafael, 18/12/2026): conta de
// treinador entra direto, e o aparelho nunca mostra os dados de uma conta
// pra outra conta que entrar nele.
import assert from 'node:assert'
import { papelDaConta, marcadorDoPerfil, precisaLimparAparelho, PERFIL_DONO } from '../src/estagiario.ts'

let ok = 0
const check = (d, c) => { assert.ok(c, d); ok++; console.log('ok -', d) }

// --- Papel da conta ---
check('Conta com escolas próprias (o Rafael) = treinador', papelDaConta({ temEscolasProprias: true, liberadaComoEstagiario: false }) === 'DONO')
check('Conta nova que escolheu "Treinador" = treinador, mesmo sem escolas', papelDaConta({ temEscolasProprias: false, liberadaComoEstagiario: false, tipoEscolhido: 'TREINADOR' }) === 'DONO')
check('Conta nova que escolheu "Estagiário" = aguardando aceite', papelDaConta({ temEscolasProprias: false, liberadaComoEstagiario: false, tipoEscolhido: 'ESTAGIARIO' }) === 'AGUARDANDO')
check('Conta antiga sem escolha = aguardando (como era antes)', papelDaConta({ temEscolasProprias: false, liberadaComoEstagiario: false }) === 'AGUARDANDO')
check('Estagiário já liberado = estagiário', papelDaConta({ temEscolasProprias: false, liberadaComoEstagiario: true, tipoEscolhido: 'ESTAGIARIO' }) === 'ESTAGIARIO')
check('Treinador com escolas nunca vira estagiário', papelDaConta({ temEscolasProprias: true, liberadaComoEstagiario: true }) === 'DONO')

// --- Marca de quem são os dados do aparelho ---
const rafael = { ...PERFIL_DONO, userId: 'u-rafael' }
const outro = { ...PERFIL_DONO, userId: 'u-outro' }
const estag = { papel: 'ESTAGIARIO', donoId: 'u-rafael', escolas: ['e2', 'e1'], userId: 'u-estag' }
check('Marca do treinador inclui a conta', marcadorDoPerfil(rafael) === 'dono:u-rafael' && marcadorDoPerfil(outro) !== marcadorDoPerfil(rafael))
check('Marca do estagiário inclui conta, treinador e escolas (em ordem)', marcadorDoPerfil(estag) === 'estagiario:u-estag:u-rafael:e1,e2')

// --- Quando limpar a cópia do aparelho ---
check('Mesma conta de novo: não limpa', !precisaLimparAparelho('dono:u-rafael', 'dono:u-rafael', 'u-rafael', 'u-rafael'))
check('OUTRO treinador entra no aparelho do Rafael: limpa', precisaLimparAparelho('dono:u-rafael', 'dono:u-outro', 'u-rafael', 'u-outro'))
check('Aparelho do Rafael de antes desta versão (marca "dono"), ele mesmo entra: NÃO limpa', !precisaLimparAparelho('dono', 'dono:u-rafael', 'u-rafael', 'u-rafael'))
check('Aparelho antigo sem conta guardada (marca "dono"): não limpa', !precisaLimparAparelho('dono', 'dono:u-rafael', undefined, 'u-rafael'))
check('Aparelho antigo do Rafael, OUTRO treinador entra: limpa', precisaLimparAparelho('dono', 'dono:u-outro', 'u-rafael', 'u-outro'))
check('Estagiário sai e o treinador entra no mesmo aparelho: limpa', precisaLimparAparelho(marcadorDoPerfil(estag), 'dono:u-rafael', 'u-estag', 'u-rafael'))
check('Treinador mudou as escolas liberadas do estagiário: limpa', precisaLimparAparelho(marcadorDoPerfil(estag), marcadorDoPerfil({ ...estag, escolas: ['e1'] }), 'u-estag', 'u-estag'))

console.log(`\n${ok} verificações passaram.`)
