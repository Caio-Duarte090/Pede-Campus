import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './Login.css';

export function CadastroUsuario() {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);

  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setCarregando(true);

    const dadosUsuario = {
      nome: nome,
      email: email,
      telefone: telefone,
      senha: senha,
      fk_campus_id_campus: 1,
    };

    try {
      const resposta = await fetch('http://localhost:3000/api/clientes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(dadosUsuario),
      });

      const dados = await resposta.json();

      if (resposta.ok) {
        alert(dados.mensagem || 'Conta criada com sucesso!');
        navigate('/'); // Redireciona para a tela de login ap├│s o cadastro
      } else {
        alert(dados.erro || 'Erro ao criar conta.');
      }
    } catch (erro) {
      console.error('Erro na requisi├º├úo:', erro);
      alert(
        'N├úo foi poss├¡vel conectar ao servidor. Verifique se o back-end est├í rodando.',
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
            Fa├ºa seu pedido antes, acompanhe o preparo e retire no campus quando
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
          <span className="subtitulo-topo">CRIE SUA CONTA</span>
          <h2>Comece agora</h2>
          <p className="instrucao">
            Preencha seus dados para criar seu perfil.
          </p>

          <form onSubmit={handleSubmit}>
            <div className="campo-grupo">
              <label htmlFor="nome">Nome completo</label>
              <input
                id="nome"
                type="text"
                placeholder="Seu nome"
                value={nome}
                onChange={e => setNome(e.target.value)}
                required
              />
            </div>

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
              <label htmlFor="telefone">Telefone</label>
              <input
                id="telefone"
                type="tel"
                placeholder="(00) 00000-0000"
                value={telefone}
                onChange={e => setTelefone(e.target.value)}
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

            <button type="submit" className="btn-entrar" disabled={carregando}>
              <span>{carregando ? 'Criando conta...' : 'Criar conta'}</span>
              <span>&gt;</span>
            </button>
          </form>

          <p className="texto-cadastro">
            J├í possui uma conta? <Link to="/">Fazer login</Link>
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
