import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import SocialLoader from '../components/SocialLoader'
import { supabase } from '../lib/supabase'
import BottomNav from '../components/BottomNav'

export default function CreateStory() {
  const [perfil, setPerfil] = useState(null)
  const [arquivo, setArquivo] = useState(null)
  const [preview, setPreview] = useState('')
  const [caption, setCaption] = useState('')
  const [duracao, setDuracao] = useState(5)
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')

  const inputFileRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    carregarPerfil()
  }, [])

  async function carregarPerfil() {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/auth')
        return
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('account_id', user.id)
        .single()

      if (error) throw error
      setPerfil(data)
    } catch {
      setErro('Erro ao carregar perfil.')
    } finally {
      setCarregando(false)
    }
  }

  function escolherArquivo(e) {
    const file = e.target.files?.[0]
    if (!file) return

    setArquivo(file)
    setPreview(URL.createObjectURL(file))
  }

  async function publicarStory(e) {
    e.preventDefault()
    setErro('')
    setSucesso('')

    if (!arquivo) {
      setErro('Selecione uma imagem para o story.')
      return
    }

    if (!perfil) {
      setErro('Perfil não encontrado.')
      return
    }

    setEnviando(true)

    try {
      const extensao = arquivo.name.split('.').pop()
      const nomeArquivo = `${perfil.id}-${Date.now()}.${extensao}`

      const { error: uploadError } = await supabase.storage
        .from('stories')
        .upload(nomeArquivo, arquivo, {
          upsert: true,
        })

      if (uploadError) throw uploadError

      const { data: publicUrlData } = supabase.storage
        .from('stories')
        .getPublicUrl(nomeArquivo)

      const publicUrl = publicUrlData.publicUrl

      const { error: insertError } = await supabase
        .from('stories')
        .insert({
          profile_id: perfil.id,
          media_url: publicUrl,
          caption: caption.trim(),
          duration_seconds: duracao,
        })

      if (insertError) throw insertError

      setSucesso('Story publicado com sucesso!')
      setArquivo(null)
      setPreview('')
      setCaption('')
      setDuracao(5)

      setTimeout(() => {
        navigate('/')
      }, 1200)
    } catch {
      setErro('Erro ao postar story.')
    } finally {
      setEnviando(false)
    }
  }

  if (carregando) {
    return <SocialLoader variant="editor" showBottomNav />
  }

  return (
    <div className="container">
      <div className="topbar create-story-topbar">
        <button
          type="button"
          className="edit-back-btn"
          onClick={() => navigate('/perfil')}
        >
          Voltar
        </button>

        <h1>Novo story</h1>

        <button
          type="button"
          className="edit-save-link"
          onClick={publicarStory}
          disabled={enviando}
        >
          {enviando ? 'Postando...' : 'Publicar'}
        </button>
      </div>

      <div className="page">
        {erro && <div className="alert-box erro-box">{erro}</div>}

        {sucesso && (
          <div
            className="alert-box"
            style={{ background: '#0d2a1a', color: '#4cffb2' }}
          >
            {sucesso}
          </div>
        )}

        <div className="story-create-card">
          <div className="story-preview-area">
            {preview ? (
              <img src={preview} alt="Preview do story" className="story-editor-preview" />
            ) : (
              <button
                type="button"
                className="story-upload-placeholder"
                onClick={() => inputFileRef.current?.click()}
              >
                <span className="story-plus">+</span>
                <p>Escolher imagem da galeria</p>
              </button>
            )}

            <input
              ref={inputFileRef}
              type="file"
              accept="image/*"
              onChange={escolherArquivo}
              style={{ display: 'none' }}
            />
          </div>

          {preview && (
            <button
              type="button"
              className="change-photo-btn"
              onClick={() => inputFileRef.current?.click()}
            >
              Trocar imagem
            </button>
          )}

          <form onSubmit={publicarStory} className="story-create-form">
            <div className="edit-field">
              <label>Legenda</label>
              <textarea
                className="edit-input edit-textarea"
                placeholder="Escreva algo para o seu story..."
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={3}
              />
            </div>

            <div className="edit-field">
              <label>Duração do story</label>
              <select
                className="story-duration-select"
                value={duracao}
                onChange={(e) => setDuracao(Number(e.target.value))}
              >
                <option value={5}>5 segundos</option>
                <option value={10}>10 segundos</option>
                <option value={15}>15 segundos</option>
              </select>
            </div>

            <button className="btn edit-submit-btn" type="submit" disabled={enviando}>
              {enviando ? 'Publicando...' : 'Publicar story'}
            </button>
          </form>
        </div>
      </div>

      <BottomNav />
    </div>
  )
}
