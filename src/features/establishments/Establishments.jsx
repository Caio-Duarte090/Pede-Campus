
import { useEffect, useRef, useState } from 'react'
import { useCart } from '../cart/useCart.js'
import Catalog from '../catalog/Catalog.jsx'
import { CampusFooter, FlowSteps, Hero, Icon, WireframeLayout } from './Wireframe.jsx'
import './establishments.css'

const days = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']

const campusClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
})
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function openingLabel(hours) {
  const normalized = hours?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const match = normalized?.match(/^(?:(dom|seg|ter|qua|qui|sex|sab)\s*(?:-\s*(dom|seg|ter|qua|qui|sex|sab))?\s+)?(\d{1,2}):(\d{2})\s*(?:-|as)\s*(\d{1,2}):(\d{2})$/)
  if (!match) return hours ? 'HORÁRIO INFORMADO' : ''
  const [, firstDay, lastDay = firstDay, sh, sm, eh, em] = match
  const start = Number(sh) * 60 + Number(sm)
  const end = Number(eh) * 60 + Number(em)
  if (Number(sh) > 23 || Number(eh) > 23 || Number(sm) > 59 || Number(em) > 59) return 'HORÁRIO INFORMADO'
  const now = Object.fromEntries(campusClock.formatToParts(new Date()).map(({ type, value }) => [type, value]))
  const day = weekdays.indexOf(now.weekday)
  const minute = Number(now.hour) * 60 + Number(now.minute)
  const inRange = candidate => {
    if (!firstDay) return true
    const first = days.indexOf(firstDay)
    const last = days.indexOf(lastDay)
    return (candidate - first + 7) % 7 <= (last - first + 7) % 7
  }
  const open = start <= end
    ? inRange(day) && minute >= start && minute < end
    : (inRange(day) && minute >= start) || (inRange((day + 6) % 7) && minute < end)
  return open ? 'ABERTO' : 'FECHADO'
}

function useEstablishments(path, list = false) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!path) return

    const controller = new AbortController()

    async function load() {
      try {
        const response = await fetch(path, { signal: controller.signal })

        if (controller.signal.aborted) return

        if (!response.ok) {
          setResult({ path, attempt, status: response.status })
          return
        }

        const data = await response.json()

        if (
          list
            ? !Array.isArray(data)
            : !data || typeof data !== 'object' || Array.isArray(data)
        ) {
          throw new Error('Resposta inválida')
        }

        if (!controller.signal.aborted) {
          setResult({ path, attempt, data })
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ path, attempt, status: 500 })
        }
      }
    }

    load()

    return () => controller.abort()
  }, [path, list, attempt])

  const current =
    result?.path === path && result.attempt === attempt
      ? result
      : null

  return {
    current,
    retry: () => setAttempt((previous) => previous + 1),
  }
}

function RequestState({ message, retry }) {
  return (
    <div className="figma-request" role={retry ? 'alert' : 'status'}>
      <p>{message}</p>

      {retry && (
        <button type="button" className="text-button" onClick={retry}>
          Tentar novamente
        </button>
      )}
    </div>
  )
}

function CompanyCard({ company, selected }) {
  const name = company.companyName || 'Empresa ' + company.companyId
  const words = name.trim().split(/\s+/)

  const initials = (
    words.length === 1
      ? name.slice(0, 2)
      : words[0][0] + words.at(-1)[0]
  ).toUpperCase()

  const status = openingLabel(company.openingHours)

  const hours =
    company.openingHours?.match(/\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/)?.[0] ||
    company.openingHours

  return (
    <a
      className={selected ? 'store-card selected' : 'store-card'}
      href={'#/estabelecimentos/' + company.companyId}
      aria-current={selected ? 'location' : undefined}
    >
      <div
        className={selected ? 'store-logo' : 'store-logo outline'}
        aria-hidden="true"
      >
        {initials}
      </div>

      <div>
        {status && <span className="open-label">{status}</span>}

        <h3>{name}</h3>

        {company.categories.length > 0 && (
          <p>{company.categories.join(', ')}</p>
        )}

        <small>
          <Icon name="clock" size={14} />
          <span>{hours || 'Horário não informado'}</span>
          <i />

          <span className="store-pickup">
            {company.location
              ? 'Retirada em ' + company.location
              : 'Localização não informada'}
          </span>
        </small>
      </div>

      {selected ? (
        <span className="selected-check" aria-hidden="true">
          ✓
        </span>
      ) : (
        <span className="store-arrow" aria-hidden="true">
          <Icon name="arrow" size={18} />
        </span>
      )}
    </a>
  )
}

export default function Establishments({
  companyId,
  campusSelecionado,
  setCampusSelecionado,
}) {
  const { openCart, unitCount } = useCart()

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Todos')
  const [showAll, setShowAll] = useState(true)

  const listRef = useRef(null)

  const filters = new URLSearchParams()

  if (query.trim()) {
    filters.set('q', query.trim())
  }

  if (category !== 'Todos') {
    filters.set('category', category)
  }

  const { current, retry } = useEstablishments(
    '/api/estabelecimentos?' + filters.toString(),
    true
  )

  const {
    current: detail,
    retry: retryDetail,
  } = useEstablishments(
    companyId ? '/api/estabelecimentos/' + companyId : null
  )

  const companies = current?.data ?? []
  const company = companyId ? detail?.data : companies[0]
  const featured = companies.slice(0, 2)

  const visibleCompanies = showAll || filters.size
    ? companies
    : company &&
      companies.some((item) => item.companyId === company.companyId) &&
      !featured.some((item) => item.companyId === company.companyId)
      ? [featured[0], company]
      : featured

  function showResults() {
    listRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }

  function browseAll() {
    setQuery('')
    setCategory('Todos')
    setShowAll((previous) => !previous)
  }

  return (
    <WireframeLayout
      company={company}
      query={query}
      setQuery={setQuery}
      count={unitCount}
      openCart={openCart}
      campusSelecionado={campusSelecionado}
      setCampusSelecionado={setCampusSelecionado}
    >
      <FlowSteps />

      <Hero
        query={query}
        setQuery={setQuery}
        onSearch={showResults}
      />

      <section
        className="section-block company-list"
        ref={listRef}
        aria-labelledby="company-list-title"
      >
        <div className="section-heading">
          <div>
            <span className="section-kicker">PERTO DE VOCÊ</span>
            <h2 id="company-list-title">Escolha onde pedir</h2>
          </div>

          <button
            className="text-button"
            type="button"
            onClick={browseAll}
          >
            {showAll ? 'Ver menos' : 'Ver todas'}
            <Icon name="arrow" size={16} />
          </button>
        </div>

        {!current && (
          <RequestState message="Carregando empresas…" />
        )}

        {current?.status && (
          <RequestState
            message="Não foi possível carregar as empresas."
            retry={retry}
          />
        )}

        {current?.data?.length === 0 && (
          <RequestState
            message={
              filters.size
                ? 'Nenhuma empresa corresponde à sua busca.'
                : 'Nenhuma empresa cadastrada.'
            }
          />
        )}

        {companies.length > 0 && (
          <div className="stores">
            {visibleCompanies.map((item) => (
              <CompanyCard
                key={item.companyId}
                company={item}
                selected={company?.companyId === item.companyId}
              />
            ))}
          </div>
        )}
      </section>

      <section
        className="section-block menu-section"
        aria-labelledby="catalog-title"
      >
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              {company?.companyName || 'CARDÁPIO'}
            </span>

            <h2 id="catalog-title">
              {companyId && company
                ? company.companyName || 'Empresa ' + companyId
                : 'Mais pedidos hoje'}
            </h2>
          </div>

          {companyId && (
            <a className="text-button" href="#/">
              Voltar para empresas
            </a>
          )}
        </div>

        {companyId && !detail && (
          <RequestState message="Carregando empresa…" />
        )}

        {detail?.status === 404 && (
          <RequestState message="Empresa não encontrada." />
        )}

        {detail?.status === 400 && (
          <RequestState message="Empresa inválida." />
        )}

        {detail?.status &&
          detail.status !== 400 &&
          detail.status !== 404 && (
            <RequestState
              message="Não foi possível carregar a empresa."
              retry={retryDetail}
            />
          )}

        {companyId && company && (
          <div className="company-facts">
            <p>
              <Icon name="location" size={16} />
              {company.location || 'Localização não informada'}
            </p>

            <p>
              <Icon name="clock" size={16} />
              {company.openingHours || 'Horário não informado'}
            </p>
          </div>
        )}

        <Catalog
          key={company?.companyId || 'unselected'}
          companyId={company?.companyId}
          companyName={company?.companyName}
          search={query}
          category={category}
          onCategoryChange={setCategory}
        />
      </section>

      <CampusFooter
        company={company}
        onBrowse={showResults}
      />
    </WireframeLayout>
  )
}
