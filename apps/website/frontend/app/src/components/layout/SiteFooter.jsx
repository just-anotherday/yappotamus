export default function SiteFooter() {
  return (
    <footer className="wrap site-footer">
      <a href="/" className="footer-brand">
        <img src="/assets/yapvibes.webp" width="76" height="61" alt="YapVibes home" />
        © {new Date().getFullYear()} Jason Yap
      </a>
      <a href="mailto:jason@yapvibes.com">Email</a>
      <a href="https://github.com/just-anotherday">GitHub</a>
      <a href="https://instagram.com/jasonzyap">Instagram</a>
      <a href="https://www.buymeacoffee.com/jasonnyapp7">Buy me a coffee</a>
    </footer>
  )
}
