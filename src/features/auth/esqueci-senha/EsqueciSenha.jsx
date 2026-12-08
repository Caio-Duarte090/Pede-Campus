import { useState } from 'react'
import '../auth.css'
import './EsqueciSenha.css'

export default function EsqueciSenha() {
  const [email, setEmail] = useState('')
  const [mensagem, setMensagem] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    setMensagem(
      'Tela pronta para teste. O envio de um link real de recuperação ainda depende da configuração de um serviço de e-mail no backend.'
    )
  }

  return (
    <div className="auth-login auth-recuperacao">
      <aside className="banner-lateral">
        <div className="logo">
          <span className="logo-icone">P</span>
          <span className="logo-texto">PedeCampus</span>
        </div>

        <div className="banner-conteudo">
          <span className="badge-destaque">SUA CONTA, COM SEGURANÇA</span>
          <h1>Vamos ajudar você a voltar.</h1>
          <p>Informe o e-mail cadastrado para iniciar a recuperação do acesso à sua conta.</p>
        </div>
      </aside>

      <main className="formulario-area">
        <div className="formulario-box">
          <span className="subtitulo-topo">RECUPERAÇÃO DE ACESSO</span>
          <h2>Esqueceu sua senha?</h2>
          <p className="instrucao">Digite seu e-mail para continuar.</p>

          <form onSubmit={handleSubmit}>
            <div className="campo-grupo">
              <label htmlFor="recuperacao-email">E-mail</label>
              <input
                id="recuperacao-email"
                type="email"
                placeholder="nome@faculdade.edu.br"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <button type="submit" className="btn-entrar">
              <span>Continuar</span>
              <span aria-hidden="true">&gt;</span>
            </button>
          </form>

          {mensagem && (
            <p className="mensagem-login" role="status">
              {mensagem}
            </p>
          )}

          <p className="texto-cadastro">
            Lembrou sua senha? <a href="#/login">Voltar para o login</a>
          </p>
        </div>
      </main>
    </div>
  )
}
