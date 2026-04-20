import { useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  DEFAULT_INSTITUTION_ID,
  DEFAULT_INSTITUTION_NAME,
  normalizarMatricula,
} from '../lib/education'
import logo from '/logo.png'

function IconeOlhoAberto() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function IconeOlhoFechado() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.733 5.076A10.744 10.744 0 0 1 21.938 11.652a1 1 0 0 1 0 .696 10.75 10.75 0 0 1-4.274 5.168" />
      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
      <path d="M17.479 17.499A10.75 10.75 0 0 1 2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
      <path d="m2 2 20 20" />
    </svg>
  )
}

export default function Auth() {
  const [isLogin, setIsLogin] = useState(false)
  const [nome, setNome] = useState('')
  const [username, setUsername] = useState('')
  const [matricula, setMatricula] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')

  function validarNomeDeUsuario(valor) {
    if (valor.includes(' ')) {
      return 'Não é permitido usar espaço no nome de usuário.'
    }

    if (valor.length > 30) {
      return 'O nome de usuário pode ter no máximo 30 caracteres.'
    }

    if (valor.startsWith('.')) {
      return 'O nome de usuário não pode começar com "."'
    }

    if (valor.endsWith('.')) {
      return 'O nome de usuário não pode terminar com "."'
    }

    if (valor.includes('..')) {
      return 'Não é permitido usar ".." no nome de usuário.'
    }

    const regex = /^[a-z0-9._]+$/

    if (!regex.test(valor)) {
      return 'Use apenas letras (a-z), números (0-9), "." ou "_"'
    }

    return null
  }

  function traduzirErro(mensagem) {
    const texto = (mensagem || '').toLowerCase()

    if (texto.includes('invalid login credentials')) {
      return 'Email ou senha incorretos.'
    }

    if (texto.includes('email signups are disabled')) {
      return 'O cadastro por email está desativado.'
    }

    if (texto.includes('signup is disabled')) {
      return 'O cadastro está desativado.'
    }

    if (texto.includes('user already registered')) {
      return 'Esse email já está cadastrado.'
    }

    if (texto.includes('database error')) {
      return 'Erro ao salvar usuário. Verifique a configuração do banco.'
    }

    if (texto.includes('password should be at least')) {
      return 'A senha precisa ter pelo menos 6 caracteres.'
    }

    return 'Ocorreu um erro. Tente novamente.'
  }

  async function criarPerfilAutomatico(userId, nomeBase, usernameBase, extra = {}) {
    const { data: perfilExistente, error: erroBusca } = await supabase
      .from('profiles')
      .select('id')
      .eq('account_id', userId)
      .limit(1)
      .maybeSingle()

    if (erroBusca) throw erroBusca
    if (perfilExistente) return true

    const nomeFinal = (nomeBase || 'Novo usuário').trim()

    let usernameFinal = (usernameBase || '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '')
      .replace(/[^a-z0-9._]/g, '')
      .slice(0, 30)

    if (!usernameFinal) {
      usernameFinal = `user${userId.replace(/-/g, '').slice(0, 8)}`
    }

    if (usernameFinal.startsWith('.')) {
      usernameFinal = usernameFinal.replace(/^\.+/, '')
    }

    if (usernameFinal.endsWith('.')) {
      usernameFinal = usernameFinal.replace(/\.+$/, '')
    }

    if (usernameFinal.includes('..')) {
      usernameFinal = usernameFinal.replace(/\.{2,}/g, '.')
    }

    if (!usernameFinal) {
      usernameFinal = `user${userId.replace(/-/g, '').slice(0, 8)}`
    }

    const { data: jaExiste, error: erroUsername } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', usernameFinal)
      .limit(1)

    if (erroUsername) throw erroUsername

    if (jaExiste && jaExiste.length > 0) {
      usernameFinal = `${usernameFinal}${userId.replace(/-/g, '').slice(0, 4)}`
    }

    const matriculaFinal = normalizarMatricula(extra.enrollmentNumber)
    const instituicaoIdFinal = extra.institutionId || DEFAULT_INSTITUTION_ID
    const instituicaoNomeFinal = extra.institutionName || DEFAULT_INSTITUTION_NAME

    const { error: erroCriacao } = await supabase.from('profiles').insert({
      account_id: userId,
      nome: nomeFinal,
      username: usernameFinal,
      bio: '',
      foto_url: null,
      institution_id: instituicaoIdFinal,
      institution_name: instituicaoNomeFinal,
      enrollment_number: matriculaFinal || null,
    })

    if (
      erroCriacao &&
      /(institution_id|institution_name|enrollment_number|schema cache|column)/i.test(
        erroCriacao.message || ''
      )
    ) {
      const { error: erroFallback } = await supabase.from('profiles').insert({
        account_id: userId,
        nome: nomeFinal,
        username: usernameFinal,
        bio: '',
        foto_url: null,
      })

      if (erroFallback) throw erroFallback
      return false
    }

    if (erroCriacao) throw erroCriacao
    return true
  }

  async function handleAuth(e) {
    e.preventDefault()
    setErro('')
    setSucesso('')

    if (!isLogin) {
      const erroUsername = validarNomeDeUsuario(username)
      const matriculaNormalizada = normalizarMatricula(matricula)

      if (erroUsername) {
        setErro(erroUsername)
        return
      }

      if (!matriculaNormalizada || matriculaNormalizada.length < 4) {
        setErro('Informe uma matricula valida (minimo 4 caracteres).')
        return
      }
    }

    setCarregando(true)

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: senha,
        })

        if (error) throw error

        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (user) {
          await criarPerfilAutomatico(
            user.id,
            user.user_metadata?.nome,
            user.user_metadata?.username,
            {
              institutionId: user.user_metadata?.institution_id,
              institutionName: user.user_metadata?.institution_name,
              enrollmentNumber: user.user_metadata?.enrollment_number,
            }
          )
        }

        setSucesso('Login feito com sucesso!')
      } else {
        const matriculaNormalizada = normalizarMatricula(matricula)

        const { data, error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: {
            data: {
              nome,
              username,
              institution_id: DEFAULT_INSTITUTION_ID,
              institution_name: DEFAULT_INSTITUTION_NAME,
              enrollment_number: matriculaNormalizada,
            },
          },
        })

        if (error) throw error

        if (!data?.user) {
          setErro('Não foi possível criar a conta.')
          return
        }

        const salvouEducacao = await criarPerfilAutomatico(data.user.id, nome, username, {
          institutionId: DEFAULT_INSTITUTION_ID,
          institutionName: DEFAULT_INSTITUTION_NAME,
          enrollmentNumber: matriculaNormalizada,
        })

        setSucesso(
          salvouEducacao
            ? 'Cadastro realizado com sucesso!'
            : 'Cadastro realizado. Rode o SQL de instituicao/matricula para salvar os novos campos.'
        )
        setIsLogin(true)
        setMostrarSenha(false)
        setMatricula('')
      }
    } catch (err) {
      setErro(traduzirErro(err.message))
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="app-shell">
      <div className="container page">
        <div className="logo-box">
          <img src={logo} alt="Nexo" />
        </div>

        <div className="card">
          <h1 className="title">{isLogin ? 'Entrar' : 'Criar conta'}</h1>

          {erro && (
            <div
              style={{
                background: '#2a0d0d',
                color: '#ff6b6b',
                padding: '10px',
                borderRadius: '10px',
                marginBottom: '10px',
              }}
            >
              {erro}
            </div>
          )}

          {sucesso && (
            <div
              style={{
                background: '#0d2a1a',
                color: '#4cffb2',
                padding: '10px',
                borderRadius: '10px',
                marginBottom: '10px',
              }}
            >
              {sucesso}
            </div>
          )}

          <form onSubmit={handleAuth}>
            {!isLogin && (
              <>
                <input
                  className="input"
                  type="text"
                  placeholder="Seu nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                />

                <input
                  className="input"
                  type="text"
                  placeholder="Nome de usuário"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  required
                />

                <input
                  className="input"
                  type="text"
                  value={DEFAULT_INSTITUTION_NAME}
                  readOnly
                />

                <input
                  className="input"
                  type="text"
                  placeholder="Numero da matricula"
                  value={matricula}
                  onChange={(e) => setMatricula(normalizarMatricula(e.target.value))}
                  required
                />
              </>
            )}

            <input
              className="input"
              type="email"
              placeholder="Seu email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <div style={{ position: 'relative' }}>
              <input
                className="input"
                type={mostrarSenha ? 'text' : 'password'}
                placeholder="Sua senha"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
                style={{ paddingRight: '48px' }}
              />

              <button
                type="button"
                onClick={() => setMostrarSenha(!mostrarSenha)}
                aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                style={{
                  position: 'absolute',
                  right: '14px',
                  top: '38%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: '#9ca3af',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {mostrarSenha ? <IconeOlhoFechado /> : <IconeOlhoAberto />}
              </button>
            </div>

            <button className="btn" type="submit" disabled={carregando}>
              {carregando
                ? isLogin
                  ? 'Entrando...'
                  : 'Criando conta...'
                : isLogin
                ? 'Entrar'
                : 'Cadastrar'}
            </button>
          </form>

          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => {
              setIsLogin(!isLogin)
              setErro('')
              setSucesso('')
              setMostrarSenha(false)
              if (isLogin) {
                setMatricula('')
              }
            }}
          >
            {isLogin ? 'Não tem conta? Cadastre-se' : 'Já tem conta? Entrar'}
          </button>
        </div>
      </div>
    </div>
  )
}
