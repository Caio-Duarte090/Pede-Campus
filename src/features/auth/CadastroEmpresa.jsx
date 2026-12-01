import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './Login.css';
import './CadastroEmpresa.css';

export function CadastroEmpresa() {
  const [nomeEstabelecimento, setNomeEstabelecimento] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');

  const [nomeResponsavel, setNomeResponsavel] = useState('');
  const [cpf, setCpf] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');

  const [campus, setCampus] = useState('');
  const [bloco, setBloco] = useState('');
  const [horarioAbertura, setHorarioAbertura] = useState('');
  const [horarioFechamento, setHorarioFechamento] = useState('');
  const [aceitouTermos, setAceitouTermos] = useState(false);
  const [carregando, setCarregando] = useState(false);

  const navigate = useNavigate();

  function obterIdCampus(valorCampus) {
    const mapaCampus = {
      'sao-gabriel': 1,
      'coracao-eucaristico': 2,
      'praca-da-liberdade': 3,
    };

    return mapaCampus[valorCampus] || 1;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (senha !== confirmarSenha) {
      alert('As senhas n├úo coincidem!');
      return;
    }

    if (!aceitouTermos) {
      alert('Voc├¬ precisa aceitar os termos de uso para continuar.');
      return;
    }

    setCarregando(true);

    const localizacaoFormatada = campus ? `${bloco} (${campus})` : bloco;
    const horarioFormatado =
      horarioAbertura && horarioFechamento
        ? `${horarioAbertura} ├ás ${horarioFechamento}`
        : horarioAbertura || horarioFechamento;

    const payloadEstabelecimento = {
      nome: nomeEstabelecimento,
      localizacao_campus: localizacaoFormatada,
      cnpj: cnpj,
      horario_funcionamento: horarioFormatado,
      fk_campus_id_campus: obterIdCampus(campus),
      // Campos extras mantidos no payload caso voc├¬ queira usar depois ou expandir a tabela
      email_comercial: email,
      telefone: telefone,
      nome_responsavel: nomeResponsavel,
      cpf_responsavel: cpf,
      senha: senha,
    };

    try {
      const resposta = await fetch('http://localhost:3000/api/estabelecimentos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payloadEstabelecimento),
      });

      const dados = await resposta.json();

      if (resposta.ok) {
        alert(dados.mensagem || 'Empresa cadastrada com sucesso!');
        navigate('/');
      } else {
        alert(dados.erro || 'N├úo foi poss├¡vel cadastrar a empresa.');
      }
    } catch (erro) {
      console.error('Erro ao cadastrar empresa:', erro);
      alert('N├úo foi poss├¡vel conectar ao servidor. Verifique se o back-end est├í rodando.');
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="login-container">
      <aside className="banner-lateral banner-empresa">
        <div className="logo">
          <span className="logo-icone">P</span>
          <span className="logo-texto">PedeCampus</span>
        </div>

        <div className="banner-conteudo">
          <span className="texto-dourado">PARA ESTABELECIMENTOS</span>
          <h1>Leve sua empresa para dentro do campus.</h1>
          <p>
            Cadastre seu neg├│cio, organize o card├ípio e comece a receber pedidos
            sem fila.
          </p>

          <ul className="lista-passos">
            <li>
              <span className="passo-numero">01</span>
              <div className="passo-info">
                <strong>Cadastre sua empresa</strong>
                <span>Informe os dados do estabelecimento.</span>
              </div>
            </li>
            <li>
              <span className="passo-numero">02</span>
              <div className="passo-info">
                <strong>Monte seu card├ípio</strong>
                <span>Adicione produtos, pre├ºos e estoque.</span>
              </div>
            </li>
            <li>
              <span className="passo-numero">03</span>
              <div className="passo-info">
                <strong>Comece a vender</strong>
                <span>Receba pedidos em tempo real.</span>
              </div>
            </li>
          </ul>
        </div>
      </aside>

      <main className="formulario-area area-empresa-form">
        <div className="empresa-wrapper">
          <Link to="/" className="link-voltar">
            &larr; Voltar para o login
          </Link>

          <span className="subtitulo-topo">CADASTRO DA EMPRESA</span>
          <h2>Conte sobre seu neg├│cio</h2>
          <p className="instrucao">
            Preencha os dados abaixo. Voc├¬ poder├í completar o card├ípio depois.
          </p>

          <form onSubmit={handleSubmit} className="card-formulario">
            <div className="secao-titulo">
              <span className="secao-numero">1</span>
              <h3>Dados do estabelecimento</h3>
            </div>

            <div className="linha-dupla">
              <div className="campo-grupo">
                <label htmlFor="nomeEstabelecimento">
                  Nome do estabelecimento
                </label>
                <input
                  id="nomeEstabelecimento"
                  type="text"
                  placeholder="Ex.: Sabor do Campus"
                  value={nomeEstabelecimento}
                  onChange={e => setNomeEstabelecimento(e.target.value)}
                  required
                />
              </div>

              <div className="campo-grupo">
                <label htmlFor="cnpj">CNPJ</label>
                <input
                  id="cnpj"
                  type="text"
                  placeholder="00.000.000/0000-00"
                  value={cnpj}
                  onChange={e => setCnpj(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="linha-dupla">
              <div className="campo-grupo">
                <label htmlFor="email">E-mail comercial</label>
                <input
                  id="email"
                  type="email"
                  placeholder="contato@empresa.com"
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
            </div>

            <div className="secao-titulo">
              <span className="secao-numero">2</span>
              <h3>Respons├ível e acesso</h3>
            </div>

            <div className="linha-dupla">
              <div className="campo-grupo">
                <label htmlFor="nomeResponsavel">Nome do respons├ível</label>
                <input
                  id="nomeResponsavel"
                  type="text"
                  placeholder="Nome completo"
                  value={nomeResponsavel}
                  onChange={e => setNomeResponsavel(e.target.value)}
                  required
                />
              </div>

              <div className="campo-grupo">
                <label htmlFor="cpf">CPF do respons├ível</label>
                <input
                  id="cpf"
                  type="text"
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={e => setCpf(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="linha-dupla">
              <div className="campo-grupo">
                <label htmlFor="senha">Senha</label>
                <input
                  id="senha"
                  type="password"
                  placeholder="Crie uma senha"
                  value={senha}
                  onChange={e => setSenha(e.target.value)}
                  required
                />
              </div>

              <div className="campo-grupo">
                <label htmlFor="confirmarSenha">Confirmar senha</label>
                <input
                  id="confirmarSenha"
                  type="password"
                  placeholder="Repita a senha"
                  value={confirmarSenha}
                  onChange={e => setConfirmarSenha(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="secao-titulo">
              <span className="secao-numero">3</span>
              <h3>Localiza├º├úo e funcionamento</h3>
            </div>

            <div className="linha-dupla">
              <div className="campo-grupo">
                <label htmlFor="campus">Campus</label>
                <select
                  id="campus"
                  value={campus}
                  onChange={e => setCampus(e.target.value)}
                  required
                >
                  <option value="">Selecione o campus</option>
                  <option value="sao-gabriel">Campus S├úo Gabriel</option>
                  <option value="coracao-eucaristico">
                    Campus Cora├º├úo Eucar├¡stico
                  </option>
                  <option value="praca-da-liberdade">
                    Campus Pra├ºa da Liberdade
                  </option>
                </select>
              </div>

              <div className="campo-grupo">
                <label htmlFor="bloco">Bloco / localiza├º├úo</label>
                <input
                  id="bloco"
                  type="text"
                  placeholder="Ex.: Bloco A"
                  value={bloco}
                  onChange={e => setBloco(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="linha-dupla">
              <div className="campo-grupo">
                <label htmlFor="horarioAbertura">Hor├írio de abertura</label>
                <input
                  id="horarioAbertura"
                  type="time"
                  value={horarioAbertura}
                  onChange={e => setHorarioAbertura(e.target.value)}
                  required
                />
              </div>

              <div className="campo-grupo">
                <label htmlFor="horarioFechamento">Hor├írio de fechamento</label>
                <input
                  id="horarioFechamento"
                  type="time"
                  value={horarioFechamento}
                  onChange={e => setHorarioFechamento(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="campo-checkbox">
              <input
                id="termos"
                type="checkbox"
                checked={aceitouTermos}
                onChange={e => setAceitouTermos(e.target.checked)}
                required
              />
              <label htmlFor="termos">
                Li e concordo com os termos de uso e as regras comerciais da
                plataforma.
              </label>
            </div>

            <button type="submit" className="btn-entrar" disabled={carregando}>
              <span>{carregando ? 'Cadastrando...' : 'Cadastrar empresa'}</span>
              <span>&gt;</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
