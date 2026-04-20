import { Fragment, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import BottomNav from '../components/BottomNav'
import SocialLoader from '../components/SocialLoader'
import {
  buscarConversaDireta,
  dispararAtualizacaoChat,
  garantirConversaDireta,
  marcarMensagensComoLidas,
  ordenarIdsPerfil,
  traduzirErroChat,
} from '../lib/chat'
import { traduzirErroAcademia } from '../lib/academy'
import { supabase } from '../lib/supabase'

function IconeVoltar() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  )
}

function IconeEnviar() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 2L11 13" />
      <path d="M22 2L15 22L11 13L2 9L22 2Z" />
    </svg>
  )
}

function IconeMidia() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  )
}

function formatarHoraMensagem(dataIso) {
  return new Date(dataIso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatarSeparadorDia(dataIso) {
  return new Date(dataIso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  })
}

function mesmaData(dataA, dataB) {
  return new Date(dataA).toDateString() === new Date(dataB).toDateString()
}

function dataDesafioAtual() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bahia',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const ano = partes.find((item) => item.type === 'year')?.value
  const mes = partes.find((item) => item.type === 'month')?.value
  const dia = partes.find((item) => item.type === 'day')?.value

  return `${ano}-${mes}-${dia}`
}

function getInicial(nome) {
  return nome?.charAt(0)?.toUpperCase() || 'U'
}

function mapearMensagem(mensagem, meuPerfil, outroPerfil) {
  return {
    ...mensagem,
    sender: mensagem.sender_profile_id === meuPerfil.id ? meuPerfil : outroPerfil,
  }
}

function placeholderPorMidia(mediaKind) {
  if (mediaKind === 'video') return '[Video]'
  if (mediaKind === 'image') return '[Foto]'
  return ''
}

function deveOcultarTextoMensagem(mensagem) {
  if (!mensagem?.media_url) return false

  const texto = (mensagem.content || '').trim().toLowerCase()
  return texto === '[foto]' || texto === '[video]' || texto.length === 0
}

function textoEscopoDesafio(scope) {
  return scope === 'course' ? 'Desafio do curso' : 'Desafio da base central'
}

function normalizarQuestoesQuiz(questions) {
  if (!Array.isArray(questions)) return []

  return questions
    .map((question, index) => {
      if (!question?.id || !question?.prompt || !Array.isArray(question?.options)) {
        return null
      }

      const options = question.options
        .map((option) => {
          if (!option?.id || !option?.text) return null
          return {
            id: String(option.id).toUpperCase(),
            text: String(option.text),
          }
        })
        .filter(Boolean)

      if (options.length < 2) return null

      return {
        id: String(question.id),
        prompt: String(question.prompt),
        subject: question.subject ? String(question.subject) : '',
        difficulty: Number(question.difficulty || 1),
        order: Number(question.order || index + 1),
        options,
      }
    })
    .filter(Boolean)
}

function estadoAnimacaoPet(petDiario) {
  if (!petDiario?.has_pair) return 'idle'
  if (petDiario.duo_completed) return 'happy'
  if (petDiario.completed_by_me) return 'waiting'
  if ((petDiario.completed_total || 0) > 0) return 'active'
  return 'idle'
}

function conversaPertenceAoPar(conversa, profileIdA, profileIdB) {
  if (!conversa || !profileIdA || !profileIdB) return false

  return (
    (conversa.profile_one_id === profileIdA && conversa.profile_two_id === profileIdB) ||
    (conversa.profile_one_id === profileIdB && conversa.profile_two_id === profileIdA)
  )
}

function montarMensagemErroChat(error, fallback) {
  const mensagemBase = traduzirErroChat(error, fallback)
  const detalhe = error?.message || error?.details || ''

  if (!detalhe) return mensagemBase

  if (mensagemBase.includes(detalhe)) return mensagemBase

  return `${mensagemBase} (${detalhe})`
}

function montarMensagemErroAcademia(error, fallback) {
  const mensagemBase = traduzirErroAcademia(error, fallback)
  const detalhe = error?.message || error?.details || ''

  if (!detalhe) return mensagemBase
  if (mensagemBase.includes(detalhe)) return mensagemBase

  return `${mensagemBase} (${detalhe})`
}

export default function ChatRoom() {
  const { username } = useParams()

  const [meuPerfil, setMeuPerfil] = useState(null)
  const [destinatario, setDestinatario] = useState(null)
  const [conversa, setConversa] = useState(null)
  const [mensagens, setMensagens] = useState([])
  const [texto, setTexto] = useState('')
  const [arquivoMidia, setArquivoMidia] = useState(null)
  const [previewMidia, setPreviewMidia] = useState('')
  const [petDiario, setPetDiario] = useState(null)
  const [nomePetConvite, setNomePetConvite] = useState('Nexinho')
  const [quizAberto, setQuizAberto] = useState(false)
  const [quizCarregando, setQuizCarregando] = useState(false)
  const [quizSubmetendo, setQuizSubmetendo] = useState(false)
  const [quizErro, setQuizErro] = useState('')
  const [quizResultado, setQuizResultado] = useState(null)
  const [quizDados, setQuizDados] = useState(null)
  const [quizRespostas, setQuizRespostas] = useState({})
  const [seguimentoMutuo, setSeguimentoMutuo] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [carregandoPet, setCarregandoPet] = useState(false)
  const [concluindoPet, setConcluindoPet] = useState(false)
  const [enviandoConvitePet, setEnviandoConvitePet] = useState(false)
  const [respondendoConvitePet, setRespondendoConvitePet] = useState(false)
  const [digitandoOutro, setDigitandoOutro] = useState(false)
  const [erro, setErro] = useState('')

  const navigate = useNavigate()
  const fimListaRef = useRef(null)
  const pairChannelRef = useRef(null)
  const limparDigitandoOutroTimeoutRef = useRef(null)
  const pararDigitacaoLocalTimeoutRef = useRef(null)
  const ultimoPingDigitandoRef = useRef(0)
  const digitandoLocalAtivoRef = useRef(false)
  const inputMidiaRef = useRef(null)

  useEffect(() => {
    iniciar()
  }, [username])

  useEffect(() => {
    fimListaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [mensagens.length])

  useEffect(() => {
    return () => {
      if (previewMidia && previewMidia.startsWith('blob:')) {
        URL.revokeObjectURL(previewMidia)
      }
    }
  }, [previewMidia])

  function esconderDigitandoOutro() {
    setDigitandoOutro(false)

    if (limparDigitandoOutroTimeoutRef.current) {
      window.clearTimeout(limparDigitandoOutroTimeoutRef.current)
      limparDigitandoOutroTimeoutRef.current = null
    }
  }

  async function enviarEventoDigitando(ativo) {
    const canalPar = pairChannelRef.current

    if (!canalPar || !meuPerfil || !destinatario) return

    digitandoLocalAtivoRef.current = ativo

    try {
      await canalPar.send({
        type: 'broadcast',
        event: 'typing',
        payload: {
          from_profile_id: meuPerfil.id,
          to_profile_id: destinatario.id,
          active: ativo,
        },
      })
    } catch {}
  }

  function controlarDigitacao(valor) {
    if (!meuPerfil || !destinatario) return

    const temConteudo = valor.trim().length > 0

    if (!temConteudo) {
      if (pararDigitacaoLocalTimeoutRef.current) {
        window.clearTimeout(pararDigitacaoLocalTimeoutRef.current)
        pararDigitacaoLocalTimeoutRef.current = null
      }

      void enviarEventoDigitando(false)
      return
    }

    const agora = Date.now()

    if (!digitandoLocalAtivoRef.current || agora - ultimoPingDigitandoRef.current > 900) {
      ultimoPingDigitandoRef.current = agora
      void enviarEventoDigitando(true)
    }

    if (pararDigitacaoLocalTimeoutRef.current) {
      window.clearTimeout(pararDigitacaoLocalTimeoutRef.current)
    }

    pararDigitacaoLocalTimeoutRef.current = window.setTimeout(() => {
      void enviarEventoDigitando(false)
    }, 1600)
  }

  function limparMidiaSelecionada() {
    if (previewMidia && previewMidia.startsWith('blob:')) {
      URL.revokeObjectURL(previewMidia)
    }

    setArquivoMidia(null)
    setPreviewMidia('')

    if (inputMidiaRef.current) {
      inputMidiaRef.current.value = ''
    }
  }

  function selecionarMidia(event) {
    const arquivo = event.target.files?.[0]
    if (!arquivo) return

    const tipoValido =
      arquivo.type.startsWith('image/') || arquivo.type.startsWith('video/')

    if (!tipoValido) {
      setErro('Envie apenas imagem ou video no chat.')
      return
    }

    setErro('')

    if (previewMidia && previewMidia.startsWith('blob:')) {
      URL.revokeObjectURL(previewMidia)
    }

    setArquivoMidia(arquivo)
    setPreviewMidia(URL.createObjectURL(arquivo))
  }

  function limparEstadoQuiz() {
    setQuizCarregando(false)
    setQuizSubmetendo(false)
    setQuizErro('')
    setQuizResultado(null)
    setQuizDados(null)
    setQuizRespostas({})
  }

  function fecharQuiz() {
    if (quizSubmetendo) return
    setQuizAberto(false)
    limparEstadoQuiz()
  }

  function selecionarRespostaQuiz(questionId, optionId) {
    setQuizRespostas((anterior) => ({
      ...anterior,
      [questionId]: optionId,
    }))
  }

  async function uploadMidiaChat(file) {
    if (!file || !meuPerfil) return null

    const mediaKind = file.type.startsWith('video/') ? 'video' : 'image'
    const extensao =
      file.name.split('.').pop() || (mediaKind === 'video' ? 'mp4' : 'jpg')
    const nomeArquivo = `chat/${meuPerfil.id}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${extensao}`

    const { error: uploadError } = await supabase.storage
      .from('stories')
      .upload(nomeArquivo, file, { upsert: false })

    if (uploadError) throw uploadError

    const { data } = supabase.storage.from('stories').getPublicUrl(nomeArquivo)

    return {
      mediaUrl: data.publicUrl,
      mediaKind,
    }
  }

  async function verificarSeguimentoMutuo(profileIdA, profileIdB) {
    if (!profileIdA || !profileIdB) {
      setSeguimentoMutuo(null)
      return
    }

    try {
      const [segueA, segueB] = await Promise.all([
        supabase
          .from('follows')
          .select('id')
          .eq('follower_profile_id', profileIdA)
          .eq('following_profile_id', profileIdB)
          .limit(1)
          .maybeSingle(),
        supabase
          .from('follows')
          .select('id')
          .eq('follower_profile_id', profileIdB)
          .eq('following_profile_id', profileIdA)
          .limit(1)
          .maybeSingle(),
      ])

      if (segueA.error) throw segueA.error
      if (segueB.error) throw segueB.error

      setSeguimentoMutuo(Boolean(segueA.data && segueB.data))
    } catch {
      setSeguimentoMutuo(null)
    }
  }

  async function carregarPetDoDia(conversationId, { silencioso = false } = {}) {
    if (!conversationId) return

    if (!silencioso) {
      setCarregandoPet(true)
    }

    try {
      const hojeLocal = dataDesafioAtual()
      const { data, error } = await supabase.rpc('academy_get_pet_state', {
        p_conversation_id: conversationId,
        p_challenge_date: hojeLocal,
      })

      if (error) throw error

      const resumo = Array.isArray(data) ? data[0] : data
      setPetDiario(resumo || null)

      if (resumo?.pet_name) {
        setNomePetConvite(resumo.pet_name)
      }
    } catch (error) {
      setErro(
        montarMensagemErroAcademia(error, 'Nao foi possivel carregar o painel do pet em dupla.')
      )
    } finally {
      if (!silencioso) {
        setCarregandoPet(false)
      }
    }
  }

  async function enviarConvitePet() {
    if (enviandoConvitePet || !meuPerfil || !destinatario) return

    if (seguimentoMutuo === false) {
      setErro('Para criar pet em dupla, os dois perfis precisam se seguir.')
      return
    }

    const nomeLimpo = nomePetConvite.trim() || 'Nexinho'

    setErro('')
    setEnviandoConvitePet(true)

    try {
      let conversaAtiva = conversa

      if (!conversaAtiva) {
        conversaAtiva = await garantirConversaDireta(meuPerfil.id, destinatario.id)
        setConversa(conversaAtiva)
      }

      const { error } = await supabase.rpc('academy_send_pet_invite', {
        p_conversation_id: conversaAtiva.id,
        p_pet_name: nomeLimpo,
      })

      if (error) throw error

      await registrarMensagemSistemaPet(
        conversaAtiva.id,
        `[Sistema] Convite de pet enviado: ${nomeLimpo}.`
      )
      await carregarPetDoDia(conversaAtiva.id, { silencioso: true })
    } catch (error) {
      setErro(montarMensagemErroAcademia(error, 'Nao foi possivel enviar o convite do pet agora.'))
    } finally {
      setEnviandoConvitePet(false)
    }
  }

  async function responderConvitePet(aceitar) {
    if (!petDiario?.invitation_id || respondendoConvitePet) return

    setErro('')
    setRespondendoConvitePet(true)

    try {
      const { data, error } = await supabase.rpc('academy_respond_pet_invite', {
        p_invitation_id: petDiario.invitation_id,
        p_accept: Boolean(aceitar),
      })

      if (error) throw error

      if (conversa?.id) {
        await registrarMensagemSistemaPet(
          conversa.id,
          aceitar
            ? `[Sistema] Convite de pet aceito. ${petDiario?.pet_name || 'Nexinho'} nasceu.`
            : '[Sistema] Convite de pet recusado.'
        )
      }

      if (aceitar) {
        const resposta = Array.isArray(data) ? data[0] : data
        if (resposta?.pet_pair_id) {
          setPetDiario((anterior) => ({
            ...(anterior || {}),
            has_pair: true,
            pet_pair_id: resposta.pet_pair_id,
          }))
        }
      }

      if (conversa?.id) {
        await carregarPetDoDia(conversa.id, { silencioso: true })
      }
    } catch (error) {
      setErro(montarMensagemErroAcademia(error, 'Nao foi possivel responder o convite agora.'))
    } finally {
      setRespondendoConvitePet(false)
    }
  }

  async function abrirQuizDesafioPet() {
    if (!conversa?.id || quizCarregando || quizSubmetendo || !petDiario?.has_pair) return
    if (petDiario?.completed_by_me) return

    setErro('')
    setQuizAberto(true)
    setQuizCarregando(true)
    setQuizErro('')
    setQuizResultado(null)
    setQuizDados(null)
    setQuizRespostas({})

    try {
      const hojeIso = dataDesafioAtual()

      let resultado = await supabase.rpc('academy_get_pet_daily_quiz', {
        p_conversation_id: conversa.id,
        p_challenge_date: hojeIso,
      })

      if (resultado.error) {
        const mensagem = `${resultado.error?.message || ''} ${resultado.error?.details || ''}`.toLowerCase()
        const erroAssinatura =
          resultado.error?.code === 'PGRST202' ||
          mensagem.includes('could not find the function')

        if (erroAssinatura) {
          resultado = await supabase.rpc('academy_get_pet_daily_quiz', {
            p_conversation_id: conversa.id,
          })
        }
      }

      if (resultado.error) throw resultado.error

      const payload = Array.isArray(resultado.data) ? resultado.data[0] : resultado.data
      const questoes = normalizarQuestoesQuiz(payload?.questions)

      if (!payload?.attempt_id || questoes.length === 0) {
        throw new Error('Nao foi possivel montar o quiz agora.')
      }

      setQuizDados({
        attemptId: payload.attempt_id,
        taskId: payload.task_id || null,
        subjectName: payload.subject_name || 'Desafio',
        totalQuestions: Number(payload.total_questions || questoes.length),
        passScorePercent: Number(payload.pass_score_percent || 70),
        questions: questoes,
      })
    } catch (error) {
      setQuizErro(
        montarMensagemErroAcademia(error, 'Nao foi possivel abrir o quiz do desafio agora.')
      )
    } finally {
      setQuizCarregando(false)
    }
  }

  async function enviarQuizDesafioPet() {
    if (!quizDados?.attemptId || quizSubmetendo || !conversa?.id) return

    const respostas = Object.entries(quizRespostas).map(([question_id, selected_option]) => ({
      question_id,
      selected_option,
    }))

    if (respostas.length !== quizDados.questions.length) {
      setQuizErro('Responda todas as perguntas antes de enviar.')
      return
    }

    setConcluindoPet(true)
    setQuizSubmetendo(true)
    setQuizErro('')
    setErro('')

    try {
      const { data, error } = await supabase.rpc('academy_submit_pet_daily_quiz', {
        p_attempt_id: quizDados.attemptId,
        p_answers: respostas,
      })

      if (error) throw error

      const payload = Array.isArray(data) ? data[0] : data
      setQuizResultado(payload || null)

      if (!payload?.passed) {
        setQuizErro(
          `Voce acertou ${payload?.correct_count || 0}/${payload?.total_questions || 0}. ` +
            'Precisa atingir a meta para concluir o desafio.'
        )
        return
      }

      await registrarMensagemSistemaPet(
        conversa.id,
        `[Quiz] ${petDiario?.activity_title || 'Desafio diario'}\nPontuacao: ${payload.correct_count}/${payload.total_questions}`
      )

      await carregarPetDoDia(conversa.id, { silencioso: true })
      fecharQuiz()
    } catch (error) {
      setQuizErro(montarMensagemErroAcademia(error, 'Nao foi possivel corrigir o quiz agora.'))
    } finally {
      setConcluindoPet(false)
      setQuizSubmetendo(false)
    }
  }

  useEffect(() => {
    if (!conversa?.id || !meuPerfil || !destinatario) return undefined

    const channel = supabase
      .channel(`chat-room-${conversa.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `conversation_id=eq.${conversa.id}`,
        },
        async (payload) => {
          const novaMensagem = mapearMensagem(payload.new, meuPerfil, destinatario)

          setMensagens((prev) =>
            prev.some((mensagem) => mensagem.id === novaMensagem.id)
              ? prev
              : [...prev, novaMensagem]
          )

          if (payload.new.sender_profile_id !== meuPerfil.id) {
            esconderDigitandoOutro()

            try {
              await marcarMensagensComoLidas(conversa.id, meuPerfil.id)
            } catch {}

            dispararAtualizacaoChat({ conversationId: conversa.id, type: 'read' })
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'chat_messages',
          filter: `conversation_id=eq.${conversa.id}`,
        },
        (payload) => {
          setMensagens((prev) =>
            prev.map((mensagem) =>
              mensagem.id === payload.new.id
                ? {
                    ...mensagem,
                    ...payload.new,
                    sender: mensagem.sender,
                  }
                : mensagem
            )
          )
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [conversa?.id, destinatario, meuPerfil])

  useEffect(() => {
    if (!meuPerfil || !destinatario) return undefined

    let ativo = true
    const [pairOneId, pairTwoId] = ordenarIdsPerfil(meuPerfil.id, destinatario.id)
    const pairKey = `${pairOneId}__${pairTwoId}`

    async function sincronizarConversaAtual({ marcarLidas = false } = {}) {
      try {
        const conversaAtual = await buscarConversaDireta(meuPerfil.id, destinatario.id)

        if (!ativo || !conversaAtual) return

        setConversa((anterior) => (anterior?.id === conversaAtual.id ? anterior : conversaAtual))
        await carregarMensagens(conversaAtual.id, meuPerfil, destinatario)

        if (marcarLidas) {
          await marcarMensagensComoLidas(conversaAtual.id, meuPerfil.id)
          dispararAtualizacaoChat({ conversationId: conversaAtual.id, type: 'read' })
        }
      } catch {}
    }

    const pairChannel = supabase
      .channel(`chat-pair-${pairKey}`, {
        config: {
          broadcast: { self: false },
        },
      })
      .on(
        'broadcast',
        {
          event: 'typing',
        },
        ({ payload }) => {
          if (payload?.from_profile_id !== destinatario.id) return

          if (payload?.active) {
            setDigitandoOutro(true)

            if (limparDigitandoOutroTimeoutRef.current) {
              window.clearTimeout(limparDigitandoOutroTimeoutRef.current)
            }

            limparDigitandoOutroTimeoutRef.current = window.setTimeout(() => {
              esconderDigitandoOutro()
            }, 2400)
            return
          }

          esconderDigitandoOutro()
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_conversations',
        },
        async (payload) => {
          const conversaEvento = payload.new?.id ? payload.new : payload.old

          if (conversaPertenceAoPar(conversaEvento, meuPerfil.id, destinatario.id)) {
            await sincronizarConversaAtual({ marcarLidas: true })
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
        },
        async () => {
          await sincronizarConversaAtual()
        }
      )
      .subscribe()

    pairChannelRef.current = pairChannel

    const intervalId = window.setInterval(() => {
      sincronizarConversaAtual()
    }, 3000)

    return () => {
      if (digitandoLocalAtivoRef.current) {
        void pairChannel.send({
          type: 'broadcast',
          event: 'typing',
          payload: {
            from_profile_id: meuPerfil.id,
            to_profile_id: destinatario.id,
            active: false,
          },
        })
      }

      ativo = false
      window.clearInterval(intervalId)
      esconderDigitandoOutro()

      if (pararDigitacaoLocalTimeoutRef.current) {
        window.clearTimeout(pararDigitacaoLocalTimeoutRef.current)
        pararDigitacaoLocalTimeoutRef.current = null
      }

      digitandoLocalAtivoRef.current = false
      pairChannelRef.current = null
      supabase.removeChannel(pairChannel)
    }
  }, [destinatario, meuPerfil])

  useEffect(() => {
    if (!conversa?.id) return undefined

    void carregarPetDoDia(conversa.id, { silencioso: true })

    const intervalId = window.setInterval(() => {
      void carregarPetDoDia(conversa.id, { silencioso: true })
    }, 4000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [conversa?.id])

  useEffect(() => {
    if (!meuPerfil?.id || !destinatario?.id) return undefined

    void verificarSeguimentoMutuo(meuPerfil.id, destinatario.id)

    const intervalId = window.setInterval(() => {
      void verificarSeguimentoMutuo(meuPerfil.id, destinatario.id)
    }, 12000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [meuPerfil?.id, destinatario?.id])

  async function iniciar() {
    try {
      setCarregando(true)
      setErro('')
      setTexto('')
      setPetDiario(null)
      setSeguimentoMutuo(null)
      setQuizAberto(false)
      limparEstadoQuiz()
      limparMidiaSelecionada()

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/auth')
        return
      }

      const { data: perfilData, error: perfilError } = await supabase
        .from('profiles')
        .select('id, nome, username, foto_url')
        .eq('account_id', user.id)
        .single()

      if (perfilError) throw perfilError

      const { data: destinatarioData, error: destinatarioError } = await supabase
        .from('profiles')
        .select('id, nome, username, foto_url')
        .eq('username', username)
        .single()

      if (destinatarioError) throw destinatarioError

      if (perfilData.id === destinatarioData.id) {
        navigate('/perfil')
        return
      }

      setMeuPerfil(perfilData)
      setDestinatario(destinatarioData)

      await verificarSeguimentoMutuo(perfilData.id, destinatarioData.id)

      let conversaExistente = await buscarConversaDireta(perfilData.id, destinatarioData.id)

      if (!conversaExistente) {
        conversaExistente = await garantirConversaDireta(perfilData.id, destinatarioData.id)
      }

      setConversa(conversaExistente)

      if (conversaExistente) {
        await carregarMensagens(conversaExistente.id, perfilData, destinatarioData)
        await marcarMensagensComoLidas(conversaExistente.id, perfilData.id)
        dispararAtualizacaoChat({ conversationId: conversaExistente.id, type: 'read' })
        await carregarPetDoDia(conversaExistente.id)
      }
    } catch (error) {
      setErro(traduzirErroChat(error, 'Nao foi possivel abrir este chat agora.'))
    } finally {
      setCarregando(false)
    }
  }

  async function carregarMensagens(conversationId, perfilAtual, destinatarioAtual) {
    const { data, error } = await supabase
      .from('chat_messages')
      .select(
        'id, conversation_id, sender_profile_id, content, media_url, media_kind, created_at, read_at'
      )
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })

    if (error) throw error

    setMensagens(
      (data || []).map((mensagem) =>
        mapearMensagem(mensagem, perfilAtual, destinatarioAtual)
      )
    )
  }

  async function registrarMensagemSistemaPet(conversationId, conteudo) {
    if (!conversationId || !meuPerfil || !conteudo?.trim()) return

    const { error } = await supabase.from('chat_messages').insert({
      conversation_id: conversationId,
      sender_profile_id: meuPerfil.id,
      content: conteudo.trim(),
    })

    if (error) {
      console.warn('Falha ao registrar mensagem do pet no chat:', error.message)
      return
    }

    dispararAtualizacaoChat({ conversationId, type: 'pet' })
  }

  async function enviarMensagem() {
    const conteudoDigitado = texto.trim()
    const temMidia = Boolean(arquivoMidia)

    if ((!conteudoDigitado && !temMidia) || !meuPerfil || !destinatario || enviando) return

    setErro('')
    setEnviando(true)

    try {
      let conversaAtiva = conversa
      let mediaPayload = null

      await enviarEventoDigitando(false)

      if (temMidia) {
        mediaPayload = await uploadMidiaChat(arquivoMidia)
      }

      if (!conversaAtiva) {
        conversaAtiva = await garantirConversaDireta(meuPerfil.id, destinatario.id)
        setConversa(conversaAtiva)
        await carregarPetDoDia(conversaAtiva.id, { silencioso: true })
      }

      const conteudoFinal =
        conteudoDigitado || placeholderPorMidia(mediaPayload?.mediaKind)

      const { data, error } = await supabase
        .from('chat_messages')
        .insert({
          conversation_id: conversaAtiva.id,
          sender_profile_id: meuPerfil.id,
          content: conteudoFinal,
          media_url: mediaPayload?.mediaUrl || null,
          media_kind: mediaPayload?.mediaKind || null,
        })
        .select(
          'id, conversation_id, sender_profile_id, content, media_url, media_kind, created_at, read_at'
        )
        .single()

      if (error) throw error

      const mensagemCriada = mapearMensagem(data, meuPerfil, destinatario)

      setMensagens((prev) =>
        prev.some((mensagem) => mensagem.id === mensagemCriada.id)
          ? prev
          : [...prev, mensagemCriada]
      )

      setTexto('')
      limparMidiaSelecionada()
      dispararAtualizacaoChat({ conversationId: conversaAtiva.id, type: 'sent' })

      const { error: notificacaoError } = await supabase.from('notifications').insert({
        receiver_profile_id: destinatario.id,
        actor_profile_id: meuPerfil.id,
        type: 'message',
      })

      if (notificacaoError) {
        console.warn('Falha ao criar notificacao de mensagem:', notificacaoError.message)
      }
    } catch (error) {
      setErro(montarMensagemErroChat(error, 'Nao foi possivel enviar a mensagem agora.'))
    } finally {
      setEnviando(false)
    }
  }

  if (carregando) {
    return <SocialLoader variant="feed" showBottomNav />
  }

  const petAnimacao = estadoAnimacaoPet(petDiario)
  const quizQuestoes = quizDados?.questions || []
  const quizRespondidas = quizQuestoes.filter((question) => quizRespostas[question.id]).length
  const quizTodasRespondidas =
    quizQuestoes.length > 0 && quizRespondidas === quizQuestoes.length
  const quizProgressoPercentual = quizQuestoes.length
    ? Math.round((quizRespondidas / quizQuestoes.length) * 100)
    : 0

  return (
    <div className="container chat-room-shell">
      <div className="topbar chat-room-topbar">
        <button type="button" className="chat-back-btn" onClick={() => navigate(-1)}>
          <IconeVoltar />
        </button>

        <button
          type="button"
          className="chat-room-profile-btn"
          onClick={() => navigate(`/usuario/${destinatario?.username}`)}
        >
          <div className="chat-avatar small">
            {destinatario?.foto_url ? (
              <img src={destinatario.foto_url} alt={destinatario.nome} />
            ) : (
              <span>{getInicial(destinatario?.nome)}</span>
            )}
          </div>

          <div className="chat-room-head-copy">
            <strong>{destinatario?.nome || 'Chat'}</strong>
            <span>@{destinatario?.username || username}</span>
            {digitandoOutro ? (
              <div className="chat-room-status typing">
                <span className="chat-room-status-dot" />
                <small>digitando...</small>
              </div>
            ) : null}
          </div>
        </button>
      </div>

      <div className="page chat-room-page">
        {erro ? <div className="alert-box erro-box">{erro}</div> : null}

        {destinatario ? (
          <section className="chat-pet-card">
            {petDiario?.has_pair ? (
              <>
                <div className="chat-pet-head">
                  <div>
                    <p className="chat-pet-kicker">Pet em dupla</p>
                    <h3>{petDiario?.pet_name || 'Nexinho'}</h3>
                  </div>

                  <div className="chat-pet-life">
                    <strong>{petDiario?.pet_life_days || 0}</strong>
                    <span>dias vivo</span>
                  </div>
                </div>

                <div className={`chat-pet-live-zone ${petAnimacao}`}>
                  <div className={`chat-pet-avatar ${petAnimacao}`} aria-hidden="true">
                    <span className="chat-pet-aura" />
                    <span className="chat-pet-tail" />
                    <span className="chat-pet-ear left" />
                    <span className="chat-pet-ear right" />
                    <span className="chat-pet-body" />
                    <span className="chat-pet-eye left" />
                    <span className="chat-pet-eye right" />
                    <span className="chat-pet-mouth" />
                    <span className="chat-pet-blush left" />
                    <span className="chat-pet-blush right" />
                    <span className="chat-pet-spark one" />
                    <span className="chat-pet-spark two" />
                  </div>

                  <p className="chat-pet-live-note">
                    {petDiario.duo_completed
                      ? 'Missao completa hoje. Pet feliz e com energia maxima.'
                      : petDiario.completed_by_me
                      ? 'Sua parte ja foi concluida. Seu colega pode concluir depois.'
                      : 'Pet aguardando a primeira conclusao de hoje.'}
                  </p>
                </div>

                <p className="chat-pet-scope">{textoEscopoDesafio(petDiario.challenge_scope)}</p>
                <p className="chat-pet-title">
                  {petDiario.activity_title || 'Desafio do dia em preparacao'}
                </p>
                {petDiario.activity_description ? (
                  <p className="chat-pet-description">{petDiario.activity_description}</p>
                ) : null}

                <div className="chat-pet-meta">
                  <span>XP so por marcos: 3, 10, 30, 60, 100 dias</span>
                  <span>Concluidos hoje: {petDiario.completed_total || 0}/2</span>
                  <span>
                    {petDiario.duo_completed
                      ? 'Dupla concluiu hoje'
                      : 'Seu colega pode concluir depois'}
                  </span>
                </div>

                {petDiario.milestone_awarded ? (
                  <p className="chat-pet-milestone">
                    Marco de {petDiario.milestone_days} dias: +10 XP para cada aluno
                  </p>
                ) : null}

                <button
                  type="button"
                  className={`chat-pet-action ${
                    petDiario.completed_by_me ? 'done' : ''
                  }`}
                  onClick={abrirQuizDesafioPet}
                  disabled={concluindoPet || Boolean(petDiario.completed_by_me)}
                >
                  {concluindoPet
                    ? 'Salvando...'
                    : petDiario.completed_by_me
                    ? 'Sua parte foi concluida hoje'
                    : 'Resolver desafio (quiz)'}
                </button>
              </>
            ) : petDiario?.pending_for_me ? (
              <div className="chat-pet-invite-box">
                <p className="chat-pet-title">
                  Convite de {petDiario.inviter_username || 'aluno'} para criar o pet{' '}
                  <strong>{petDiario.pet_name || 'Nexinho'}</strong>
                </p>
                <p className="chat-pet-description">
                  Aceitando, voces recebem um desafio por dia e mantem o pet vivo em dupla.
                </p>

                <div className="chat-pet-invite-actions">
                  <button
                    type="button"
                    className="chat-pet-action reject"
                    onClick={() => responderConvitePet(false)}
                    disabled={respondendoConvitePet}
                  >
                    Recusar
                  </button>
                  <button
                    type="button"
                    className="chat-pet-action"
                    onClick={() => responderConvitePet(true)}
                    disabled={respondendoConvitePet}
                  >
                    {respondendoConvitePet ? 'Processando...' : 'Aceitar convite'}
                  </button>
                </div>
              </div>
            ) : petDiario?.pending_is_mine ? (
              <div className="chat-pet-invite-box">
                <p className="chat-pet-title">
                  Convite enviado para {petDiario.invitee_username || 'seu colega'}
                </p>
                <p className="chat-pet-description">
                  Assim que ele aceitar, o pet nasce e o desafio diario aparece.
                </p>
              </div>
            ) : !conversa?.id ? (
              <div className="chat-pet-invite-box">
                <p className="chat-pet-title">Crie um pet em dupla para este chat</p>
                <p className="chat-pet-description">
                  {seguimentoMutuo === false
                    ? 'Para liberar o pet em dupla, voces precisam se seguir mutuamente.'
                    : 'Envie o convite para iniciar o pet em dupla com desafios diarios.'}
                </p>

                <div className="chat-pet-invite-compose">
                  <input
                    className="input chat-pet-name-input"
                    type="text"
                    maxLength={32}
                    value={nomePetConvite}
                    onChange={(event) => setNomePetConvite(event.target.value)}
                    placeholder="Nome do pet"
                  />
                  <button
                    type="button"
                    className="chat-pet-action"
                    onClick={enviarConvitePet}
                    disabled={enviandoConvitePet || seguimentoMutuo === false}
                  >
                    {seguimentoMutuo === false
                      ? 'Siga de volta para liberar'
                      : enviandoConvitePet
                      ? 'Enviando...'
                      : 'Enviar convite'}
                  </button>
                </div>
              </div>
            ) : petDiario ? (
              <div className="chat-pet-invite-box">
                <p className="chat-pet-title">Crie um pet em dupla para este chat</p>
                <p className="chat-pet-description">
                  {seguimentoMutuo === null
                    ? 'Nao consegui confirmar os follows agora, mas voce pode tentar enviar o convite.'
                    : seguimentoMutuo === false
                    ? 'Para liberar o pet em dupla, voces precisam se seguir mutuamente.'
                    : 'Um de voces envia convite e o outro aceita. Depois disso, o banco gera os desafios diarios automaticamente.'}
                </p>

                <div className="chat-pet-invite-compose">
                  <input
                    className="input chat-pet-name-input"
                    type="text"
                    maxLength={32}
                    value={nomePetConvite}
                    onChange={(event) => setNomePetConvite(event.target.value)}
                    placeholder="Nome do pet"
                  />
                  <button
                    type="button"
                    className="chat-pet-action"
                    onClick={enviarConvitePet}
                    disabled={enviandoConvitePet || seguimentoMutuo === false}
                  >
                    {seguimentoMutuo === null
                      ? 'Enviar convite'
                      : seguimentoMutuo === false
                      ? 'Siga de volta para liberar'
                      : enviandoConvitePet
                      ? 'Enviando...'
                      : 'Enviar convite'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="chat-pet-loading">
                {carregandoPet ? 'Carregando painel do pet...' : 'Preparando painel do pet...'}
              </p>
            )}
          </section>
        ) : null}

        {mensagens.length === 0 ? (
          <div className="empty-state chat-empty-state first-message">
            <h3>Conversa pronta</h3>
            <p>Envie a primeira mensagem para iniciar esse chat em tempo real.</p>
          </div>
        ) : (
          <div className="chat-thread">
            {mensagens.map((mensagem, index) => {
              const mensagemAnterior = mensagens[index - 1]
              const mostrarSeparador =
                !mensagemAnterior || !mesmaData(mensagem.created_at, mensagemAnterior.created_at)
              const ehMinha = mensagem.sender_profile_id === meuPerfil?.id

              return (
                <Fragment key={mensagem.id}>
                  {mostrarSeparador ? (
                    <div className="chat-day-separator">
                      <span>{formatarSeparadorDia(mensagem.created_at)}</span>
                    </div>
                  ) : null}

                  <div className={`chat-bubble-row ${ehMinha ? 'mine' : ''}`}>
                    {!ehMinha ? (
                      <div className="chat-thread-avatar" aria-hidden="true">
                        {destinatario?.foto_url ? (
                          <img src={destinatario.foto_url} alt="" />
                        ) : (
                          <span>{getInicial(destinatario?.nome)}</span>
                        )}
                      </div>
                    ) : null}

                    <div className={`chat-bubble-stack ${ehMinha ? 'mine' : ''}`}>
                      {!ehMinha ? (
                        <button
                          type="button"
                          className="chat-bubble-author chat-bubble-author-btn"
                          onClick={() =>
                            navigate(`/usuario/${destinatario?.username || username}`)
                          }
                        >
                          {destinatario?.nome || 'Perfil'}
                        </button>
                      ) : null}

                      <div className={`chat-bubble ${ehMinha ? 'mine' : ''}`}>
                        {mensagem.media_url ? (
                          <div className="chat-media-wrap">
                            {mensagem.media_kind === 'video' ? (
                              <video
                                className="chat-media"
                                src={mensagem.media_url}
                                controls
                                playsInline
                                preload="metadata"
                              />
                            ) : (
                              <img
                                className="chat-media"
                                src={mensagem.media_url}
                                alt="Midia enviada no chat"
                              />
                            )}
                          </div>
                        ) : null}

                        {!deveOcultarTextoMensagem(mensagem) ? (
                          <p>{mensagem.content}</p>
                        ) : null}
                        <div className="chat-bubble-meta">
                          <span>{formatarHoraMensagem(mensagem.created_at)}</span>
                          {ehMinha ? (
                            <span>{mensagem.read_at ? 'Visto' : 'Enviado'}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </Fragment>
              )
            })}

            {digitandoOutro ? (
              <div className="chat-bubble-row typing-row">
                <div className="chat-thread-avatar" aria-hidden="true">
                  {destinatario?.foto_url ? (
                    <img src={destinatario.foto_url} alt="" />
                  ) : (
                    <span>{getInicial(destinatario?.nome)}</span>
                  )}
                </div>

                <div className="chat-typing-card">
                  <span className="chat-typing-dot" />
                  <span className="chat-typing-dot" />
                  <span className="chat-typing-dot" />
                </div>
              </div>
            ) : null}

            <div ref={fimListaRef} />
          </div>
        )}
      </div>

      {quizAberto ? (
        <div className="chat-quiz-overlay" role="dialog" aria-modal="true">
          <div className="chat-quiz-modal">
            <div className="chat-quiz-head">
              <div>
                <p>Desafio em quiz</p>
                <h3>{petDiario?.activity_title || 'Quiz diario'}</h3>
              </div>

              <button
                type="button"
                className="chat-quiz-close"
                onClick={fecharQuiz}
                aria-label="Fechar quiz"
                disabled={quizSubmetendo}
              >
                x
              </button>
            </div>

            {quizCarregando ? (
              <p className="chat-quiz-loading">Montando perguntas...</p>
            ) : null}

            {quizErro ? <div className="alert-box erro-box">{quizErro}</div> : null}

            {!quizCarregando && quizDados ? (
              <div className="chat-quiz-body">
                <div className="chat-quiz-meta">
                  <span>{quizDados.subjectName}</span>
                  <span>
                    Meta: {quizDados.passScorePercent}% ({quizRespondidas}/
                    {quizDados.totalQuestions})
                  </span>
                </div>

                <div className="chat-quiz-progress-track">
                  <span
                    className="chat-quiz-progress-fill"
                    style={{ width: `${quizProgressoPercentual}%` }}
                  />
                </div>

                <div className="chat-quiz-list">
                  {quizDados.questions.map((question, index) => (
                    <section className="chat-quiz-card" key={question.id}>
                      <p className="chat-quiz-question">
                        {index + 1}. {question.prompt}
                      </p>

                      <div className="chat-quiz-options">
                        {question.options.map((option) => {
                          const selecionada = quizRespostas[question.id] === option.id

                          return (
                            <button
                              key={`${question.id}-${option.id}`}
                              type="button"
                              className={`chat-quiz-option ${selecionada ? 'selected' : ''}`}
                              onClick={() => selecionarRespostaQuiz(question.id, option.id)}
                              disabled={quizSubmetendo}
                            >
                              <span>{option.id}</span>
                              <strong>{option.text}</strong>
                            </button>
                          )
                        })}
                      </div>
                    </section>
                  ))}
                </div>

                {quizResultado ? (
                  <p className={`chat-quiz-score ${quizResultado.passed ? 'ok' : 'fail'}`}>
                    Resultado: {quizResultado.correct_count || 0}/
                    {quizResultado.total_questions || quizDados.totalQuestions}
                  </p>
                ) : null}

                <button
                  type="button"
                  className="chat-pet-action chat-quiz-submit"
                  onClick={enviarQuizDesafioPet}
                  disabled={!quizTodasRespondidas || quizSubmetendo}
                >
                  {quizSubmetendo ? 'Corrigindo quiz...' : 'Enviar respostas'}
                </button>

                {quizResultado && !quizResultado.passed ? (
                  <button
                    type="button"
                    className="chat-quiz-reload-btn"
                    onClick={abrirQuizDesafioPet}
                    disabled={quizCarregando || quizSubmetendo}
                  >
                    Gerar novo quiz
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="chat-composer-shell">
        {previewMidia ? (
          <div className="chat-media-preview-card">
            {arquivoMidia?.type?.startsWith('video/') ? (
              <video
                src={previewMidia}
                className="chat-media-preview"
                controls
                playsInline
              />
            ) : (
              <img
                src={previewMidia}
                alt="Preview da midia selecionada"
                className="chat-media-preview"
              />
            )}

            <button
              type="button"
              className="chat-media-preview-remove"
              onClick={limparMidiaSelecionada}
              aria-label="Remover midia"
            >
              x
            </button>
          </div>
        ) : null}

        <div className="chat-composer">
          <input
            ref={inputMidiaRef}
            type="file"
            accept="image/*,video/*"
            onChange={selecionarMidia}
            style={{ display: 'none' }}
          />

          <button
            type="button"
            className="btn chat-attach-btn"
            onClick={() => inputMidiaRef.current?.click()}
            aria-label="Enviar foto ou video"
          >
            <IconeMidia />
          </button>

          <input
            className="input chat-composer-input"
            type="text"
            placeholder={`Mensagem para ${destinatario?.nome || 'este perfil'}...`}
            value={texto}
            maxLength={500}
            onChange={(event) => {
              const valor = event.target.value
              setTexto(valor)
              controlarDigitacao(valor)
            }}
            onBlur={() => {
              void enviarEventoDigitando(false)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                enviarMensagem()
              }
            }}
          />

          <button
            type="button"
            className="btn chat-send-btn"
            onClick={enviarMensagem}
            disabled={(!texto.trim() && !arquivoMidia) || enviando}
            aria-label={enviando ? 'Enviando mensagem' : 'Enviar mensagem'}
          >
            <IconeEnviar />
          </button>
        </div>
      </div>

      <BottomNav />
    </div>
  )
}
