
import { useState } from 'react'
import './Login.css'

const API_URL = 'http://localhost:3001/api'

export function CadastroUsuario() {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [telefone, setTelefone] = useState('')
  const [senha, setSenha] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [mensagem, setMensagem] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setMensagem('')

    if (senha.length < 8) {
      setMensagem('A senha deve possuir pelo menos 8 caracteres.')
      return
    }

    setCarregando(true)

    try {
      const resposta = await fetch(`${API_URL}/clientes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nome: nome.trim(),
          email: email.trim().toLowerCase(),
          telefone: telefone.trim(),
          senha,
          fk_campus_id_campus: 1,
        }),
      })

      const dados = await resposta.json()

      if (!resposta.ok) {
        setMensagem(
          dados.error ||
          dados.erro ||
          dados.mensagem ||
          'Não foi possível criar a conta.'
        )
        return
      }

      alert('Conta criada com sucesso! Agora você já pode entrar.')
      window.location.hash = '/login'
    } catch (erro) {
      console.error('Erro ao cadastrar cliente:', erro)
      setMensagem('Não foi possível conectar ao servidor.')
    } finally {
      setCarregando(false)
    }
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
          <span className="subtitulo-topo">CRIE SUA CONTA</span>

          <h2>Comece agora</h2>

          <p className="instrucao">
            Preencha seus dados para criar seu perfil.
          </p>

          <form onSubmit={handleSubmit}>
            <div className="campo-grupo">
              <label htmlFor="cadastro-nome">Nome completo</label>
              <input
                id="cadastro-nome"
                type="text"
                placeholder="Seu nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
              />
            </div>

            <div className="campo-grupo">
              <label htmlFor="cadastro-email">E-mail</label>
              <input
                id="cadastro-email"
                type="email"
                placeholder="nome@faculdade.edu.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="campo-grupo">
              <label htmlFor="cadastro-telefone">Telefone</label>
              <input
                id="cadastro-telefone"
                type="tel"
                placeholder="(00) 00000-0000"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                required
              />
            </div>

            <div className="campo-grupo">
              <label htmlFor="cadastro-senha">Senha</label>
              <input
                id="cadastro-senha"
                type="password"
                placeholder="Mínimo de 8 caracteres"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn-entrar"
              disabled={carregando}
            >
              <span>
                {carregando ? 'Criando conta...' : 'Criar conta'}
              </span>
              <span>&gt;</span>
            </button>
          </form>

          {mensagem && (
            <p className="mensagem-login" role="alert">
              {mensagem}
            </p>
          )}

          <p className="texto-cadastro">
            Já possui uma conta? <a href="#/login">Fazer login</a>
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

export default CadastroUsuario
