import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomNav from '../components/BottomNav'
import SocialLoader from '../components/SocialLoader'
import { nomeCurso, traduzirErroAcademia } from '../lib/academy'
import { supabase } from '../lib/supabase'

function formatarDataHora(dataIso) {
  if (!dataIso) return '-'

  return new Date(dataIso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function corStatusTroca(status) {
  if (status === 'approved') return 'ok'
  if (status === 'rejected') return 'erro'
  return 'pendente'
}

function textoStatusTroca(status) {
  if (status === 'approved') return 'Aprovada'
  if (status === 'rejected') return 'Recusada'
  return 'Pendente'
}

export default function Academy() {
  const [perfil, setPerfil] = useState(null)
  const [xpHistorico, setXpHistorico] = useState([])
  const [trocas, setTrocas] = useState([])
  const [unidade, setUnidade] = useState('U1')
  const [materia, setMateria] = useState('')
  const [xpTroca, setXpTroca] = useState(20)
  const [carregando, setCarregando] = useState(true)
  const [processandoTroca, setProcessandoTroca] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')

  const navigate = useNavigate()

  useEffect(() => {
    iniciar()
  }, [])

  async function iniciar() {
    try {
      setCarregando(true)
      setErro('')

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/auth')
        return
      }

      const { data: perfilData, error: perfilError } = await supabase
        .from('profiles')
        .select('id, nome, username, xp_total, level, course_area')
        .eq('account_id', user.id)
        .single()

      if (perfilError) throw perfilError

      setPerfil(perfilData)
      await carregarPainel(perfilData.id)
    } catch (error) {
      setErro(traduzirErroAcademia(error, 'Nao foi possivel carregar a Academia agora.'))
    } finally {
      setCarregando(false)
    }
  }

  async function carregarPainel(profileId) {
    const [historicoResp, trocasResp] = await Promise.all([
      supabase
        .from('xp_ledger')
        .select('id, delta_xp, reason, source_type, created_at')
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('unit_grade_redemptions')
        .select('id, unit_code, subject_name, xp_spent, grade_points, status, created_at')
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false })
        .limit(30),
    ])

    if (historicoResp.error) throw historicoResp.error
    if (trocasResp.error) throw trocasResp.error

    setXpHistorico(historicoResp.data || [])
    setTrocas(trocasResp.data || [])
  }

  async function solicitarTroca(event) {
    event.preventDefault()

    if (!perfil || processandoTroca) return

    const unidadeLimpa = unidade.trim()
    const materiaLimpa = materia.trim()
    const xp = Number(xpTroca)

    setErro('')
    setSucesso('')

    if (!unidadeLimpa) {
      setErro('Informe a unidade para trocar XP.')
      return
    }

    if (!materiaLimpa) {
      setErro('Informe a materia da troca.')
      return
    }

    if (!xp || xp < 20) {
      setErro('Use no minimo 20 XP por troca.')
      return
    }

    setProcessandoTroca(true)

    try {
      const { data, error } = await supabase.rpc('request_unit_redemption', {
        p_unit_code: unidadeLimpa,
        p_subject_name: materiaLimpa,
        p_xp_spent: xp,
      })

      if (error) throw error

      const resposta = Array.isArray(data) ? data[0] : data

      if (resposta?.xp_total !== undefined || resposta?.level !== undefined) {
        setPerfil((prev) =>
          prev
            ? {
                ...prev,
                xp_total: resposta?.xp_total ?? prev.xp_total,
                level: resposta?.level ?? prev.level,
              }
            : prev
        )
      }

      setSucesso('Troca enviada para avaliacao da unidade.')
      setMateria('')
      setXpTroca(20)
      await carregarPainel(perfil.id)
    } catch (error) {
      setErro(traduzirErroAcademia(error, 'Nao foi possivel solicitar a troca agora.'))
    } finally {
      setProcessandoTroca(false)
    }
  }

  if (carregando) {
    return <SocialLoader variant="profile" showBottomNav />
  }

  return (
    <div className="container">
      <div className="topbar academy-topbar">
        <button
          type="button"
          className="edit-back-btn"
          onClick={() => navigate('/perfil')}
        >
          Voltar
        </button>

        <h1>Academia</h1>

        <button
          type="button"
          className="edit-save-link"
          onClick={() => {
            if (perfil?.id) {
              carregarPainel(perfil.id)
            }
          }}
        >
          Atualizar
        </button>
      </div>

      <div className="page academy-page">
        {erro ? <div className="alert-box erro-box">{erro}</div> : null}
        {sucesso ? <div className="alert-box ok-box">{sucesso}</div> : null}

        <section className="academy-summary-card">
          <div>
            <p className="academy-kicker">Seu progresso</p>
            <h2>{perfil?.nome || 'Aluno'}</h2>
            <p className="academy-course">{nomeCurso(perfil?.course_area)}</p>
          </div>

          <div className="academy-points-grid">
            <div>
              <strong>{perfil?.level || 1}</strong>
              <span>Nivel</span>
            </div>
            <div>
              <strong>{perfil?.xp_total || 0}</strong>
              <span>XP</span>
            </div>
          </div>
        </section>

        <section className="academy-block">
          <h3>Trocar XP por pontos</h3>
          <p>Ao fim da unidade, solicite conversao de XP para pontuacao da materia.</p>

          <form className="academy-redeem-form" onSubmit={solicitarTroca}>
            <input
              className="edit-input"
              type="text"
              placeholder="Unidade (ex: U1)"
              value={unidade}
              onChange={(event) => setUnidade(event.target.value)}
            />

            <input
              className="edit-input"
              type="text"
              placeholder="Materia (ex: Matematica)"
              value={materia}
              onChange={(event) => setMateria(event.target.value)}
            />

            <input
              className="edit-input"
              type="number"
              min="20"
              step="10"
              value={xpTroca}
              onChange={(event) => setXpTroca(Number(event.target.value))}
            />

            <button className="btn edit-submit-btn" type="submit" disabled={processandoTroca}>
              {processandoTroca ? 'Enviando...' : 'Solicitar troca'}
            </button>
          </form>
        </section>

        <section className="academy-block">
          <div className="academy-block-head">
            <h3>Historico de XP</h3>
            <span>{xpHistorico.length} registros</span>
          </div>

          {xpHistorico.length === 0 ? (
            <div className="empty-state">
              <p>Nenhum ganho de XP ainda.</p>
            </div>
          ) : (
            <div className="academy-list">
              {xpHistorico.map((item) => (
                <div className="academy-list-row" key={item.id}>
                  <div>
                    <strong>{item.reason}</strong>
                    <small>{formatarDataHora(item.created_at)}</small>
                  </div>

                  <span className={`academy-xp-badge ${item.delta_xp >= 0 ? 'plus' : 'minus'}`}>
                    {item.delta_xp >= 0 ? '+' : ''}
                    {item.delta_xp} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="academy-block">
          <div className="academy-block-head">
            <h3>Trocas da unidade</h3>
            <span>{trocas.length} solicitacoes</span>
          </div>

          {trocas.length === 0 ? (
            <div className="empty-state">
              <p>Voce ainda nao solicitou troca de XP.</p>
            </div>
          ) : (
            <div className="academy-list">
              {trocas.map((troca) => (
                <div className="academy-list-row" key={troca.id}>
                  <div>
                    <strong>
                      {troca.subject_name} • {troca.unit_code}
                    </strong>
                    <small>{formatarDataHora(troca.created_at)}</small>
                  </div>

                  <div className="academy-redeem-meta">
                    <span>{troca.xp_spent} XP</span>
                    <span>{troca.grade_points} ponto(s)</span>
                    <span className={`academy-status ${corStatusTroca(troca.status)}`}>
                      {textoStatusTroca(troca.status)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <BottomNav />
    </div>
  )
}
