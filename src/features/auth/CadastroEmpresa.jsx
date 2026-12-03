
import { useState } from 'react';
import './Login.css';
import './CadastroEmpresa.css';

const API_URL = 'http://localhost:3001/api';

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
  const [mensagem, setMensagem] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setMensagem('');

    if (senha.length < 8) {
      setMensagem('A senha deve possuir pelo menos 8 caracteres.');
      return;
    }

    if (senha !== confirmarSenha) {
      setMensagem('As senhas não coincidem.');
      return;
    }

    if (!aceitouTermos) {
      setMensagem('Você precisa aceitar os termos de uso.');
      return;
    }

    if (!campus) {
      setMensagem('Selecione um campus.');
      return;
    }

    setCarregando(true);

    const localizacaoFormatada = bloco.trim();
    const horarioFormatado =
      `${horarioAbertura} às ${horarioFechamento}`;

    const payloadEstabelecimento = {
      nome: nomeEstabelecimento.trim(),
      cnpj: cnpj.trim(),
      email_comercial: email.trim().toLowerCase(),
      telefone: telefone.trim(),
      nome_responsavel: nomeResponsavel.trim(),
      cpf_responsavel: cpf.trim(),
      senha,
      fk_campus_id_campus: Number(campus),
      localizacao_campus: localizacaoFormatada,
      horario_funcionamento: horarioFormatado,
    };

    try {
      const resposta = await fetch(`${API_URL}/empresas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payloadEstabelecimento),
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        setMensagem(
          dados.erro || 'Não foi possível cadastrar a empresa.'
        );
        return;
      }

      alert('Empresa cadastrada com sucesso! Agora você já pode entrar.');

      window.location.hash = '/login';
    } catch (erro) {
      console.error('Erro ao cadastrar empresa:', erro);
      setMensagem(
        'Não foi possível conectar ao servidor. Verifique se o backend está funcionando.'
      );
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
            Cadastre seu negócio, organize o cardápio e comece a receber
            pedidos sem fila.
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
                <strong>Monte seu cardápio</strong>
                <span>Adicione produtos, preços e estoque.</span>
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
          <a href="#/login" className="link-voltar">
            &larr; Voltar para o login
          </a>

          <span className="subtitulo-topo">CADASTRO DA EMPRESA</span>

          <h2>Conte sobre seu negócio</h2>

          <p className="instrucao">
            Preencha os dados abaixo. Você poderá completar o cardápio depois.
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
                  maxLength={100}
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
                  maxLength={20}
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
                  maxLength={150}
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
                  maxLength={20}
                  required
                />
              </div>
            </div>

            <div className="secao-titulo">
              <span className="secao-numero">2</span>
              <h3>Responsável e acesso</h3>
            </div>

            <div className="linha-dupla">
              <div className="campo-grupo">
                <label htmlFor="nomeResponsavel">
                  Nome do responsável
                </label>
                <input
                  id="nomeResponsavel"
                  type="text"
                  placeholder="Nome completo"
                  value={nomeResponsavel}
                  onChange={e => setNomeResponsavel(e.target.value)}
                  maxLength={100}
                  required
                />
              </div>

              <div className="campo-grupo">
                <label htmlFor="cpf">CPF do responsável</label>
                <input
                  id="cpf"
                  type="text"
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={e => setCpf(e.target.value)}
                  maxLength={20}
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
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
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
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  required
                />
              </div>
            </div>

            <div className="secao-titulo">
              <span className="secao-numero">3</span>
              <h3>Localização e funcionamento</h3>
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
                  <option value="1">Campus Central</option>
                  <option value="2">Campus Norte</option>
                </select>
              </div>

              <div className="campo-grupo">
                <label htmlFor="bloco">Bloco / localização</label>
                <input
                  id="bloco"
                  type="text"
                  placeholder="Ex.: Bloco A"
                  value={bloco}
                  onChange={e => setBloco(e.target.value)}
                  maxLength={255}
                  required
                />
              </div>
            </div>

            <div className="linha-dupla">
              <div className="campo-grupo">
                <label htmlFor="horarioAbertura">
                  Horário de abertura
                </label>
                <input
                  id="horarioAbertura"
                  type="time"
                  value={horarioAbertura}
                  onChange={e => setHorarioAbertura(e.target.value)}
                  required
                />
              </div>

              <div className="campo-grupo">
                <label htmlFor="horarioFechamento">
                  Horário de fechamento
                </label>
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

            {mensagem && (
              <p className="mensagem-login" role="alert">
                {mensagem}
              </p>
            )}

            <button
              type="submit"
              className="btn-entrar"
              disabled={carregando}
            >
              <span>
                {carregando ? 'Cadastrando...' : 'Cadastrar empresa'}
              </span>
              <span>&gt;</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export default CadastroEmpresa;
