import './auth.css'
import { useState } from 'react'

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [mensagem, setMensagem] = useState('')

  function handleSubmit(event) {
    event.preventDefault()

    setMensagem(
      'A autenticação está em preparação. Você poderá entrar quando a integração com o servidor estiver concluída.'
    )
  }

  return (
    <div className="auth-login">
      <aside className="banner-lateral">
        <div className="logo">
          <span className="logo-icone">P</span>
          <span className="logo-texto">PedeCampus</span>
        </div>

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
            Use seu e-mail acadêmico para continuar.
          </p>

          <form onSubmit={handleSubmit}>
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
              <a href="#recuperar">Esqueci minha senha</a>
            </div>

            <button type="submit" className="btn-entrar">
              <span>Entrar</span>
              <span>&gt;</span>
            </button>
          </form>

          {mensagem && (
            <p className="mensagem-login" role="status">
              {mensagem}
            </p>
          )}

          <p className="texto-cadastro">
            Ainda não possui uma conta?{' '}
            <a href="#/cadastro">Cadastre-se</a>
          </p>

          <hr className="divisor" />

          <div className="area-empresa">
            <p>Quer vender dentro do campus?</p>

            <a href="#/cadastro-empresa" className="btn-empresa">
              <span>Cadastrar minha empresa</span>
              <span>&gt;</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  )
}


