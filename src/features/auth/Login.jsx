
import './auth.css'
import { useState } from 'react'
import BrandLogo from '../../components/BrandLogo.jsx'

const API_URL = '/api'

export default function Login({ tipoInicial = 'cliente', onCustomerLogin, onCancel }) {
  const checkoutLogin = Boolean(onCustomerLogin)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [tipoConta, setTipoConta] = useState(tipoInicial)
  const [mensagem, setMensagem] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setMensagem('')
    setCarregando(true)

    try {
      const endpoint =
        tipoConta === 'empresa' ? '/login-empresa' : '/login'

      const resposta = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: email.trim(), senha }),
      })

      const dados = await resposta.json()

      if (!resposta.ok) {
        setMensagem(
          dados.error || dados.erro || dados.mensagem ||
          'E-mail ou senha inválidos.'
        )
        return
      }

      // Evita reaproveitar dados de uma sessão anterior de outro perfil.
      sessionStorage.removeItem('pedeCampusEmpresa')
      sessionStorage.removeItem('pedeCampusCliente')
      sessionStorage.setItem('pedeCampusToken', dados.token)
      sessionStorage.setItem('pedeCampusTipo', tipoConta)

      if (tipoConta === 'empresa') {
        sessionStorage.setItem(
          'pedeCampusEmpresa',
          JSON.stringify(dados.empresa)
        )
        window.location.hash = '/empresa'
      } else {
        sessionStorage.setItem(
          'pedeCampusCliente',
          JSON.stringify(dados.cliente)
        )
        if (checkoutLogin) await onCustomerLogin()
        else window.location.hash = '/'
      }
    } catch (erro) {
      console.error('Erro ao fazer login:', erro)
      setMensagem('Não foi possível conectar ao servidor.')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="auth-login">
      <aside className="banner-lateral">
        <div className="logo"><BrandLogo /></div>

        <div className="banner-conteudo">
          <span className="badge-destaque">SEM FILA, SEM ATRASO</span>

          <h1>Seu intervalo merece ser mais tranquilo.</h1>

          <p>
            Faça seu pedido antes, acompanhe o preparo e retire no campus
            quando estiver pronto.
          </p>

          <ul className="lista-passos">
            <li>
              <span className="passo-numero">01</span>
              <span>Escolha onde pedir</span>
            </li>
            <li>
              <span className="passo-numero">02</span>
              <span>Pague pelo aplicativo</span>
            </li>
            <li>
              <span className="passo-numero">03</span>
              <span>Retire sem pegar fila</span>
            </li>
          </ul>
        </div>
      </aside>

      <main className="formulario-area">
        <div className="formulario-box">
          <span className="subtitulo-topo">BEM-VINDO DE VOLTA</span>

          <h2>Entre na sua conta</h2>

          <p className="instrucao">
            {checkoutLogin ? 'Entre como cliente para continuar o pagamento. Seu carrinho está guardado.' : 'Escolha seu tipo de acesso e informe seus dados.'}
          </p>

          <form onSubmit={handleSubmit}>
            {!checkoutLogin && <div className="campo-grupo">
              <label htmlFor="tipo-conta">Tipo de acesso</label>
              <select
                id="tipo-conta"
                value={tipoConta}
                onChange={(event) => setTipoConta(event.target.value)}
              >
                <option value="cliente">Cliente</option>
                <option value="empresa">Empresa</option>
              </select>
            </div>}

            <div className="campo-grupo">
              <label htmlFor="login-email">E-mail</label>
              <input
                id="login-email"
                type="email"
                placeholder="nome@faculdade.edu.br"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            <div className="campo-grupo">
              <label htmlFor="login-senha">Senha</label>
              <input
                id="login-senha"
                type="password"
                placeholder="Sua senha"
                value={senha}
                onChange={(event) => setSenha(event.target.value)}
                required
              />
            </div>

            <div className="esqueci-senha">
              <a href="#/esqueci-senha">Esqueci minha senha</a>
            </div>

            <button
              type="submit"
              className="btn-entrar"
              disabled={carregando}
            >
              <span>{carregando ? 'Entrando...' : 'Entrar'}</span>
              <span>&gt;</span>
            </button>
          </form>

          {mensagem && (
            <p className="mensagem-login" role="alert">
              {mensagem}
            </p>
          )}

          {checkoutLogin && (
            <button type="button" className="btn-empresa" onClick={onCancel} disabled={carregando}>
              Voltar ao pagamento
            </button>
          )}

          <p className="texto-cadastro">
            Ainda não possui uma conta?{' '}
            <a href="#/cadastro">Cadastre-se</a>
          </p>

          {!checkoutLogin && <>
          <hr className="divisor" />

          <div className="area-empresa">
            <p>Quer vender dentro do campus?</p>

            <a href="#/cadastro-empresa" className="btn-empresa">
              <span>Cadastrar minha empresa</span>
              <span>&gt;</span>
            </a>
          </div>
          </>}
        </div>
      </main>
    </div>
  )
}
