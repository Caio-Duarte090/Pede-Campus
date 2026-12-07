
import { useState } from 'react'
import BrandLogo from '../../components/BrandLogo.jsx'

const iconPaths = {
  panel: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  home: <path d="m3 10 9-7 9 7M5 9v11h14V9M9 20v-6h6v6" />,
  receipt: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6" />,
  seal: <><circle cx="12" cy="9" r="6" /><path d="m8.5 14-1 8 4.5-2.5 4.5 2.5-1-8m-3.5-9 1.2 2.2 2.5.4-1.8 1.8.4 2.5-2.3-1.2-2.3 1.2.4-2.5-1.8-1.8 2.5-.4Z" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  location: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  store: <path d="M4 10v10h16V10M3 4h18l-1 6a3 3 0 0 1-5 1 3 3 0 0 1-6 0 3 3 0 0 1-5-1L3 4ZM9 20v-5h6v5" />,
  bell: <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />,
  cart: <><path d="M3 3h2l2.4 11h9.8l2-7H6" /><circle cx="9" cy="19" r="1.5" /><circle cx="17" cy="19" r="1.5" /></>,
  down: <path d="m8 10 4 4 4-4" />,
  arrow: <path d="m9 18 6-6-6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  star: <path d="m12 2 3 6 6.5 1-4.7 4.6 1.1 6.4-5.9-3.1L6.1 20l1.1-6.4L2.5 9 9 8l3-6Z" />,
}

export function Icon({ name, size = 20 }) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      fill="none"
      width={size}
      height={size}
      viewBox="0 0 24 24"
    >
      {iconPaths[name]}
    </svg>
  )
}

function Logo({ compact = false }) {
  return (
    <a className="logo" href="#/" aria-label="Pede Campus">
      <BrandLogo compact={compact} />
    </a>
  )
}

function navegar(destino) {
  window.location.hash = destino
  window.scrollTo(0, 0)
}


function Navigation({ mobile = false }) {
  const hasCustomerSession =
    sessionStorage.getItem('pedeCampusTipo') === 'cliente' &&
    Boolean(sessionStorage.getItem('pedeCampusToken'))

  const items = [
    ...(hasCustomerSession
      ? [
          ['panel', 'Meu painel', '/painel'],
        ]
      : []),
    ['home', 'Início', '/'],
    ...(hasCustomerSession
      ? [
          ['receipt', 'Meus pedidos', '/pedidos'],
          ['seal', 'Meus selos', '/selos'],
          ['user', 'Meu perfil', '/perfil'],
        ]
      : []),
  ]

  const rotaAtual = window.location.hash.slice(1) || '/'

  return (
    <nav
      className={mobile ? 'mobile-nav' : 'main-nav'}
      aria-label={mobile ? 'Navegação mobile' : 'Navegação principal'}
    >
      {items.map(([icon, label, destino]) => {
        const ativo = rotaAtual === destino

        return (
          <button
            key={icon}
            type="button"
            className={`${mobile ? '' : 'nav-item '}${ativo ? 'active' : ''}`}
            aria-current={ativo ? 'page' : undefined}
            onClick={() => navegar(destino)}
          >
            <Icon name={icon} />
            <span>{label}</span>
          </button>
        )
      })}
    </nav>
  )
}

const campi = [
  {
    id: 1,
    nome: 'Campus Central',
    endereco: 'Rua das Palmeiras, 100',
  },
  {
    id: 2,
    nome: 'Campus Norte',
    endereco: 'Av. Universitária, 500',
  },
]

export function WireframeLayout({
  company,
  query,
  setQuery,
  count,
  openCart,
  campusSelecionado,
  setCampusSelecionado,
  children,
}) {
  const [menuCampusAberto, setMenuCampusAberto] = useState(false)
  const hasCustomerSession =
  sessionStorage.getItem('pedeCampusTipo') === 'cliente' &&
  Boolean(sessionStorage.getItem('pedeCampusToken'))

  // Utiliza o campus compartilhado pelo App.jsx.
  const campusAtual = campusSelecionado || campi[0]

  function selecionarCampus(campus) {
    if (setCampusSelecionado) {
      setCampusSelecionado(campus)
    }

    setMenuCampusAberto(false)
  }

  return (
    <div className="pede-figma">
      <div className="app-shell">
        <aside className="sidebar">
          <Logo />

          <Navigation />

          <div className="sidebar-card">
            <span className="sidebar-card-icon">
              <Icon name="clock" size={22} />
            </span>

            <strong>Possui uma empresa?</strong>
            <p>Gerencie produtos, pedidos e estoque.</p>

            <a href="#/login-empresa">Área da empresa</a>

            <button
              className="sidebar-register-link"
              type="button"
              onClick={() => navegar('/cadastro-empresa')}
            >
              Cadastrar empresa
            </button>
          </div>

          <button
            className="user-mini"
            type="button"
            onClick={() => navegar(hasCustomerSession ? '/perfil' : '/login')}
            aria-label="Abrir sua conta"
          >
            <span className="avatar">
              <Icon name="user" size={16} />
            </span>

            <span>
              <strong>{(() => {
                try {
                  const cliente = JSON.parse(sessionStorage.getItem('pedeCampusCliente') || '{}')
                  return cliente.nome || cliente.name || 'Visitante'
                } catch {
                  return 'Visitante'
                }
              })()}</strong>
              <small>{hasCustomerSession ? 'Cliente' : 'Acesse sua conta'}</small>
            </span>

            <Icon name="down" size={16} />
          </button>
        </aside>

        <main className="main-content">
          <header className="topbar">
            <div className="mobile-logo">
              <Logo compact />
            </div>

            <div className="campus-selector">
              <button
                type="button"
                className="campus-location"
                onClick={() => setMenuCampusAberto((aberto) => !aberto)}
                aria-expanded={menuCampusAberto}
                aria-label={`Alterar campus. Campus atual: ${campusAtual.nome}`}
              >
                <span className="location-icon">
                  <Icon name="location" size={18} />
                </span>

                <div>
                  <small>Você está em</small>
                  <strong>{campusAtual.nome}</strong>
                </div>

                <Icon name="down" size={16} />
              </button>

              {menuCampusAberto && (
                <div className="campus-dropdown">
                  {campi.map((campus) => (
                    <button
                      type="button"
                      key={campus.id}
                      className={`campus-option ${
                        campusAtual.id === campus.id ? 'selected' : ''
                      }`}
                      onClick={() => selecionarCampus(campus)}
                      aria-pressed={campusAtual.id === campus.id}
                    >
                      <strong>{campus.nome}</strong>
                      <small>{campus.endereco}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="top-actions">
              <label className="search-box">
                <Icon name="search" size={19} />

                <input
                  aria-label="Buscar no cardápio"
                  placeholder="Buscar no cardápio"
                  type="search"
                  value={query}
                  maxLength={200}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>

              <button
                className="login-action"
                type="button"
                onClick={() => navegar(hasCustomerSession ? '/perfil' : '/login')}
                aria-label={hasCustomerSession ? 'Minha conta' : 'Entrar'}
              >
                <Icon name="user" size={17} />
                <span>{hasCustomerSession ? 'Minha conta' : 'Entrar'}</span>
              </button>

              <a
                className="mode-switch"
                href="#/login-empresa"
                aria-label="Área da empresa"
              >
                <Icon name="store" size={17} />
                <span>Empresa</span>
              </a>

              {sessionStorage.getItem('pedeCampusTipo') === 'cliente' &&
              sessionStorage.getItem('pedeCampusToken') && (
                <button
                  className="icon-button"
                  aria-label="Notificações"
                  type="button"
                  onClick={() => navegar('/notificacoes')}
                >
                  <Icon name="bell" size={21} />
                  <i />
                </button>
              )}

              <button
                className="cart-button"
                type="button"
                onClick={openCart}
                aria-label={`Abrir carrinho, ${count} ${count === 1 ? 'item' : 'itens'}`}
              >
                <Icon name="cart" />
                <span>Carrinho</span>
                <b>{count}</b>
              </button>
            </div>
          </header>

          <div className="content-wrap">{children}</div>
        </main>

        <Navigation mobile />
      </div>
    </div>
  )
}

export function FlowSteps() {
  return (
    <div className="flow-steps" aria-label="Etapas do pedido">
      {['Empresa', 'Cardápio', 'Pagamento', 'Retirada']
        .map((name, index) => (
          <div
            className={index < 2 ? 'step active' : 'step'}
            key={name}
          >
            <span>{index < 2 ? '✓' : index + 1}</span>
            <small>{name}</small>
          </div>
        ))
        .reduce(
          (steps, step, index) =>
            index ? [...steps, <span key={index} />, step] : [step],
          []
        )}
    </div>
  )
}

export function ProductVisual({ kind }) {
  return (
    <div className={`product-visual visual-${kind}`} aria-hidden="true">
      <div className="visual-orbit" />

      <div className={`${kind}-shape`}>
        {kind === 'burger' && <><i /><i /><i /><i /></>}
        {kind === 'bowl' && <><i /><i /><i /></>}
        {kind === 'drink' && <i />}
      </div>
    </div>
  )
}

export function Hero({ query, setQuery, onSearch }) {
  return (
    <section className="hero">
      <div className="hero-copy">
        <span className="eyebrow">PEDIDO RÁPIDO, INTERVALO TRANQUILO</span>

        <h1>
          O que você quer <span>pedir hoje?</span>
        </h1>

        <p>
          Escolha seu pedido, pague pelo app e retire quando estiver pronto.
        </p>

        <form
          className="hero-search"
          onSubmit={(event) => {
            event.preventDefault()
            onSearch()
          }}
        >
          <Icon name="search" />

          <input
            aria-label="Buscar empresa ou produto"
            placeholder="Busque por pratos, lanches ou bebidas"
            value={query}
            maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
          />

          <button type="submit">Buscar</button>
        </form>
      </div>

      <div className="hero-art" aria-hidden="true">
        <div className="hero-circle">
          <ProductVisual kind="bowl" />
        </div>

        <span className="floating-note note-time">
          <Icon name="clock" size={16} />
          Retire no campus
        </span>

        <span className="floating-note note-rating">
          <Icon name="star" size={15} />
          Campus
        </span>
      </div>
    </section>
  )
}

const orderSteps = [
  [
    'store',
    'Escolha seu pedido',
    'Explore as lojas do campus e monte seu pedido pelo celular.',
    'ESCOLHER AGORA',
  ],
  [
    'clock',
    'Acompanhe ao vivo',
    'Veja o preparo em tempo real e saiba exatamente quando sair.',
    'SEM ADIVINHAÇÃO',
  ],
  [
    'receipt',
    'Retire sem fila',
    'Apresente seu código no balcão e aproveite melhor o intervalo.',
    'MAIS TEMPO PARA VOCÊ',
  ],
]

export function CampusFooter({ company, onBrowse }) {
  return (
    <>
      <section className="section-block how-section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">SIMPLES E RÁPIDO</span>
            <h2>Seu intervalo em três passos</h2>
          </div>

          <p>Você escolhe, acompanha e retira. O resto fica com a gente.</p>
        </div>

        <div className="how-grid">
          {orderSteps.map(([icon, title, description, note], index) => (
            <article key={title}>
              <span className="how-number" aria-hidden="true">
                0{index + 1}
              </span>

              <span className="how-icon">
                <Icon name={icon} size={25} />
              </span>

              <h3>{title}</h3>
              <p>{description}</p>
              <small>{note}</small>
            </article>
          ))}
        </div>
      </section>

      <section className="campus-cta">
        <div className="cta-pattern" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <div>
          <span className="eyebrow">FEITO PARA A VIDA NO CAMPUS</span>

          <h2>
            Menos tempo na fila.
            <br />
            <span>Mais tempo vivendo.</span>
          </h2>

          <p>
            Seu próximo pedido pode estar pronto antes do fim da aula.
          </p>

          <button
            className="cta-button"
            type="button"
            onClick={onBrowse}
          >
            Fazer meu pedido
            <Icon name="arrow" size={18} />
          </button>
        </div>

        <div className="cta-ticket" aria-hidden="true">
          <span>PRÓXIMA RETIRADA</span>
          <strong>12:15</strong>
          <i />

          <small>
            {company?.companyName || 'Pede Campus'}
            {company?.location ? ' · ' + company.location : ''}
          </small>

          <b>A-184</b>
        </div>
      </section>

      <footer className="site-footer">
        <div>
          <Logo />
          <p>O jeito mais inteligente de pedir dentro da faculdade.</p>
        </div>

        <nav aria-label="Links do rodapé">
          <a href="#/">Início</a>

          {sessionStorage.getItem('pedeCampusTipo') === 'cliente' &&
            sessionStorage.getItem('pedeCampusToken') && (
              <>
                <a href="#/pedidos">Meus pedidos</a>
                <a href="#/perfil">Meu perfil</a>
              </>
            )}

          <a href="#/login-empresa">Área da empresa</a>
        </nav>

        <span>Projeto acadêmico · 2025</span>
      </footer>
    </>
  )
}
