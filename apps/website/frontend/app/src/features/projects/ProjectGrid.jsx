import Icon from '../../components/Icon'

const projects = [
  {
    title: 'Organizer',
    icon: 'board',
    url: 'https://todo.yapvibes.com/',
    summary: 'Plan tasks on boards, manage shopping lists, and keep recipes together in one workspace.',
    stack: ['React', 'TypeScript', 'Supabase'],
  },
  {
    title: 'Stocks Dashboard',
    icon: 'chart',
    url: 'https://stocks.yapvibes.com/',
    summary: 'Track stock prices, read market news, and explore AI-generated analysis by ticker.',
    stack: ['Next.js', 'FastAPI', 'PostgreSQL'],
  },
  {
    title: 'Network Performance Study',
    icon: 'network',
    url: 'https://just-anotherday.github.io/network-comparative-study/',
    source: 'https://github.com/just-anotherday/network-comparative-study',
    summary: 'Compare throughput and latency across WireGuard, Tailscale, and SSH on a wired network.',
    stack: ['Networking', 'iPerf3', 'SSH'],
  },
]

export default function ProjectGrid() {
  return (
    <div className="project-grid">
      {projects.map(({ title, icon, url, source, summary, stack }) => (
        <article className="project-card" key={title}>
          <div className="card-top">
            <span className={`symbol ${icon}`}><Icon name={icon} size={25} /></span>
            {source && (
              <a className="project-source" href={source} target="_blank" rel="noreferrer">
                GitHub
              </a>
            )}
            <Icon name="external" size={20} />
          </div>
          <h3><a href={url} target="_blank" rel="noreferrer">{title}</a></h3>
          <p>{summary}</p>
          <div className="stack">{stack.map(item => <span key={item}>{item}</span>)}</div>
        </article>
      ))}
    </div>
  )
}
