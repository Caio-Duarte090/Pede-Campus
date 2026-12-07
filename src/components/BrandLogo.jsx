
export default function BrandLogo({ compact = false }) {
  return (
    <span
      className="brand-logo"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        width: compact ? '24px' : '140px',
        height: 'auto',
        overflow: 'visible',
        flex: 'none',
      }}
    >
      <img
        src={import.meta.env.BASE_URL + 'logo-pedecampus-transparente.png'}
        alt="PedeCampus"
        style={{
          display: 'block',
          position: 'static',
          width: '100%',
          height: 'auto',
          maxWidth: 'none',
        }}
      />
    </span>
  )
}
