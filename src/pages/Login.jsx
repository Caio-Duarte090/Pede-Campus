import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './Login.css';

export function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);

  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setCarregando(true);

    const dadosLogin = {
      email: email,
      senha: senha,
    };

    try {
      const resposta = await fetch('http://localhost:3000/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(dadosLogin),
      });

      const dados = await resposta.json();

      if (resposta.ok) {
        alert(dados.mensagem || 'Login realizado com sucesso!');
        localStorage.setItem('usuarioLogado', JSON.stringify(dados.cliente));
        // Quando o grupo tiver a tela principal (ex.: /cardapio ou /home), você pode descomentar:
        // navigate('/cardapio');
      } else {
        alert(dados.erro || 'E-mail ou senha inválidos.');
      }
    } catch (erro) {
      console.error('Erro na requisição de login:', erro);
      alert(
        'Não foi possível conectar ao servidor. Verifique se o back-end está rodando.',
      );
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="login-container">
      <aside className="banner-lateral">
        <div className="logo">
          <span className="logo-icone">P</span>
          <span className="logo-texto">PedeCampus</span>
        </div>

        <div className="banner-conteudo">
          <span className="badge-destaque">SEM FILA, SEM ATRASO</span>
          <h1>Seu intervalo merece ser mais tranquilo.</h1>
          <p>
            Faça seu pedido antes, acompanhe o preparo e retire no campus quando
            estiver pronto.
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
          <p className="instrucao">Use seu e-mail acadêmico para continuar.</p>

          <form onSubmit={handleSubmit}>
            <div className="campo-grupo">
              <label htmlFor="email">E-mail</label>
              <input
                id="email"
                type="email"
                placeholder="nome@faculdade.edu.br"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="campo-grupo">
              <label htmlFor="senha">Senha</label>
              <input
                id="senha"
                type="password"
                placeholder="Sua senha"
                value={senha}
                onChange={e => setSenha(e.target.value)}
                required
              />
            </div>

            <div className="esqueci-senha">
              <a href="#recuperar">Esqueci minha senha</a>
            </div>

            <button type="submit" className="btn-entrar" disabled={carregando}>
              <span>{carregando ? 'Entrando...' : 'Entrar'}</span>
              <span>&gt;</span>
            </button>
          </form>

          <p className="texto-cadastro">
            Ainda não possui uma conta? <Link to="/cadastro">Cadastre-se</Link>
          </p>

          <hr className="divisor" />

          <div className="area-empresa">
            <p>Quer vender dentro do campus?</p>
            <Link to="/cadastro-empresa" className="btn-empresa">
              <span>Cadastrar minha empresa</span>
              <span>&gt;</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
