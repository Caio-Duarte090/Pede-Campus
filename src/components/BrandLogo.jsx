export default function BrandLogo({ compact = false }) {
  return (
    <span className={compact ? 'brand-logo brand-logo--compact' : 'brand-logo'}>
      <img src={import.meta.env.BASE_URL + 'logo-pedecampus.png'} alt="" width="2169" height="725" />
    </span>
  )
}
